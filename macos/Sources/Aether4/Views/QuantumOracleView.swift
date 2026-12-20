import SwiftUI

public struct QuantumOracleView: View {
    @ObservedObject public var store: SamplerStore

    public var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Label("QUANTUM ORACLE // INTENTION SAMPLER", systemImage: "atom")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(Color(hex: 0x5EEAD4))
                Spacer()
                Button("Close") { store.showQuantumOracle = false }
                    .controlSize(.small)
            }

            HStack(alignment: .top, spacing: 16) {
                // Left Controls
                VStack(alignment: .leading, spacing: 12) {
                    VStack(alignment: .leading, spacing: 5) {
                        Text("1. SET YOUR MENTAL INTENTION")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundColor(Color(hex: 0x9BA3AE))
                        TextField("Hold a thought, mood, or sonic memory...", text: $store.oracleIntention)
                            .textFieldStyle(.roundedBorder)
                    }

                    VStack(alignment: .leading, spacing: 5) {
                        Text("2. SELECT QUANTUM ANOMALY MODE")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundColor(Color(hex: 0x9BA3AE))
                        HStack(spacing: 6) {
                            ForEach(QuantumAnomalyType.allCases) { mode in
                                let active = store.oracleAnomalyType == mode
                                Button(mode.displayName) {
                                    store.oracleAnomalyType = mode
                                }
                                .font(.system(size: 10, weight: .bold))
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(active ? Color(hex: 0x14B8A6).opacity(0.25) : Color(hex: 0x1E2228))
                                .foregroundColor(active ? Color(hex: 0x5EEAD4) : .white)
                                .cornerRadius(5)
                                .buttonStyle(.plain)
                            }
                        }
                        Text(store.oracleAnomalyType.summary)
                            .font(.system(size: 11))
                            .foregroundColor(Color(hex: 0x646C77))
                    }

                    VStack(alignment: .leading, spacing: 6) {
                        Text("3. COLLAPSE WAVEFUNCTION & LOAD")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundColor(Color(hex: 0x9BA3AE))
                        HStack(spacing: 8) {
                            Button {
                                store.triggerQuantumWithFocus(channels: [store.activeChannelId])
                            } label: {
                                Text(
                                    store.focusCountdown != nil
                                        ? "Hold Intention (\(store.focusCountdown!)s)..."
                                        : "Focus & Load CH \(store.activeChannelId + 1)"
                                )
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(Color(hex: 0x14B8A6))
                            .disabled(store.isCollapsingOracle || store.focusCountdown != nil)

                            Button("Instant CH \(store.activeChannelId + 1)") {
                                Task { await store.executeQuantumCollapse(channels: [store.activeChannelId]) }
                            }
                            .disabled(store.isCollapsingOracle || store.focusCountdown != nil)

                            Button("Quantum Quartet (All 4)") {
                                Task { await store.executeQuantumCollapse(channels: [0, 1, 2, 3]) }
                            }
                            .tint(Color(hex: 0xF59E0B))
                            .disabled(store.isCollapsingOracle || store.focusCountdown != nil)
                        }
                    }

                    if !store.oracleStatus.isEmpty {
                        Text(store.oracleStatus)
                            .font(.system(size: 11, design: .monospaced))
                            .foregroundColor(Color(hex: 0x5EEAD4))
                            .padding(8)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color(hex: 0x090B0D))
                            .cornerRadius(6)
                    }

                    if let sample = store.oracleManifestedSample {
                        VStack(alignment: .leading, spacing: 3) {
                            Text("MANIFESTED SAMPLE")
                                .font(.system(size: 9, weight: .bold))
                                .foregroundColor(Color(hex: 0x14B8A6))
                            Text(sample.title)
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundColor(.white)
                            Text("Type: \(sample.category.rawValue) · Source: \(sample.source.rawValue) · \(sample.duration)s")
                                .font(.system(size: 11))
                                .foregroundColor(Color(hex: 0x9BA3AE))
                        }
                        .padding(10)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color(hex: 0x14B8A6).opacity(0.09))
                        .cornerRadius(6)
                    }
                }
                .frame(maxWidth: .infinity)

                // Right 2D Quantum Field Canvas
                VStack(spacing: 8) {
                    Canvas { ctx, size in
                        ctx.fill(Path(CGRect(origin: .zero, size: size)), with: .color(Color(hex: 0x07090B)))
                        let centerPt = CGPoint(x: size.width / 2, y: size.height / 2)
                        for r in [36.0, 74.0, 112.0] {
                            let ring = CGRect(x: centerPt.x - r, y: centerPt.y - r, width: r * 2, height: r * 2)
                            ctx.stroke(Path(ellipseIn: ring), with: .color(.white.opacity(0.07)), lineWidth: 1)
                        }

                        if let res = store.oracleResult {
                            for p in res.points {
                                let rect = CGRect(x: p.x * size.width - 1.5, y: p.y * size.height - 1.5, width: 3, height: 3)
                                ctx.fill(Path(ellipseIn: rect), with: .color(Color.white.opacity(0.45)))
                            }
                            let cx = res.center.x * size.width
                            let cy = res.center.y * size.height
                            let rad = max(14, res.radius * size.width)
                            let color: Color = res.resolvedType == .attractor ? Color(hex: 0x14B8A6) : (res.resolvedType == .void ? Color(hex: 0xF59E0B) : Color(hex: 0x38BDF8))
                            let zone = CGRect(x: cx - rad, y: cy - rad, width: rad * 2, height: rad * 2)
                            ctx.fill(Path(ellipseIn: zone), with: .color(color.opacity(0.2)))
                            ctx.stroke(Path(ellipseIn: zone), with: .color(color), lineWidth: 1.6)
                        }
                    }
                    .frame(width: 240, height: 240)
                    .cornerRadius(6)
                    .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color.white.opacity(0.1), lineWidth: 1))

                    if let res = store.oracleResult {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("\(res.resolvedType.displayName) · Z: \(String(format: "%.2f", res.zScore)) · PWR: \(String(format: "%.2f", res.power))")
                                .foregroundColor(Color(hex: 0x5EEAD4))
                            Text("PAGE \(res.pageOffset) · \(res.selectedSource.rawValue)\(res.archiveCollection.map { "/\($0)" } ?? "")")
                            Text("SRC: \(res.entropySource)")
                                .foregroundColor(Color(hex: 0x646C77))
                            Text("HEX: \(res.entropyHex)")
                                .foregroundColor(Color(hex: 0x646C77))
                                .lineLimit(1)
                        }
                        .font(.system(size: 9, design: .monospaced))
                        .frame(width: 240, alignment: .leading)
                    } else {
                        Text("Awaiting quantum field collapse...")
                            .font(.system(size: 10, design: .monospaced))
                            .foregroundColor(Color(hex: 0x646C77))
                    }
                }
                .padding(10)
                .background(Color(hex: 0x0B0D0F))
                .cornerRadius(8)
            }
        }
        .padding(20)
        .frame(width: 740)
        .background(Color(hex: 0x14171B))
    }
}
