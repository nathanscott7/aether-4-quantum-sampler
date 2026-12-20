import Foundation
import AVFoundation
import CoreAudio
import AudioToolbox
import os.lock

private let kMaxGrainsPerChannel = 48

private struct GrainVoice {
    var active: Bool = false
    var readPos: Double = 0
    var increment: Double = 1
    var age: Int = 0
    var length: Int = 4410
    var panL: Float = 0.707
    var panR: Float = 0.707
    var panRaw: Float = 0
    var amp: Float = 0.7
    var windowType: Int = 0
}

private struct ChannelDSPState {
    var bufferL: [Float] = []
    var bufferR: [Float] = []
    var bufferSampleRate: Double = 44100.0
    var grains: [GrainVoice] = Array(repeating: GrainVoice(), count: kMaxGrainsPerChannel)
    var samplesUntilNextGrain: Double = 0
    var scanOffset: Double = 0

    // Parameters
    var position: Double = 0.25
    var spray: Double = 0.08
    var grainSizeMs: Double = 140
    var density: Double = 14
    var pitchRatio: Double = 1.0
    var pitchJitter: Double = 0.02
    var reverseProb: Double = 0.0
    var windowType: Int = 0
    var stereoSpread: Double = 0.35
    var freeze: Bool = false
    var scanSpeed: Double = 0.0
    var active: Bool = false

    // Filter + Mixer
    var filterMode: Int = 0
    var cutoff: Double = 12000
    var resonance: Double = 1.4
    var drive: Double = 0.08
    var lfoRate: Double = 0.5
    var lfoDepth: Double = 0.05
    var lfoPhase: Double = 0

    // Chamberlin State Variable Filter memory (L/R)
    var svfLowL: Float = 0
    var svfBandL: Float = 0
    var svfLowR: Float = 0
    var svfBandR: Float = 0

    var volume: Float = 0.82
    var pan: Float = 0.0
    var audible: Bool = true
    var reverbSend: Float = 0.25
    var delaySend: Float = 0.14
}

public final class GranularAudioEngine {
    private let engine = AVAudioEngine()
    private var sourceNode: AVAudioSourceNode?
    private let reverb = AVAudioUnitReverb()
    private let delay = AVAudioUnitDelay()

    private var lock = os_unfair_lock()
    private var channels: [ChannelDSPState] = Array(repeating: ChannelDSPState(), count: 4)
    private var masterVolume: Float = 0.85
    private var sampleRate: Double = 48000.0

    // WAV Recording
    private var recordingFile: AVAudioFile?
    private var isRecordingInternal = false
    public private(set) var lastRecordingURL: URL?

    // Preview player
    private let previewPlayer = AVAudioPlayerNode()

    public init() {
        setupEngine()
    }

    private func setupEngine() {
        let outputFormat = engine.outputNode.outputFormat(forBus: 0)
        self.sampleRate = outputFormat.sampleRate > 0 ? outputFormat.sampleRate : 48000.0
        guard let renderFormat = AVAudioFormat(standardFormatWithSampleRate: self.sampleRate, channels: 2) else {
            return
        }

        reverb.loadFactoryPreset(.largeHall2)
        reverb.wetDryMix = 24

        delay.delayTime = 0.375
        delay.feedback = 34
        delay.lowPassCutoff = 3800
        delay.wetDryMix = 16

        let node = AVAudioSourceNode(format: renderFormat) { [weak self] _, _, frameCount, audioBufferList -> OSStatus in
            guard let self = self else { return noErr }
            self.renderAudio(frameCount: Int(frameCount), audioBufferList: audioBufferList)
            return noErr
        }
        self.sourceNode = node

        engine.attach(node)
        engine.attach(reverb)
        engine.attach(delay)
        engine.attach(previewPlayer)

        engine.connect(node, to: delay, format: renderFormat)
        engine.connect(delay, to: reverb, format: renderFormat)
        engine.connect(reverb, to: engine.mainMixerNode, format: renderFormat)
        engine.connect(previewPlayer, to: engine.mainMixerNode, format: renderFormat)

        engine.prepare()
        try? engine.start()
    }

    public func ensureStarted() {
        if !engine.isRunning {
            try? engine.start()
        }
    }

    // MARK: - CoreAudio Output Device Switching (BlackHole / Studio Interfaces)

