import SwiftUI

public struct WaveformView: View {
    public let peaks: [Float]
    @Binding public var position: Double
    public let spray: Double
    public let accentColor: Color
    public let grains: [GrainVisual]
    public let sampleTitle: String
    public let durationSec: Int
    public let freeze: Bool
    public let onCommit: () -> Void

    public var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .topLeading) {
                Color(hex: 0x090B0D)

                Canvas { ctx, size in
                    let w = size.width
                    let h = size.height
                    let midY = h / 2

                    // Zero crossing line
                    var midPath = Path()
                    midPath.move(to: CGPoint(x: 0, y: midY))
                    midPath.addLine(to: CGPoint(x: w, y: midY))
                    ctx.stroke(midPath, with: .color(.white.opacity(0.06)), lineWidth: 1)

                    // Spray highlight band
                    let posX = position * w
                    let halfSpray = (spray * 0.5) * w
                    let sprayRect = CGRect(x: max(0, posX - halfSpray), y: 0, width: min(w, halfSpray * 2), height: h)
                    ctx.fill(Path(sprayRect), with: .color(accentColor.opacity(0.14)))

                    // Waveform peaks
                    if !peaks.isEmpty {
                        let barW = w / CGFloat(peaks.count)
                        for (i, peak) in peaks.enumerated() {
                            let x = CGFloat(i) * barW
                            let amp = max(2, CGFloat(peak) * (h * 0.42))
                            let normX = Double(i) / Double(peaks.count)
                            let inSpray = abs(normX - position) <= spray * 0.5 + 0.015
                            let rect = CGRect(x: x, y: midY - amp, width: max(1, barW - 1), height: amp * 2)
                            ctx.fill(Path(rect), with: .color(inSpray ? accentColor : Color.white.opacity(0.28)))
                        }
                    }

                    // Live grain particles from CoreAudio DSP
                    for g in grains {
                        let gx = CGFloat(g.pos) * w
                        let gy = midY + CGFloat(g.pan) * (h * 0.34)
                        let env = sin(Float.pi * min(1, max(0, g.age)))
                        let rad = CGFloat(2.2 + env * 3.8)
                        let dot = CGRect(x: gx - rad, y: gy - rad, width: rad * 2, height: rad * 2)
                        ctx.fill(Path(ellipseIn: dot), with: .color(.white.opacity(Double(0.25 + env * 0.7))))
                    }

                    // Main grain playhead cursor
                    var cursor = Path()
                    cursor.move(to: CGPoint(x: posX, y: 0))
                    cursor.addLine(to: CGPoint(x: posX, y: h))
                    ctx.stroke(cursor, with: .color(.white), lineWidth: 1.5)
                }

                // HUD overlay
                HStack {
                    Text(sampleTitle.isEmpty ? "No sample loaded" : sampleTitle)
                        .lineLimit(1)
                    Spacer()
                    Text("POS \(Int(position * 100))% · \(durationSec)s · \(grains.count) GRAINS\(freeze ? " · FROZEN" : "")")
                }
                .font(.system(size: 10, design: .monospaced))
                .foregroundColor(Color(hex: 0x9BA3AE))
                .padding(.horizontal, 10)
                .padding(.top, 6)
            }
            .clipShape(RoundedRectangle(cornerRadius: 7))
            .overlay(RoundedRectangle(cornerRadius: 7).stroke(Color.white.opacity(0.12), lineWidth: 1))
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { g in
                        let next = min(max(Double(g.location.x / max(1, geo.size.width)), 0), 1)
                        position = next
                        onCommit()
                    }
            )
        }
        .frame(height: 118)
    }
}
