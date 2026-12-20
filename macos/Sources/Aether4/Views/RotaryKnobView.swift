import SwiftUI

public struct RotaryKnobView: View {
    public let label: String
    @Binding public var value: Double
    public let range: ClosedRange<Double>
    public let defaultValue: Double
    public var logarithmic: Bool = false
    public var accentColor: Color = Color(hex: 0xF59E0B)
    public var midiBadge: String? = nil
    public var format: (Double) -> String
    public var onCommit: () -> Void

    @State private var dragStartNorm: Double? = nil

    private func toNorm(_ v: Double) -> Double {
        let clamped = min(max(v, range.lowerBound), range.upperBound)
        if logarithmic && range.lowerBound > 0 {
            return log(clamped / range.lowerBound) / log(range.upperBound / range.lowerBound)
        }
        return (clamped - range.lowerBound) / max(0.0001, range.upperBound - range.lowerBound)
    }

    private func fromNorm(_ n: Double) -> Double {
        let clamped = min(max(n, 0), 1)
        if logarithmic && range.lowerBound > 0 {
            return range.lowerBound * pow(range.upperBound / range.lowerBound, clamped)
        }
        return range.lowerBound + clamped * (range.upperBound - range.lowerBound)
    }

    public var body: some View {
        let norm = toNorm(value)
        let angleDeg = -135.0 + norm * 270.0

        VStack(spacing: 3) {
            ZStack {
                // Background track
                Circle()
                    .trim(from: 0.125, to: 0.875)
                    .stroke(Color.white.opacity(0.1), style: StrokeStyle(lineWidth: 3.5, lineCap: .round))
                    .rotationEffect(.degrees(90))
                    .frame(width: 44, height: 44)

                // Active arc
                Circle()
                    .trim(from: 0.125, to: 0.125 + 0.75 * max(0.005, norm))
                    .stroke(accentColor, style: StrokeStyle(lineWidth: 3.5, lineCap: .round))
                    .rotationEffect(.degrees(90))
                    .frame(width: 44, height: 44)

                // Machined cap
                Circle()
                    .fill(Color(hex: 0x1A1E24))
                    .overlay(Circle().stroke(Color.white.opacity(0.14), lineWidth: 1))
                    .frame(width: 32, height: 32)

                // Indicator notch
                Rectangle()
                    .fill(accentColor)
                    .frame(width: 2.2, height: 11)
                    .offset(y: -7)
                    .rotationEffect(.degrees(angleDeg))
            }
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { g in
                        if dragStartNorm == nil { dragStartNorm = toNorm(value) }
                        let delta = -Double(g.translation.height) / 140.0
                        value = fromNorm((dragStartNorm ?? 0) + delta)
                        onCommit()
                    }
                    .onEnded { _ in
                        dragStartNorm = nil
                    }
            )
            .onTapGesture(count: 2) {
                value = defaultValue
                onCommit()
            }

            Text(label)
                .font(.system(size: 10, weight: .semibold))
                .foregroundColor(Color(hex: 0x9BA3AE))
                .lineLimit(1)

            Text(format(value))
                .font(.system(size: 10, design: .monospaced))
                .foregroundColor(.white)

            if let badge = midiBadge {
                Text(badge)
                    .font(.system(size: 8, design: .monospaced))
                    .foregroundColor(Color(hex: 0x646C77))
            }
        }
        .frame(maxWidth: .infinity)
    }
}