    public func listOutputDevices() -> [AudioOutputDevice] {
        var propertyAddress = AudioObjectPropertyAddress(
            mSelector: kAudioHardwarePropertyDevices,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )

        var dataSize: UInt32 = 0
        guard AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &propertyAddress, 0, nil, &dataSize) == noErr else {
            return []
        }

        let deviceCount = Int(dataSize) / MemoryLayout<AudioDeviceID>.size
        var deviceIDs = [AudioDeviceID](repeating: 0, count: deviceCount)
        guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &propertyAddress, 0, nil, &dataSize, &deviceIDs) == noErr else {
            return []
        }

        var outputs: [AudioOutputDevice] = []
        for devID in deviceIDs {
            // Check output channel count
            var streamAddress = AudioObjectPropertyAddress(
                mSelector: kAudioDevicePropertyStreamConfiguration,
                mScope: kAudioDevicePropertyScopeOutput,
                mElement: kAudioObjectPropertyElementMain
            )
            var streamSize: UInt32 = 0
            if AudioObjectGetPropertyDataSize(devID, &streamAddress, 0, nil, &streamSize) == noErr, streamSize > 0 {
                let rawPtr = UnsafeMutableRawPointer.allocate(byteCount: Int(streamSize), alignment: MemoryLayout<AudioBufferList>.alignment)
                defer { rawPtr.deallocate() }
                let abl = rawPtr.bindMemory(to: AudioBufferList.self, capacity: 1)
                if AudioObjectGetPropertyData(devID, &streamAddress, 0, nil, &streamSize, abl) == noErr {
                    let buffers = UnsafeMutableAudioBufferListPointer(abl)
                    let totalChannels = buffers.reduce(0) { $0 + Int($1.mNumberChannels) }
                    if totalChannels > 0 {
                        var nameAddress = AudioObjectPropertyAddress(
                            mSelector: kAudioDevicePropertyDeviceNameCFString,
                            mScope: kAudioObjectPropertyScopeGlobal,
                            mElement: kAudioObjectPropertyElementMain
                        )
                        var cfName: CFString = "" as CFString
                        var nameSize = UInt32(MemoryLayout<CFString>.size)
                        if AudioObjectGetPropertyData(devID, &nameAddress, 0, nil, &nameSize, &cfName) == noErr {
                            outputs.append(AudioOutputDevice(id: devID, name: cfName as String, channels: totalChannels))
                        }
                    }
                }
            }
        }
        return outputs
    }

    public func setOutputDevice(deviceID: UInt32) -> Bool {
        guard let audioUnit = engine.outputNode.audioUnit else { return false }
        let wasRunning = engine.isRunning
        if wasRunning { engine.stop() }

        var devID = AudioDeviceID(deviceID)
        let status = AudioUnitSetProperty(
            audioUnit,
            kAudioOutputUnitProperty_CurrentDevice,
            kAudioUnitScope_Global,
            0,
            &devID,
            UInt32(MemoryLayout<AudioDeviceID>.size)
        )

        if wasRunning {
            engine.prepare()
            try? engine.start()
        }
        return status == noErr
    }

    // MARK: - Built-in Lossless 32-Bit WAV Recording

    public func startRecording() throws -> URL {
        ensureStarted()
        let musicDir = FileManager.default.urls(for: .musicDirectory, in: .userDomainMask).first
            ?? FileManager.default.homeDirectoryForCurrentUser
        let recDir = musicDir.appendingPathComponent("Aether4/Recordings", isDirectory: true)
        try FileManager.default.createDirectory(at: recDir, withIntermediateDirectories: true)

        let formatter = DateFormatter()
        formatter.dateFormat = "yyyy-MM-dd_HH-mm-ss"
        let fileURL = recDir.appendingPathComponent("Aether4_\(formatter.string(from: Date())).wav")

        let format = engine.mainMixerNode.outputFormat(forBus: 0)
        let file = try AVAudioFile(forWriting: fileURL, settings: format.settings, commonFormat: .pcmFormatFloat32, interleaved: false)
        self.recordingFile = file
        self.lastRecordingURL = fileURL
        self.isRecordingInternal = true

        engine.mainMixerNode.installTap(onBus: 0, bufferSize: 2048, format: format) { [weak self] buffer, _ in
            guard let self = self, self.isRecordingInternal, let recFile = self.recordingFile else { return }
            try? recFile.write(from: buffer)
        }
        return fileURL
    }

    public func stopRecording() -> URL? {
        guard isRecordingInternal else { return nil }
        isRecordingInternal = false
        engine.mainMixerNode.removeTap(onBus: 0)
        recordingFile = nil
        return lastRecordingURL
    }

    // MARK: - State Synchronization & Triggering

    public func syncState(
        channelStates: [ChannelState],
        scale: MicrotonalScale,
        bpm: Double,
        masterVol: Double
    ) {
        let anySolo = channelStates.contains(where: { $0.solo })
        let avgReverb = channelStates.reduce(0.0) { $0 + $1.reverbSend } / Double(max(1, channelStates.count))
        let avgDelay = channelStates.reduce(0.0) { $0 + $1.delaySend } / Double(max(1, channelStates.count))

        reverb.wetDryMix = Float(min(80, avgReverb * 85))
        delay.wetDryMix = Float(min(65, avgDelay * 70))
        delay.delayTime = max(0.05, min(1.8, (60.0 / max(40.0, bpm)) * 0.75))

        os_unfair_lock_lock(&lock)
        self.masterVolume = Float(masterVol)
        for i in 0..<min(4, channelStates.count) {
            let st = channelStates[i]
            channels[i].position = st.granular.position
            channels[i].spray = st.granular.spray
            channels[i].grainSizeMs = st.granular.grainSizeMs
            channels[i].density = st.granular.density
            channels[i].pitchRatio = max(0.125, min(4.0, MicrotonalEngine.degreeToPlaybackRatio(st.granular.pitchDegrees, scale: scale)))
            channels[i].pitchJitter = st.granular.pitchJitter
            channels[i].reverseProb = st.granular.reverseProb
            channels[i].windowType = st.granular.windowShape.rawValue
            channels[i].stereoSpread = st.granular.stereoSpread
            channels[i].freeze = st.granular.freeze
            channels[i].scanSpeed = st.granular.scanSpeed
            channels[i].active = st.granular.active

            channels[i].filterMode = st.filter.mode.rawValue
            channels[i].cutoff = st.filter.cutoff
            channels[i].resonance = st.filter.resonance
            channels[i].drive = st.filter.drive
            channels[i].lfoRate = st.filter.lfoRate
            channels[i].lfoDepth = st.filter.lfoDepth

            channels[i].volume = Float(st.volume)
            channels[i].pan = Float(st.pan)
            channels[i].audible = !st.mute && (!anySolo || st.solo)
        }
        os_unfair_lock_unlock(&lock)
    }

    public func triggerChannel(
        _ channelId: Int,
        positionOverride: Double? = nil,
        pitchRatioOverride: Double? = nil,
        velocity: Double = 0.85,
        burst: Int = 3
    ) {
        guard channelId >= 0 && channelId < 4 else { return }
        ensureStarted()
        os_unfair_lock_lock(&lock)
        for _ in 0..<burst {
            spawnGrain(
                in: &channels[channelId],
                posOverride: positionOverride,
                pitchOverride: pitchRatioOverride,
                velocity: Float(velocity)
            )
        }
        os_unfair_lock_unlock(&lock)
    }

    public func panicAll() {
        os_unfair_lock_lock(&lock)
        for c in 0..<4 {
            channels[c].active = false
            for g in 0..<kMaxGrainsPerChannel {
                channels[c].grains[g].active = false
            }
        }
        os_unfair_lock_unlock(&lock)
    }

    public func snapshotGrains(for channelId: Int) -> [GrainVisual] {
        guard channelId >= 0 && channelId < 4 else { return [] }
        var out: [GrainVisual] = []
        os_unfair_lock_lock(&lock)
        let ch = channels[channelId]
        let len = max(1, ch.bufferL.count)
        for i in 0..<kMaxGrainsPerChannel {
            let g = ch.grains[i]
            if g.active {
                var norm = Float(g.readPos / Double(len)).truncatingRemainder(dividingBy: 1.0)
                if norm < 0 { norm += 1.0 }
                out.append(GrainVisual(id: i, pos: norm, age: Float(g.age) / Float(max(1, g.length)), pan: g.panRaw))
            }
        }
        os_unfair_lock_unlock(&lock)
        return out
    }

    // MARK: - Sample Loading (Local / Downloaded AudioFile / Built-in Synth)

    public func loadAudioFile(into channelId: Int, fileURL: URL) throws -> (peaks: [Float], duration: Int) {
        guard channelId >= 0 && channelId < 4 else {
            throw NSError(domain: "Aether4.Audio", code: 1, userInfo: [NSLocalizedDescriptionKey: "Invalid channel"])
        }
        let file = try AVAudioFile(forReading: fileURL)
        let fileFormat = file.processingFormat
        let frameCount = AVAudioFrameCount(min(Int64(file.length), Int64(fileFormat.sampleRate * 300)))
        guard let buffer = AVAudioPCMBuffer(pcmFormat: fileFormat, frameCapacity: frameCount) else {
            throw NSError(domain: "Aether4.Audio", code: 2, userInfo: [NSLocalizedDescriptionKey: "Failed to allocate PCM buffer"])
        }
        try file.read(into: buffer, frameCount: frameCount)

        guard let floatData = buffer.floatChannelData else {
            throw NSError(domain: "Aether4.Audio", code: 3, userInfo: [NSLocalizedDescriptionKey: "Unsupported PCM format"])
        }

        let count = Int(buffer.frameLength)
        let left = Array(UnsafeBufferPointer(start: floatData[0], count: count))
        let right: [Float]
        if buffer.format.channelCount > 1 {
            right = Array(UnsafeBufferPointer(start: floatData[1], count: count))
        } else {
            right = left
        }

        let peaks = extractPeaks(from: left, buckets: 160)
        let durationSec = max(1, Int((Double(count) / fileFormat.sampleRate).rounded()))

        os_unfair_lock_lock(&lock)
        channels[channelId].bufferL = left
        channels[channelId].bufferR = right
        channels[channelId].bufferSampleRate = fileFormat.sampleRate
        channels[channelId].scanOffset = 0
        for g in 0..<kMaxGrainsPerChannel {
            channels[channelId].grains[g].active = false
        }
        os_unfair_lock_unlock(&lock)

        return (peaks, durationSec)
    }

    public func loadBuiltinSample(into channelId: Int, builtinUrl: String) -> (peaks: [Float], duration: Int) {
        let (left, right, sr) = synthesizeBuiltin(builtinUrl: builtinUrl, sr: self.sampleRate)
        let peaks = extractPeaks(from: left, buckets: 160)
        let dur = max(1, Int((Double(left.count) / sr).rounded()))

        os_unfair_lock_lock(&lock)
        channels[channelId].bufferL = left
        channels[channelId].bufferR = right
        channels[channelId].bufferSampleRate = sr
        channels[channelId].scanOffset = 0
        for g in 0..<kMaxGrainsPerChannel {
            channels[channelId].grains[g].active = false
        }
        os_unfair_lock_unlock(&lock)

        return (peaks, dur)
    }

    public func previewAudioFile(url: URL) {
        ensureStarted()
        guard let file = try? AVAudioFile(forReading: url) else { return }
        previewPlayer.stop()
        previewPlayer.scheduleFile(file, at: nil, completionHandler: nil)
        previewPlayer.play()
    }

    private func extractPeaks(from samples: [Float], buckets: Int) -> [Float] {
        guard !samples.isEmpty else { return [] }
        let step = max(1, samples.count / buckets)
        var peaks: [Float] = []
        peaks.reserveCapacity(buckets)
        for i in 0..<buckets {
            let start = i * step
            if start >= samples.count { break }
            let end = min(samples.count, start + step)
            var peak: Float = 0
            for j in start..<end {
                let v = abs(samples[j])
                if v > peak { peak = v }
            }
            peaks.append(peak)
        }
        return peaks
    }

    // MARK: - Real-Time CoreAudio Render Callback

    private func renderAudio(frameCount: Int, audioBufferList: UnsafeMutablePointer<AudioBufferList>) {
        let abl = UnsafeMutableAudioBufferListPointer(audioBufferList)
        guard abl.count >= 1, let ptrL = abl[0].mData?.assumingMemoryBound(to: Float.self) else { return }
        let ptrR = abl.count > 1 ? abl[1].mData?.assumingMemoryBound(to: Float.self) : ptrL

        for i in 0..<frameCount {
            ptrL[i] = 0
            if ptrR != ptrL { ptrR?[i] = 0 }
        }

        os_unfair_lock_lock(&lock)
        let mVol = masterVolume
        let sr = sampleRate

        for c in 0..<4 {
            guard channels[c].audible, channels[c].bufferL.count >= 16 else { continue }
            processChannel(&channels[c], outL: ptrL, outR: ptrR, frameCount: frameCount, sr: sr)
        }
        os_unfair_lock_unlock(&lock)

        // Master volume + soft limiter
        for i in 0..<frameCount {
            ptrL[i] = tanh(ptrL[i] * mVol)
            if let r = ptrR, r != ptrL {
                r[i] = tanh(r[i] * mVol)
            }
        }
    }

    private func processChannel(
        _ ch: inout ChannelDSPState,
        outL: UnsafeMutablePointer<Float>,
        outR: UnsafeMutablePointer<Float>?,
        frameCount: Int,
        sr: Double
    ) {
        let bufLen = ch.bufferL.count
        if !ch.freeze && abs(ch.scanSpeed) > 0.001 {
            let delta = (ch.scanSpeed * Double(frameCount)) / Double(bufLen)
            ch.scanOffset = (ch.scanOffset + delta).truncatingRemainder(dividingBy: 1.0)
            if ch.scanOffset < 0 { ch.scanOffset += 1.0 }
        }

        if ch.active {
            let interval = sr / max(1.0, ch.density)
            for _ in 0..<frameCount {
                ch.samplesUntilNextGrain -= 1
                if ch.samplesUntilNextGrain <= 0 {
                    spawnGrain(in: &ch, posOverride: nil, pitchOverride: nil, velocity: 0.72)
                    ch.samplesUntilNextGrain = interval * Double.random(in: 0.95...1.05)
                }
            }
        }

        var activeCount = 0
        for g in 0..<kMaxGrainsPerChannel where ch.grains[g].active { activeCount += 1 }
        if activeCount == 0 { return }

        let normGain = activeCount > 1 ? Float(1.0 / sqrt(Double(activeCount) * 0.65 + 0.35)) : 1.0
        let chVol = ch.volume
        let panAngle = Float((ch.pan + 1.0) * 0.25 * Float.pi)
        let chPanL = cos(panAngle)
        let chPanR = sin(panAngle)
        let driveGain = Float(1.0 + ch.drive * 4.5)

        // LFO step per block
        ch.lfoPhase += (2.0 * Double.pi * ch.lfoRate * Double(frameCount)) / sr
        if ch.lfoPhase > 2.0 * Double.pi { ch.lfoPhase -= 2.0 * Double.pi }
        let lfoMod = sin(ch.lfoPhase) * ch.lfoDepth * min(ch.cutoff * 0.75, 4500.0)
        let effCutoff = max(40.0, min(sr * 0.42, ch.cutoff + lfoMod))
        let f = Float(2.0 * sin(Double.pi * effCutoff / sr))
        let q = Float(1.0 / max(0.5, min(16.0, ch.resonance)))

        for i in 0..<frameCount {
            var sumL: Float = 0
            var sumR: Float = 0

            for gIdx in 0..<kMaxGrainsPerChannel {
                if !ch.grains[gIdx].active { continue }
                if ch.grains[gIdx].age >= ch.grains[gIdx].length {
                    ch.grains[gIdx].active = false
                    continue
                }

                let phase = Float(ch.grains[gIdx].age) / Float(ch.grains[gIdx].length)
                let win = evalWindow(phase: phase, type: ch.grains[gIdx].windowType)

                var pos = ch.grains[gIdx].readPos.truncatingRemainder(dividingBy: Double(bufLen))
                if pos < 0 { pos += Double(bufLen) }
                let idx0 = Int(pos)
                let idx1 = idx0 + 1 >= bufLen ? 0 : idx0 + 1
                let frac = Float(pos - Double(idx0))

                let sL = ch.bufferL[idx0] + frac * (ch.bufferL[idx1] - ch.bufferL[idx0])
                let sR = ch.bufferR[idx0] + frac * (ch.bufferR[idx1] - ch.bufferR[idx0])
                let env = win * ch.grains[gIdx].amp * normGain

                sumL += sL * env * ch.grains[gIdx].panL
                sumR += sR * env * ch.grains[gIdx].panR

                ch.grains[gIdx].readPos += ch.grains[gIdx].increment
                ch.grains[gIdx].age += 1
            }

            // Analog saturation drive
            if ch.drive > 0.01 {
                sumL = tanh(sumL * driveGain)
                sumR = tanh(sumR * driveGain)
            }

            // State Variable Filter (Chamberlin)
            ch.svfLowL += f * ch.svfBandL
            let highL = sumL - ch.svfLowL - q * ch.svfBandL
            ch.svfBandL += f * highL

            ch.svfLowR += f * ch.svfBandR
            let highR = sumR - ch.svfLowR - q * ch.svfBandR
            ch.svfBandR += f * highR

            let filtL: Float
            let filtR: Float
            switch ch.filterMode {
            case 1: // Highpass
                filtL = highL; filtR = highR
            case 2: // Bandpass
                filtL = ch.svfBandL; filtR = ch.svfBandR
            case 3: // Notch
                filtL = highL + ch.svfLowL; filtR = highR + ch.svfLowR
            default: // Lowpass
                filtL = ch.svfLowL; filtR = ch.svfLowR
            }

            outL[i] += filtL * chVol * chPanL
            if let r = outR, r != outL {
                r[i] += filtR * chVol * chPanR
            }
        }
    }

    private func evalWindow(phase: Float, type: Int) -> Float {
        switch type {
        case 1: // Gaussian
            let x = (phase - 0.5) / 0.22
            return exp(-0.5 * x * x)
        case 2: // Tukey
            let alpha: Float = 0.35
            if phase < alpha / 2 {
                return 0.5 * (1 - cos((2 * Float.pi * phase) / alpha))
            }
            if phase > 1 - alpha / 2 {
                return 0.5 * (1 - cos((2 * Float.pi * (1 - phase)) / alpha))
            }
            return 1.0
        case 3: // Triangle
            return 1.0 - abs(2.0 * phase - 1.0)
        default: // Hann
            return 0.5 * (1.0 - cos(2.0 * Float.pi * phase))
        }
    }

    private func spawnGrain(
        in ch: inout ChannelDSPState,
        posOverride: Double?,
        pitchOverride: Double?,
        velocity: Float
    ) {
        let bufLen = ch.bufferL.count
        guard bufLen >= 16 else { return }

        var slotIdx = 0
        var oldestRatio: Double = -1
        var foundFree = false
        for i in 0..<kMaxGrainsPerChannel {
            if !ch.grains[i].active {
                slotIdx = i
                foundFree = true
                break
            }
            let ratio = Double(ch.grains[i].age) / Double(max(1, ch.grains[i].length))
            if ratio > oldestRatio {
                oldestRatio = ratio
                slotIdx = i
            }
        }
        _ = foundFree

        let basePos = posOverride ?? ch.position
        var jitteredPos = (basePos + (ch.freeze ? 0 : ch.scanOffset) + Double.random(in: -0.5...0.5) * ch.spray).truncatingRemainder(dividingBy: 1.0)
        if jitteredPos < 0 { jitteredPos += 1.0 }

        let lengthSamples = max(128, min(bufLen, Int((ch.grainSizeMs / 1000.0) * sampleRate)))
        let basePitch = pitchOverride ?? ch.pitchRatio
        let jitterFactor = pow(2.0, (Double.random(in: -0.5...0.5) * ch.pitchJitter * 12.0) / 12.0)
        let srRatio = ch.bufferSampleRate / sampleRate
        let isRev = Double.random(in: 0...1) < ch.reverseProb
        let increment = basePitch * jitterFactor * srRatio * (isRev ? -1.0 : 1.0)

        let pan = Float(Double.random(in: -1...1) * ch.stereoSpread)
        let panAngle = ((pan + 1.0) * 0.25) * Float.pi

        ch.grains[slotIdx] = GrainVoice(
            active: true,
            readPos: jitteredPos * Double(bufLen - 1),
            increment: increment,
            age: 0,
            length: lengthSamples,
            panL: cos(panAngle),
            panR: sin(panAngle),
            panRaw: pan,
            amp: velocity,
            windowType: ch.windowType
        )
    }

    // MARK: - Built-in Procedural 32-Bit Starter Samples

    private func synthesizeBuiltin(builtinUrl: String, sr: Double) -> ([Float], [Float], Double) {
        if builtinUrl == "builtin://perc-loop" {
            let len = Int(sr * 4.0)
            var L = [Float](repeating: 0, count: len)
            var R = [Float](repeating: 0, count: len)
            let hits: [Double] = [0, 0.25, 0.5, 0.75, 1.0, 1.375, 1.5, 1.875, 2.0, 2.25, 2.625, 3.0, 3.25, 3.5, 3.75]
            for t0 in hits {
                let start = Int(t0 * sr)
                let isKick = t0.truncatingRemainder(dividingBy: 1.0) == 0
                let hitLen = Int(sr * (isKick ? 0.28 : 0.16))
                for i in 0..<hitLen where start + i < len {
                    let t = Double(i) / sr
                    let s: Double
                    if isKick {
                        let f = 140.0 * exp(-t * 28.0) + 46.0
                        s = sin(2.0 * Double.pi * f * t) * exp(-t * 14.0) * 0.85
                    } else {
                        let env = exp(-t * 22.0)
                        s = (sin(2.0 * Double.pi * 523.0 * t) + 0.5 * sin(2.0 * Double.pi * 1187.0 * t) + 0.4 * Double.random(in: -1...1)) * env * 0.4
                    }
                    L[start + i] += Float(s * 0.85)
                    R[start + i] += Float(s * 0.85)
                }
            }
            return (L, R, sr)
        }

        if builtinUrl == "builtin://glass-bell" {
            let len = Int(sr * 5.0)
            var L = [Float](repeating: 0, count: len)
            var R = [Float](repeating: 0, count: len)
            let notes: [(Double, Double)] = [(0, 440), (1.1, 554.37), (2.2, 659.25), (3.3, 880)]
            for (t0, freq) in notes {
                let start = Int(t0 * sr)
                let dur = Int(sr * 1.8)
                for i in 0..<dur where start + i < len {
                    let t = Double(i) / sr
                    let env = exp(-t * 2.4) * (1.0 - exp(-t * 180.0))
                    let mod = sin(2.0 * Double.pi * freq * 2.756 * t) * 1.8 * exp(-t * 4.0)
                    L[start + i] += Float(sin(2.0 * Double.pi * freq * t + mod) * env * 0.35)
                    R[start + i] += Float(sin(2.0 * Double.pi * (freq * 1.003) * t + mod * 0.95) * env * 0.35)
                }
            }
            return (L, R, sr)
        }

        if builtinUrl == "builtin://sub-drone" {
            let len = Int(sr * 8.0)
            var L = [Float](repeating: 0, count: len)
            var R = [Float](repeating: 0, count: len)
            let partials: [Double] = [55, 82.41, 110, 164.81, 220.4, 329.63]
            for i in 0..<len {
                let t = Double(i) / sr
                let env = sin(Double.pi * Double(i) / Double(len))
                var sL = 0.0, sR = 0.0
                for (p, f) in partials.enumerated() {
                    let drift = sin(2.0 * Double.pi * (0.12 + Double(p) * 0.05) * t) * 0.35
                    let amp = 0.25 / Double(p + 1)
                    sL += sin(2.0 * Double.pi * (f + drift) * t) * amp
                    sR += sin(2.0 * Double.pi * (f - drift * 0.8 + 0.2) * t) * amp
                }
                L[i] = Float(sL * (0.3 + 0.7 * env))
                R[i] = Float(sR * (0.3 + 0.7 * env))
            }
            return (L, R, sr)
        }

        // Default: Warm Analog Tape Chord Pad
        let len = Int(sr * 6.0)
        var L = [Float](repeating: 0, count: len)
        var R = [Float](repeating: 0, count: len)
        let chord: [Double] = [130.81, 164.81, 196.0, 246.94, 293.66]
        for i in 0..<len {
            let t = Double(i) / sr
            let env = min(1.0, t / 0.4) * min(1.0, (6.0 - t) / 0.5)
            let lfo = 0.5 + 0.5 * sin(2.0 * Double.pi * 0.25 * t)
            var sL = 0.0, sR = 0.0
            for f in chord {
                let sawL = ((t * f).truncatingRemainder(dividingBy: 1.0)) * 2.0 - 1.0
                let sawR = ((t * (f * 1.004)).truncatingRemainder(dividingBy: 1.0)) * 2.0 - 1.0
                sL += (sin(2.0 * Double.pi * f * t) * 0.65 + sawL * 0.18 * lfo) * 0.22
                sR += (sin(2.0 * Double.pi * (f * 1.003) * t) * 0.65 + sawR * 0.18 * lfo) * 0.22
            }
            L[i] = Float(tanh(sL * env * 1.2))
            R[i] = Float(tanh(sR * env * 1.2))
        }
        return (L, R, sr)
    }
}
