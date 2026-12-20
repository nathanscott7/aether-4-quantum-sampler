import SwiftUI

public struct ContentView: View {
    @StateObject private var store = SamplerStore()

    public init() {}

    public var body: some View {
        VStack(spacing: 0) {
            topBar
            Divider().background(Color.white.opacity(0.1))

            HStack(spacing: 0) {
                SampleBrowserView(store: store)
                    .frame(width: 300)

                Divider().background(Color.white.opacity(0.1))

                ScrollView {
                    VStack(spacing: 12) {
                        channelStripsBar
                        activeChannelRack
                        SequencerAndControllerView(store: store)
                    }
                    .padding(14)
                }
                .background(Color(hex: 0x0E1012))
            }
        }
        .background(Color(hex: 0x0E1012))
        .preferredColorScheme(.dark)
        .sheet(isPresented: $store.showQuantumOracle) {
            QuantumOracleView(store: store)
        }
        .overlay(alignment: .bottomTrailing) {
            if !store.toastMessage.isEmpty {
                Text(store.toastMessage)
                    .font(.system(size: 11, design: .monospaced))
                    .foregroundColor(Color(hex: 0xE2F7F5))
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .background(Color(hex: 0x161B20))
                    .cornerRadius(6)
                    .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color(hex: 0x14B8A6), lineWidth: 1))
                    .padding(16)
            }
        }
    }

    // MARK: - Top Studio Transport, CoreAudio Device Picker & WAV Recorder

    private var topBar: some View {
        HStack(spacing: 10) {
            HStack(spacing: 8) {
                Image(systemName: "waveform.path.ecg")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundColor(Color(hex: 0xF59E0B))
                    .frame(width: 28, height: 28)
                    .background(Color(hex: 0x1E2228))
                    .cornerRadius(6)
                VStack(alignment: .leading, spacing: 1) {
                    Text("AETHER-4")
                        .font(.system(size: 13, weight: .bold))
                        .tracking(1.2)
                    Text("NATIVE COREAUDIO · 32-BIT FLOAT")
                        .font(.system(size: 8, weight: .semibold, design: .monospaced))
                        .foregroundColor(Color(hex: 0x646C77))
                }
            }

            Divider().frame(height: 22)

            // Play / Stop
            Button {
                store.togglePlay()
            } label: {
                Label(store.isPlaying ? "STOP" : "PLAY", systemImage: store.isPlaying ? "stop.fill" : "play.fill")
                    .font(.system(size: 11, weight: .bold))
            }
            .buttonStyle(.borderedProminent)
            .tint(store.isPlaying ? Color(hex: 0xF59E0B) : Color(hex: 0x262B33))
            .controlSize(.small)

            // BPM Stepper
            HStack(spacing: 4) {
                Text("BPM")
                    .font(.system(size: 9, weight: .bold))
                    .foregroundColor(Color(hex: 0x646C77))
                Text("\(Int(store.bpm))")
                    .font(.system(size: 12, weight: .bold, design: .monospaced))
                    .foregroundColor(Color(hex: 0xF59E0B))
                    .frame(width: 32)
                Stepper("", value: $store.bpm, in: 40...220, step: 1)
                    .labelsHidden()
                    .controlSize(.small)
                    .onChange(of: store.bpm) { _, _ in store.syncAudioEngine() }
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(Color(hex: 0x090B0D))
            .cornerRadius(5)

            // Built-in Lossless WAV Recorder
            HStack(spacing: 4) {
                Button {
                    store.toggleRecording()
                } label: {
                    Label(store.isRecording ? "STOP REC" : "REC WAV", systemImage: store.isRecording ? "stop.circle.fill" : "record.circle")
                        .font(.system(size: 10, weight: .bold))
                }
                .buttonStyle(.borderedProminent)
                .tint(store.isRecording ? Color(hex: 0xF43F5E) : Color(hex: 0x262B33))
                .controlSize(.small)

                Button {
                    store.revealRecordingsFolder()
                } label: {
                    Image(systemName: "folder")
                }
                .help("Open ~/Music/Aether4/Recordings")
                .controlSize(.small)
            }

            // CoreAudio Output Device Selector (for BlackHole / DAW routing)
            HStack(spacing: 4) {
                Image(systemName: "hifispeaker")
                    .font(.system(size: 10))
                    .foregroundColor(Color(hex: 0x9BA3AE))
                Picker("Output", selection: $store.selectedOutputDeviceId) {
                    ForEach(store.outputDevices) { dev in
                        Text("\(dev.name) (\(dev.channels)ch)").tag(dev.id)
                    }
                }
                .labelsHidden()
                .frame(width: 170)
                .controlSize(.small)
                .onChange(of: store.selectedOutputDeviceId) { _, newID in
                    store.selectOutputDevice(newID)
                }
            }
            .help("Select CoreAudio Output (choose BlackHole 2ch/16ch to route directly into your DAW)")

            Spacer()

            // Quantum Oracle Button
            Button {
                store.showQuantumOracle = true
            } label: {
                Label("Quantum Oracle", systemImage: "atom")
                    .font(.system(size: 11, weight: .bold))
            }
            .buttonStyle(.borderedProminent)
            .tint(Color(hex: 0x14B8A6))
            .controlSize(.small)

            // VI49 MIDI Status
            HStack(spacing: 5) {
                Circle()
                    .fill(store.midiDeviceNames.isEmpty ? Color(hex: 0x646C77) : Color(hex: 0x22C55E))
                    .frame(width: 7, height: 7)
                Text(store.hasAlesisVI49 ? "VI49" : (store.midiDeviceNames.isEmpty ? "MIDI" : "MIDI ON"))
                    .font(.system(size: 10, weight: .bold, design: .monospaced))
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 5)
            .background(Color(hex: 0x1C2026))
            .cornerRadius(5)

            Button("Panic") {
                store.audioEngine.panicAll()
                for i in 0..<4 { store.channels[i].granular.active = false }
            }
            .controlSize(.small)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 9)
        .background(Color(hex: 0x16191D))
    }

    // MARK: - 4-Channel Strip Bar

    private var channelStripsBar: some View {
        HStack(spacing: 10) {
            ForEach(0..<store.channels.count, id: \.self) { idx in
                let ch = store.channels[idx]
                let isSelected = idx == store.activeChannelId

                VStack(alignment: .leading, spacing: 7) {
                    HStack {
                        Circle()
                            .fill(ch.accentColor.opacity(ch.granular.active || ch.sequencer.enabled ? 1.0 : 0.3))
                            .frame(width: 7, height: 7)
                        Text(ch.name)
                            .font(.system(size: 11, weight: .bold, design: .monospaced))
                            .foregroundColor(ch.accentColor)
                        Spacer()
                        Button("TRIG") {
                            store.audioEngine.triggerChannel(idx, velocity: 0.9, burst: 4)
                        }
                        .font(.system(size: 9, weight: .bold, design: .monospaced))
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(Color(hex: 0x090B0D))
                        .cornerRadius(3)
                        .buttonStyle(.plain)
                    }

                    Text(store.loadingChannelId == idx ? "Downloading..." : (ch.sample?.title ?? "Empty"))
                        .font(.system(size: 11))
                        .foregroundColor(Color(hex: 0x9BA3AE))
                        .lineLimit(1)

                    HStack(spacing: 4) {
                        miniToggle("HOLD", active: ch.granular.active, color: Color(hex: 0x14B8A6)) {
                            store.channels[idx].granular.active.toggle()
                            store.syncAudioEngine()
                        }
                        miniToggle("M", active: ch.mute, color: Color(hex: 0xF43F5E)) {
                            store.channels[idx].mute.toggle()
                            store.syncAudioEngine()
                        }
                        miniToggle("S", active: ch.solo, color: Color(hex: 0xF59E0B)) {
                            store.channels[idx].solo.toggle()
                            store.syncAudioEngine()
                        }
                        Spacer()
                        Text("\(Int(ch.volume * 100))%")
                            .font(.system(size: 9, design: .monospaced))
                            .foregroundColor(Color(hex: 0x646C77))
                    }

                    Slider(value: $store.channels[idx].volume, in: 0...1.2)
                        .tint(ch.accentColor)
                        .controlSize(.mini)
                        .onChange(of: store.channels[idx].volume) { _, _ in store.syncAudioEngine() }
                }
                .padding(10)
                .background(isSelected ? Color(hex: 0x1F2329) : Color(hex: 0x16191D))
                .cornerRadius(8)
                .overlay(
                    RoundedRectangle(cornerRadius: 8)
                        .stroke(isSelected ? ch.accentColor : Color.white.opacity(0.08), lineWidth: isSelected ? 1.5 : 1)
                )
                .onTapGesture { store.activeChannelId = idx }
            }
        }
    }

    private func miniToggle(_ title: String, active: Bool, color: Color, action: @escaping () -> Void) -> some View {
        Button(title, action: action)
            .font(.system(size: 9, weight: .bold))
            .padding(.horizontal, 6)
            .padding(.vertical, 2)
            .background(active ? color.opacity(0.22) : Color(hex: 0x090B0D))
            .foregroundColor(active ? color : Color(hex: 0x646C77))
            .cornerRadius(3)
            .buttonStyle(.plain)
    }

    // MARK: - Active Channel Comprehensive Granular & Filter Rack

    private var activeChannelRack: some View {
        let idx = store.activeChannelId
        let ch = store.channels[idx]

        return VStack(spacing: 12) {
            HStack {
                Text("\(ch.name) // GRANULAR + FILTER")
                    .font(.system(size: 10, weight: .bold, design: .monospaced))
                    .foregroundColor(ch.accentColor)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(Color(hex: 0x090B0D))
                    .cornerRadius(4)
                    .overlay(RoundedRectangle(cornerRadius: 4).stroke(ch.accentColor, lineWidth: 1))

                Text(ch.sample?.title ?? "No sample loaded")
                    .font(.system(size: 12, weight: .semibold))
                    .lineLimit(1)

                Spacer()

                Button(ch.granular.active ? "DRONE HOLD: ON" : "DRONE HOLD") {
                    store.channels[idx].granular.active.toggle()
                    store.syncAudioEngine()
                }
                .buttonStyle(.borderedProminent)
                .tint(ch.granular.active ? Color(hex: 0x14B8A6) : Color(hex: 0x262B33))
                .controlSize(.small)

                Button("FREEZE") {
                    store.channels[idx].granular.freeze.toggle()
                    store.syncAudioEngine()
                }
                .buttonStyle(.borderedProminent)
                .tint(ch.granular.freeze ? Color(hex: 0xF59E0B) : Color(hex: 0x262B33))
                .controlSize(.small)
            }

            WaveformView(
                peaks: ch.waveformPeaks,
                position: $store.channels[idx].granular.position,
                spray: ch.granular.spray,
                accentColor: ch.accentColor,
                grains: store.activeGrains,
                sampleTitle: ch.sample?.title ?? "",
                durationSec: ch.sample?.duration ?? 0,
                freeze: ch.granular.freeze,
                onCommit: { store.syncAudioEngine() }
            )

            HStack(alignment: .top, spacing: 12) {
                // Granular Knobs
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Text("GRANULAR SYNTHESIZER")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundColor(Color(hex: 0x9BA3AE))
                        Spacer()
                        Picker("", selection: $store.channels[idx].granular.windowShape) {
                            ForEach(WindowShape.allCases) { w in Text(w.displayName).tag(w) }
                        }
                        .pickerStyle(.segmented)
                        .frame(width: 210)
                        .controlSize(.mini)
                        .onChange(of: store.channels[idx].granular.windowShape) { _, _ in store.syncAudioEngine() }
                    }

                    LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 4), spacing: 10) {
                        RotaryKnobView(label: "Position", value: $store.channels[idx].granular.position, range: 0...1, defaultValue: 0.25, accentColor: ch.accentColor, midiBadge: "CC20", format: { "\(Int($0 * 100))%" }, onCommit: store.syncAudioEngine)
                        RotaryKnobView(label: "Grain Size", value: $store.channels[idx].granular.grainSizeMs, range: 10...500, defaultValue: 140, accentColor: ch.accentColor, midiBadge: "CC21", format: { "\(Int($0))ms" }, onCommit: store.syncAudioEngine)
                        RotaryKnobView(label: "Density", value: $store.channels[idx].granular.density, range: 1...60, defaultValue: 14, accentColor: ch.accentColor, midiBadge: "CC22", format: { "\(Int($0))/s" }, onCommit: store.syncAudioEngine)
                        RotaryKnobView(label: "Spray", value: $store.channels[idx].granular.spray, range: 0...1, defaultValue: 0.08, accentColor: ch.accentColor, midiBadge: "CC23", format: { "\(Int($0 * 100))%" }, onCommit: store.syncAudioEngine)
                        RotaryKnobView(label: "Scale Pitch", value: $store.channels[idx].granular.pitchDegrees, range: -24...24, defaultValue: 0, accentColor: ch.accentColor, midiBadge: "CC24", format: { "\($0 >= 0 ? "+" : "")\(Int($0.rounded()))°" }, onCommit: store.syncAudioEngine)
                        RotaryKnobView(label: "Pitch Jitter", value: $store.channels[idx].granular.pitchJitter, range: 0...1, defaultValue: 0.02, accentColor: ch.accentColor, midiBadge: "CC25", format: { "\(Int($0 * 100))%" }, onCommit: store.syncAudioEngine)
                        RotaryKnobView(label: "Reverse", value: $store.channels[idx].granular.reverseProb, range: 0...1, defaultValue: 0, accentColor: ch.accentColor, midiBadge: "CC26", format: { "\(Int($0 * 100))%" }, onCommit: store.syncAudioEngine)
                        RotaryKnobView(label: "Spread", value: $store.channels[idx].granular.stereoSpread, range: 0...1, defaultValue: 0.35, accentColor: ch.accentColor, midiBadge: "CC27", format: { "\(Int($0 * 100))%" }, onCommit: store.syncAudioEngine)
                    }
                }
                .padding(12)
                .background(Color(hex: 0x0B0D0F).opacity(0.6))
                .cornerRadius(7)
                .frame(maxWidth: .infinity)

                // Filter & FX Knobs
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Text("SVF FILTER & FX")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundColor(Color(hex: 0x9BA3AE))
                        Spacer()
                        Picker("", selection: $store.channels[idx].filter.mode) {
                            ForEach(FilterMode.allCases) { m in Text(m.displayName).tag(m) }
                        }
                        .labelsHidden()
                        .frame(width: 105)
                        .controlSize(.mini)
                        .onChange(of: store.channels[idx].filter.mode) { _, _ in store.syncAudioEngine() }
                    }

                    LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 3), spacing: 10) {
                        RotaryKnobView(label: "Cutoff", value: $store.channels[idx].filter.cutoff, range: 40...18000, defaultValue: 12000, logarithmic: true, accentColor: Color(hex: 0x14B8A6), midiBadge: "CC28", format: { $0 >= 1000 ? String(format: "%.1fk", $0 / 1000) : "\(Int($0))Hz" }, onCommit: store.syncAudioEngine)
                        RotaryKnobView(label: "Resonance", value: $store.channels[idx].filter.resonance, range: 0.5...16, defaultValue: 1.4, accentColor: Color(hex: 0x14B8A6), midiBadge: "CC29", format: { String(format: "Q %.1f", $0) }, onCommit: store.syncAudioEngine)
                        RotaryKnobView(label: "Drive", value: $store.channels[idx].filter.drive, range: 0...1, defaultValue: 0.08, accentColor: Color(hex: 0xF43F5E), midiBadge: "CC30", format: { "\(Int($0 * 100))%" }, onCommit: store.syncAudioEngine)
                        RotaryKnobView(label: "LFO Depth", value: $store.channels[idx].filter.lfoDepth, range: 0...1, defaultValue: 0.05, accentColor: Color(hex: 0x38BDF8), format: { "\(Int($0 * 100))%" }, onCommit: store.syncAudioEngine)
                        RotaryKnobView(label: "Reverb", value: $store.channels[idx].reverbSend, range: 0...1, defaultValue: 0.28, accentColor: Color(hex: 0x38BDF8), format: { "\(Int($0 * 100))%" }, onCommit: store.syncAudioEngine)
                        RotaryKnobView(label: "Delay", value: $store.channels[idx].delaySend, range: 0...1, defaultValue: 0.14, accentColor: Color(hex: 0x38BDF8), format: { "\(Int($0 * 100))%" }, onCommit: store.syncAudioEngine)
                    }
                }
                .padding(12)
                .background(Color(hex: 0x0B0D0F).opacity(0.6))
                .cornerRadius(7)
                .frame(width: 270)
            }
        }
        .padding(12)
        .background(Color(hex: 0x16191D))
        .cornerRadius(9)
        .overlay(RoundedRectangle(cornerRadius: 9).stroke(Color.white.opacity(0.1), lineWidth: 1))
    }
}
