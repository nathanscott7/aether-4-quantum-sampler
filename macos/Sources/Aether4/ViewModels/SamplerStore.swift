import Foundation
import SwiftUI
import AppKit
import Combine
import UniformTypeIdentifiers

@MainActor
public final class SamplerStore: ObservableObject {
    public let audioEngine = GranularAudioEngine()
    public let midiManager = CoreMidiManager()
    public let archiveService = SampleArchiveService()
    public let oracleService = QuantumOracleService()

    @Published public var channels: [ChannelState] = []
    @Published public var activeChannelId: Int = 0
    @Published public var isPlaying: Bool = false
    @Published public var bpm: Double = 112
    @Published public var swing: Double = 0.08
    @Published public var masterVolume: Double = 0.85
    @Published public var currentStep: Int = -1
    @Published public var activeGrains: [GrainVisual] = []

    // CoreAudio Output Routing & WAV Recording
    @Published public var outputDevices: [AudioOutputDevice] = []
    @Published public var selectedOutputDeviceId: UInt32 = 0
    @Published public var isRecording: Bool = false
    @Published public var lastRecordingPath: String = ""

    // Microtonal Tuning
    @Published public var scales: [MicrotonalScale] = MicrotonalEngine.builtinScales
    @Published public var activeScaleId: String = "12-tet"
    @Published public var rootFreqHz: Double = 440.0

    // Sample Browser
    @Published public var searchQuery: String = ""
    @Published public var selectedCategory: SampleCategory = .all
    @Published public var selectedSource: SampleSource = .all
    @Published public var sortBy: SampleSortKey = .type
    @Published public var minDuration: Int = 1
    @Published public var maxDuration: Int = 30
    @Published public var browserPage: Int = 1
    @Published public var freesoundKey: String = ""
    @Published public var browserSamples: [SampleItem] = []
    @Published public var isSearchingSamples: Bool = false
    @Published public var loadingChannelId: Int? = nil

    // MIDI State
    @Published public var midiDeviceNames: [String] = []
    @Published public var hasAlesisVI49: Bool = false
    @Published public var midiMappings: [MidiMapping] = CoreMidiManager.defaultAlesisVI49Mappings()
    @Published public var midiLogs: [MidiLogEntry] = []
    @Published public var isMidiLearnMode: Bool = false
    @Published public var learnTarget: String? = nil

    // Quantum Oracle
    @Published public var showQuantumOracle: Bool = false
    @Published public var oracleIntention: String = ""
    @Published public var oracleAnomalyType: QuantumAnomalyType = .attractor
    @Published public var oracleResult: QuantumOracleResult? = nil
    @Published public var oracleManifestedSample: SampleItem? = nil
    @Published public var oracleStatus: String = ""
    @Published public var isCollapsingOracle: Bool = false
    @Published public var focusCountdown: Int? = nil

    // Status banner
    @Published public var toastMessage: String = ""

    private var seqTask: Task<Void, Never>?
    private var grainTimer: Timer?

    public var activeScale: MicrotonalScale {
        scales.first(where: { $0.id == activeScaleId }) ?? scales[0]
    }

    public var activeChannel: ChannelState {
        channels[min(max(0, activeChannelId), channels.count - 1)]
    }

    public init() {
        setupInitialChannels()
        refreshAudioDevices()
        setupMidi()
        syncAudioEngine()
        startGrainTelemetryTimer()
        Task { await refreshSamples() }
    }

