import SwiftUI

public struct SequencerAndControllerView: View {
    @ObservedObject public var store: SamplerStore
    @State private var selectedTab: Int = 0

    public var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                tabButton("CH \(store.activeChannelId + 1) Step Sequencer", idx: 0)
                tabButton("Microtonal (\(store.activeScale.name))", idx: 1)
                tabButton("Alesis VI49 Controller", idx: 2)
                Spacer()
            }

            if selectedTab == 0 {
                sequencerPanel
            } else if selectedTab == 1 {
                microtonalPanel
            } else {
                vi49Panel
            }
        }
        .padding(12)
        .background(Color(hex: 0x16191D))
        .cornerRadius(9)
        .overlay(RoundedRectangle(cornerRadius: 9).stroke(Color.white.opacity(0.1), lineWidth: 1))
    }

    private func tabButton(_ title: String, idx: Int) -> some View {
        Button(title) { selectedTab = idx }
            .font(.system(size: 11, weight: .semibold))
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(selectedTab == idx ? Color(hex: 0x252A31) : Color.clear)
            .foregroundColor(selectedTab == idx ? .white : Color(hex: 0x9BA3AE))
            .cornerRadius(5)
            .buttonStyle(.plain)
    }

    // MARK: - 16-Step Microtonal Sequencer

    private var sequencerPanel: some View {
        let chIdx = store.activeChannelId
        let ch = store.channels[chIdx]
        let localStep = store.currentStep >= 0 ? store.currentStep % max(1, ch.sequencer.length) : -1

        return VStack(spacing: 10) {
            HStack(spacing: 8) {
                Button(ch.sequencer.enabled ? "SEQ ON" : "SEQ OFF") {
                    store.channels[chIdx].sequencer.enabled.toggle()
                }
                .buttonStyle(.borderedProminent)
                .tint(ch.sequencer.enabled ? ch.accentColor : Color(hex: 0x2A2F36))
                .controlSize(.small)

                Picker("LEN", selection: $store.channels[chIdx].sequencer.length) {
                    ForEach([4, 5, 6, 7, 8, 12, 16], id: \.self) { Text("\($0)").tag($0) }
                }
                .frame(width: 90)
                .controlSize(.small)

                Picker("DIV", selection: $store.channels[chIdx].sequencer.division) {
                    ForEach(SeqDivision.allCases) { d in Text(d.rawValue).tag(d) }
                }
                .frame(width: 95)
                .controlSize(.small)

                Spacer()

                Button("EUC 5") { applyEuclidean(chIdx, pulses: 5) }.controlSize(.small)
                Button("EUC 7") { applyEuclidean(chIdx, pulses: 7) }.controlSize(.small)
                Button("RAND") { randomizeSeq(chIdx) }.controlSize(.small)
                Button("CLEAR") {
                    for i in 0..<16 {
                        store.channels[chIdx].sequencer.steps[i].active = false
                        store.channels[chIdx].sequencer.steps[i].degree = 0
                        store.channels[chIdx].sequencer.steps[i].ratchet = 1
                    }
                }.controlSize(.small)
            }

            HStack(spacing: 4) {
                ForEach(0..<16, id: \.self) { i in
                    let st = ch.sequencer.steps[i]
                    let isCur = ch.sequencer.enabled && i == localStep
                    let out = i >= ch.sequencer.length
                    VStack(spacing: 4) {
                        Button("\(i + 1)") {
                            store.channels[chIdx].sequencer.steps[i].active.toggle()
                        }
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .frame(maxWidth: .infinity, minHeight: 22)
                        .background(st.active ? ch.accentColor : Color(hex: 0x1D2127))
                        .foregroundColor(st.active ? Color(hex: 0x090B0D) : Color(hex: 0x646C77))
                        .cornerRadius(3)
                        .buttonStyle(.plain)

                        // Degree stepper button (click to increment, right-click or cycle)
                        Button("\(st.degree >= 0 ? "+" : "")\(st.degree)°") {
                            let next = st.degree >= 12 ? -6 : st.degree + 1
                            store.channels[chIdx].sequencer.steps[i].degree = next
                        }
                        .font(.system(size: 9, design: .monospaced))
                        .foregroundColor(.white)
                        .buttonStyle(.plain)

                        Button("\(st.ratchet)x") {
                            store.channels[chIdx].sequencer.steps[i].ratchet = (st.ratchet % 4) + 1
                        }
                        .font(.system(size: 9, design: .monospaced))
                        .foregroundColor(Color(hex: 0x9BA3AE))
                        .buttonStyle(.plain)
                    }
                    .padding(4)
                    .background(Color(hex: 0x090B0D))
                    .cornerRadius(5)
                    .overlay(
                        RoundedRectangle(cornerRadius: 5)
                            .stroke(isCur ? Color.white : (st.active ? ch.accentColor.opacity(0.6) : Color.white.opacity(0.06)), lineWidth: isCur ? 1.5 : 1)
                    )
                    .opacity(out ? 0.32 : 1.0)
                }
            }
        }
    }

    private func applyEuclidean(_ chIdx: Int, pulses: Int) {
        let len = store.channels[chIdx].sequencer.length
        for i in 0..<len {
            let hit = ((i + 1) * pulses) / len > (i * pulses) / len
            store.channels[chIdx].sequencer.steps[i].active = hit
        }
    }

    private func randomizeSeq(_ chIdx: Int) {
        let n = max(5, store.activeScale.cents.count)
        for i in 0..<16 {
            store.channels[chIdx].sequencer.steps[i].active = Double.random(in: 0...1) < 0.48
            store.channels[chIdx].sequencer.steps[i].degree = Int.random(in: -3...min(12, n))
            store.channels[chIdx].sequencer.steps[i].ratchet = Double.random(in: 0...1) < 0.16 ? 2 : 1
        }
    }

    // MARK: - Microtonal Tuning Ribbon & Scala (.scl) Importer

    private var microtonalPanel: some View {
        let scale = store.activeScale
        let count = min(20, max(8, scale.cents.count + 1))

        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Picker("Scale", selection: $store.activeScaleId) {
                    ForEach(store.scales) { s in
                        Text("\(s.name) (\(s.cents.count))").tag(s.id)
                    }
                }
                .frame(width: 240)
                .controlSize(.small)
                .onChange(of: store.activeScaleId) { _, _ in store.syncAudioEngine() }

                Button("Import .SCL") { store.importScalaFile() }
                    .controlSize(.small)

                Text(scale.description)
                    .font(.system(size: 11))
                    .foregroundColor(Color(hex: 0x646C77))
                    .lineLimit(1)
                Spacer()
            }

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 4) {
                    ForEach(0..<count, id: \.self) { deg in
                        let cents = MicrotonalEngine.degreeToCents(Double(deg), scale: scale)
                        let hz = MicrotonalEngine.degreeToHz(Double(deg), scale: scale, a4Hz: store.rootFreqHz)
                        let isRoot = deg == 0 || deg == scale.cents.count
                        Button {
                            let ratio = MicrotonalEngine.degreeToPlaybackRatio(Double(deg), scale: scale)
                            store.audioEngine.triggerChannel(store.activeChannelId, pitchRatioOverride: ratio, velocity: 0.9, burst: 4)
                        } label: {
                            VStack(spacing: 4) {
                                Text(isRoot ? "1/1" : "+\(deg)")
                                    .font(.system(size: 10, weight: .bold, design: .monospaced))
                                Spacer()
                                Text("\(Int(cents.rounded()))¢")
                                    .font(.system(size: 9, design: .monospaced))
                                    .foregroundColor(Color(hex: 0x9BA3AE))
                                Text("\(Int(hz.rounded()))Hz")
                                    .font(.system(size: 8, design: .monospaced))
                                    .foregroundColor(Color(hex: 0x646C77))
                            }
                            .padding(6)
                            .frame(width: 48, height: 68)
                            .background(isRoot ? Color(hex: 0x332714) : Color(hex: 0x1E2228))
                            .cornerRadius(5)
                            .overlay(RoundedRectangle(cornerRadius: 5).stroke(isRoot ? Color(hex: 0xF59E0B) : Color.white.opacity(0.12), lineWidth: 1))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }

    // MARK: - Alesis VI49 Interactive Controller Map

    private var vi49Panel: some View {
        let pads = store.midiMappings.filter { $0.id.hasPrefix("pad-") }

        return HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                Text("16 VELOCITY PADS (NOTES 36–51 · CLICK TO TEST)")
                    .font(.system(size: 9, weight: .bold))
                    .foregroundColor(Color(hex: 0x9BA3AE))
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 4), spacing: 6) {
                    ForEach(pads) { pad in
                        Button {
                            store.handleMidiAction(target: pad.target, norm: 0.9)
                        } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("\(pad.hardwareControl) · N\(pad.number)")
                                    .font(.system(size: 8, design: .monospaced))
                                    .foregroundColor(Color(hex: 0x38BDF8))
                                Text(pad.label)
                                    .font(.system(size: 10, weight: .semibold))
                                    .foregroundColor(.white)
                                    .lineLimit(1)
                            }
                            .padding(6)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color(hex: 0x1E2329))
                            .cornerRadius(5)
                            .overlay(RoundedRectangle(cornerRadius: 5).stroke(Color.white.opacity(0.12), lineWidth: 1))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .frame(maxWidth: .infinity)

            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text(store.hasAlesisVI49 ? "ALESIS VI49 CONNECTED" : (store.midiDeviceNames.first ?? "NO MIDI DEVICE"))
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .foregroundColor(store.midiDeviceNames.isEmpty ? Color(hex: 0x646C77) : Color(hex: 0x22C55E))
                    Spacer()
                    Button("Rescan MIDI") { store.midiManager.refreshSources() }.controlSize(.mini)
                    Button("Reset VI49") {
                        let defs = CoreMidiManager.defaultAlesisVI49Mappings()
                        store.midiManager.mappings = defs
                        store.midiMappings = defs
                        store.showToast("Restored Alesis VI49 defaults.")
                    }.controlSize(.mini)
                }

                Text("LIVE COREMIDI MONITOR (KNOBS CC20–31 · BTNS CC48–83 · DAW CLOCK)")
                    .font(.system(size: 9, weight: .bold))
                    .foregroundColor(Color(hex: 0x646C77))

                ScrollView {
                    VStack(alignment: .leading, spacing: 3) {
                        if store.midiLogs.isEmpty {
                            Text("Plug in your Alesis VI49 via USB — CoreMIDI connects automatically with zero setup.")
                                .font(.system(size: 10, design: .monospaced))
                                .foregroundColor(Color(hex: 0x646C77))
                        } else {
                            ForEach(store.midiLogs.prefix(8)) { log in
                                Text(log.summary)
                                    .font(.system(size: 10, design: .monospaced))
                                    .foregroundColor(Color(hex: 0x9BA3AE))
                            }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .frame(height: 110)
                .padding(8)
                .background(Color(hex: 0x090B0D))
                .cornerRadius(6)
            }
            .frame(maxWidth: .infinity)
        }
    }
}