    private func setupInitialChannels() {
        let colors: [UInt] = [0xF59E0B, 0x14B8A6, 0xF43F5E, 0x38BDF8]
        let patterns: [[Int]] = [[0, 6, 10], [0, 3, 6, 8, 11, 14], [2, 7, 12, 15], [0, 8]]
        let builtins = SampleArchiveService.builtinSamples

        var list: [ChannelState] = []
        for i in 0..<4 {
            let steps = (0..<16).map { s in
                SequencerStep(
                    id: s,
                    active: patterns[i].contains(s),
                    degree: (i == 2 && s == 7) ? 4 : (i == 0 && s == 10 ? 5 : 0),
                    velocity: s % 4 == 0 ? 0.92 : 0.72,
                    probability: 1.0,
                    ratchet: 1
                )
            }
            let sample = builtins[i % builtins.count]
            let loaded = audioEngine.loadBuiltinSample(into: i, builtinUrl: sample.audioUrl)
            var ch = ChannelState(
                id: i,
                name: "CH \(i + 1)",
                accentHex: colors[i],
                sample: sample,
                waveformPeaks: loaded.peaks,
                volume: i == 3 ? 0.72 : 0.82,
                pan: i == 1 ? -0.15 : (i == 2 ? 0.18 : 0.0),
                reverbSend: i == 1 ? 0.14 : 0.32,
                delaySend: i == 2 ? 0.28 : 0.12,
                sequencer: ChannelSequencer(enabled: i < 3, steps: steps, length: 16, division: i == 3 ? .quarter : .sixteenth)
            )
            ch.granular.position = 0.2 + Double(i) * 0.12
            ch.granular.grainSizeMs = i == 1 ? 95 : 180
            ch.granular.spray = i == 1 ? 0.04 : 0.12
            ch.filter.cutoff = i == 3 ? 1800 : 11500
            list.append(ch)
        }
        self.channels = list
    }

    public func syncAudioEngine() {
        audioEngine.syncState(
            channelStates: channels,
            scale: activeScale,
            bpm: bpm,
            masterVol: masterVolume
        )
    }

    private func startGrainTelemetryTimer() {
        grainTimer = Timer.scheduledTimer(withTimeInterval: 1.0 / 25.0, repeats: true) { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self = self else { return }
                self.activeGrains = self.audioEngine.snapshotGrains(for: self.activeChannelId)
            }
        }
    }

    public func showToast(_ msg: String) {
        toastMessage = msg
        Task {
            try? await Task.sleep(nanoseconds: 3_200_000_000)
            if toastMessage == msg { toastMessage = "" }
        }
    }

    // MARK: - CoreAudio Output Routing & WAV Recording

    public func refreshAudioDevices() {
        outputDevices = audioEngine.listOutputDevices()
        if selectedOutputDeviceId == 0, let first = outputDevices.first {
            selectedOutputDeviceId = first.id
        }
    }

    public func selectOutputDevice(_ deviceID: UInt32) {
        selectedOutputDeviceId = deviceID
        if audioEngine.setOutputDevice(deviceID: deviceID) {
            if let dev = outputDevices.first(where: { $0.id == deviceID }) {
                showToast("Audio Output -> \(dev.name)")
            }
        } else {
            showToast("Could not switch CoreAudio device.")
        }
    }

    public func toggleRecording() {
        if isRecording {
            if let url = audioEngine.stopRecording() {
                lastRecordingPath = url.path
                showToast("Saved WAV: \(url.lastPathComponent)")
            }
            isRecording = false
        } else {
            do {
                let url = try audioEngine.startRecording()
                isRecording = true
                lastRecordingPath = url.path
                showToast("Recording 32-bit WAV -> \(url.lastPathComponent)")
            } catch {
                showToast("Recording failed: \(error.localizedDescription)")
            }
        }
    }

    public func revealRecordingsFolder() {
        let musicDir = FileManager.default.urls(for: .musicDirectory, in: .userDomainMask).first
            ?? FileManager.default.homeDirectoryForCurrentUser
        let recDir = musicDir.appendingPathComponent("Aether4/Recordings", isDirectory: true)
        try? FileManager.default.createDirectory(at: recDir, withIntermediateDirectories: true)
        NSWorkspace.shared.open(recDir)
    }

    // MARK: - Sequencer Transport

    public func togglePlay() {
        if isPlaying {
            stopSequencer()
        } else {
            startSequencer()
        }
    }

    public func startSequencer() {
        guard !isPlaying else { return }
        audioEngine.ensureStarted()
        isPlaying = true
        currentStep = 0
        seqTask?.cancel()
        seqTask = Task { [weak self] in
            var step = 0
            while !Task.isCancelled {
                guard let self = self, self.isPlaying else { break }
                self.currentStep = step
                self.fireSequencerStep(step)

                let sixteenthSec = 60.0 / max(40.0, self.bpm) / 4.0
                let swingOffset = (step % 2 == 1 ? 1.0 : -1.0) * sixteenthSec * self.swing * 0.5
                let waitNs = UInt64(max(0.025, sixteenthSec + swingOffset) * 1_000_000_000)
                step = (step + 1) % 16
                try? await Task.sleep(nanoseconds: waitNs)
            }
        }
    }

    public func stopSequencer() {
        isPlaying = false
        seqTask?.cancel()
        seqTask = nil
        currentStep = -1
    }

    private func fireSequencerStep(_ globalStep: Int) {
        let scale = activeScale
        for ch in channels {
            guard ch.sequencer.enabled && !ch.mute else { continue }
            if ch.sequencer.division == .eighth && globalStep % 2 != 0 { continue }
            if ch.sequencer.division == .quarter && globalStep % 4 != 0 { continue }

            let idx = globalStep % max(1, ch.sequencer.length)
            guard idx < ch.sequencer.steps.count else { continue }
            let st = ch.sequencer.steps[idx]
            guard st.active && Double.random(in: 0...1) <= st.probability else { continue }

            let totalDeg = ch.granular.pitchDegrees + Double(st.degree)
            let ratio = max(0.125, min(4.0, MicrotonalEngine.degreeToPlaybackRatio(totalDeg, scale: scale)))
            let ratchets = max(1, min(4, st.ratchet))

            if ratchets == 1 {
                audioEngine.triggerChannel(ch.id, pitchRatioOverride: ratio, velocity: st.velocity, burst: 3)
            } else {
                let stepSec = 60.0 / max(40.0, bpm) / 4.0
                for r in 0..<ratchets {
                    let delayNs = UInt64((Double(r) * stepSec / Double(ratchets)) * 1_000_000_000)
                    Task {
                        if delayNs > 0 { try? await Task.sleep(nanoseconds: delayNs) }
                        self.audioEngine.triggerChannel(ch.id, pitchRatioOverride: ratio, velocity: st.velocity, burst: 2)
                    }
                }
            }
        }
    }

    // MARK: - Sample Browser, Caching & Local Files

    public func refreshSamples() async {
        isSearchingSamples = true
        let items = await archiveService.search(
            query: searchQuery,
            category: selectedCategory,
            source: selectedSource,
            sortBy: sortBy,
            page: browserPage,
            minDuration: minDuration,
            maxDuration: maxDuration,
            freesoundKey: freesoundKey
        )
        browserSamples = items
        isSearchingSamples = false
    }

    public func loadSample(_ sample: SampleItem, into channelId: Int) async {
        loadingChannelId = channelId
        defer { loadingChannelId = nil }
        do {
            if sample.audioUrl.hasPrefix("builtin://") {
                let res = audioEngine.loadBuiltinSample(into: channelId, builtinUrl: sample.audioUrl)
                channels[channelId].sample = sample
                channels[channelId].waveformPeaks = res.peaks
                showToast("Loaded \(sample.title) -> CH \(channelId + 1)")
                return
            }
            let localURL = try await archiveService.downloadAndCache(sample: sample)
            let res = try audioEngine.loadAudioFile(into: channelId, fileURL: localURL)
            var updated = sample
            updated.duration = res.duration
            updated.isCached = true
            channels[channelId].sample = updated
            channels[channelId].waveformPeaks = res.peaks
            if let idx = browserSamples.firstIndex(where: { $0.id == sample.id }) {
                browserSamples[idx].isCached = true
            }
            showToast("Cached & loaded \"\(sample.title)\" -> CH \(channelId + 1)")
        } catch {
            showToast("Decode error: \(error.localizedDescription)")
        }
    }

    public func previewSample(_ sample: SampleItem) {
        Task {
            if sample.audioUrl.hasPrefix("builtin://") {
                audioEngine.triggerChannel(activeChannelId, velocity: 0.9, burst: 4)
                return
            }
            if let localURL = try? await archiveService.downloadAndCache(sample: sample) {
                audioEngine.previewAudioFile(url: localURL)
            } else {
                showToast("Could not preview this sample.")
            }
        }
    }

    public func importLocalAudioFile(into channelId: Int) {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.audio, .wav, .mp3, .aiff]
        panel.allowsMultipleSelection = false
        panel.message = "Select an audio sample for Channel \(channelId + 1)"
        if panel.runModal() == .OK, let url = panel.url {
            let item = SampleItem(
                id: "local-\(UUID().uuidString.prefix(8))",
                title: url.deletingPathExtension().lastPathComponent,
                creator: "Local Disk",
                category: .textures,
                source: .local,
                duration: 10,
                audioUrl: url.absoluteString,
                license: "Local",
                tags: ["local"],
                isCached: true
            )
            Task { await loadSample(item, into: channelId) }
        }
    }

    public func importScalaFile() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.plainText, .data]
        panel.allowsMultipleSelection = false
        panel.message = "Select a Scala (.scl) microtonal tuning file"
        if panel.runModal() == .OK, let url = panel.url {
            do {
                let scale = try MicrotonalEngine.parseScalaFile(url: url)
                scales.append(scale)
                activeScaleId = scale.id
                syncAudioEngine()
                showToast("Imported Scala tuning: \(scale.name) (\(scale.cents.count) notes)")
            } catch {
                showToast(error.localizedDescription)
            }
        }
    }

    // MARK: - Quantum Oracle

    public func triggerQuantumWithFocus(channels targetChannels: [Int]) {
        focusCountdown = 3
        Task {
            for sec in stride(from: 3, through: 1, by: -1) {
                focusCountdown = sec
                try? await Task.sleep(nanoseconds: 1_000_000_000)
            }
            focusCountdown = nil
            await executeQuantumCollapse(channels: targetChannels)
        }
    }

    public func executeQuantumCollapse(channels targetChannels: [Int]) async {
        isCollapsingOracle = true
        oracleStatus = "Harvesting quantum entropy & computing 2D field density..."
        defer { isCollapsingOracle = false }

        let result = await oracleService.collapse(
            intention: oracleIntention,
            anomalyType: oracleAnomalyType,
            includeFreesound: !freesoundKey.isEmpty
        )
        oracleResult = result
        let colText = result.archiveCollection.map { "/\($0)" } ?? ""
        oracleStatus = "Collapsed \(result.resolvedType.displayName) (PWR \(result.power)) -> \(result.selectedCategory.rawValue.uppercased()) / \(result.selectedSource.rawValue)\(colText) p.\(result.pageOffset)"

        var pool = await archiveService.search(
            query: "",
            category: result.selectedCategory,
            source: result.selectedSource,
            sortBy: .type,
            page: result.pageOffset,
            minDuration: minDuration,
            maxDuration: maxDuration,
            collection: result.archiveCollection,
            freesoundKey: freesoundKey
        )
        if pool.isEmpty {
            pool = await archiveService.search(
                query: "",
                category: result.selectedCategory,
                source: .all,
                sortBy: .type,
                page: 1,
                minDuration: minDuration,
                maxDuration: maxDuration,
                freesoundKey: freesoundKey
            )
        }

        guard !pool.isEmpty else {
            oracleStatus = "No samples matched length \(minDuration)–\(maxDuration)s. Try widening length filter."
            return
        }

        for (offset, chId) in targetChannels.enumerated() {
            let chosen = pool[(result.itemIndex + offset) % pool.count]
            if offset == 0 { oracleManifestedSample = chosen }
            await loadSample(chosen, into: chId)
        }
        oracleStatus = targetChannels.count > 1
            ? "Manifested 4 quantum samples across Channels 1–4."
            : "Manifested \"\(pool[result.itemIndex % pool.count].title)\" into CH \(targetChannels[0] + 1)."
    }

    // MARK: - CoreMIDI (Alesis VI49 + DAW Clock)

    private func setupMidi() {
        midiManager.onDevicesChanged = { [weak self] names, hasAlesis in
            self?.midiDeviceNames = names
            self?.hasAlesisVI49 = hasAlesis
        }
        midiManager.onLog = { [weak self] entry in
            guard let self = self else { return }
            self.midiLogs.insert(entry, at: 0)
            if self.midiLogs.count > 24 { self.midiLogs.removeLast() }
        }
        midiManager.onLearnComplete = { [weak self] target, mapping in
            self?.midiMappings = self?.midiManager.mappings ?? []
            self?.learnTarget = nil
            self?.isMidiLearnMode = false
            self?.showToast("MIDI Learned: \(mapping.hardwareControl) -> \(target)")
        }
        midiManager.onKeyboardNote = { [weak self] note, velocity in
            guard let self = self else { return }
            let ratio = MicrotonalEngine.midiNoteToPlaybackRatio(note, scale: self.activeScale, a4Hz: self.rootFreqHz)
            self.audioEngine.triggerChannel(self.activeChannelId, pitchRatioOverride: ratio, velocity: velocity, burst: 4)
        }
        midiManager.onClockStart = { [weak self] in self?.startSequencer() }
        midiManager.onClockStop = { [weak self] in self?.stopSequencer() }
        midiManager.onAction = { [weak self] target, norm in
            self?.handleMidiAction(target: target, norm: norm)
        }
        midiManager.start()
    }

    public func handleMidiAction(target: String, norm: Double) {
        let ch = activeChannelId
        switch target {
        case "granular.position": channels[ch].granular.position = norm
        case "granular.grainSize": channels[ch].granular.grainSizeMs = 10 + norm * 490
        case "granular.density": channels[ch].granular.density = 1 + norm * 59
        case "granular.spray": channels[ch].granular.spray = norm
        case "granular.pitch": channels[ch].granular.pitchDegrees = (norm * 48 - 24).rounded()
        case "granular.pitchJitter": channels[ch].granular.pitchJitter = norm
        case "granular.reverseProb": channels[ch].granular.reverseProb = norm
        case "granular.stereoSpread": channels[ch].granular.stereoSpread = norm
        case "filter.cutoff": channels[ch].filter.cutoff = 40 * pow(18000.0 / 40.0, norm)
        case "filter.resonance": channels[ch].filter.resonance = 0.5 + norm * 15.5
        case "filter.drive": channels[ch].filter.drive = norm
        case "channel.volume": channels[ch].volume = norm * 1.2
        case "quantum.roll": showQuantumOracle = true
        case "active.seq.toggle": channels[ch].sequencer.enabled.toggle()
        case "active.gate.toggle": channels[ch].granular.active.toggle()
        case "transport.toggle": togglePlay()
        case "transport.play": startSequencer()
        case "transport.stop": stopSequencer()
        default:
            if target.hasPrefix("active.slice."), let pct = Double(target.components(separatedBy: ".").last ?? "0") {
                let p = pct / 100.0
                channels[ch].granular.position = p
                audioEngine.triggerChannel(ch, positionOverride: p, velocity: max(0.3, norm), burst: 4)
            } else if target.hasPrefix("channel.") {
                let parts = target.components(separatedBy: ".")
                if parts.count == 3, let idx = Int(parts[1]), idx >= 0, idx < 4 {
                    switch parts[2] {
                    case "trigger": audioEngine.triggerChannel(idx, velocity: max(0.3, norm), burst: 4)
                    case "select": activeChannelId = idx
                    case "mute": channels[idx].mute.toggle()
                    case "solo": channels[idx].solo.toggle()
                    case "freeze": channels[idx].granular.freeze.toggle()
                    case "gate": channels[idx].granular.active.toggle()
                    case "seq": channels[idx].sequencer.enabled.toggle()
                    default: break
                    }
                }
            }
        }
        syncAudioEngine()
    }
}
