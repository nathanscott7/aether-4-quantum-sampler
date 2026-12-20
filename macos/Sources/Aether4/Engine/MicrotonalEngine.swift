import Foundation

public enum MicrotonalEngine {
    private static func edoCents(_ steps: Int, period: Double = 1200.0) -> [Double] {
        (1...steps).map { (period * Double($0)) / Double(steps) }
    }

    private static func ratioToCents(_ num: Double, _ den: Double) -> Double {
        1200.0 * log2(num / den)
    }

    public static let builtinScales: [MicrotonalScale] = [
        MicrotonalScale(
            id: "12-tet",
            name: "12-TET Standard",
            description: "12-tone equal temperament (100¢ steps)",
            cents: edoCents(12),
            isCustom: false
        ),
        MicrotonalScale(
            id: "19-tet",
            name: "19-TET Meantone",
            description: "19 equal divisions of the octave (63.16¢) — sweeter thirds",
            cents: edoCents(19),
            isCustom: false
        ),
        MicrotonalScale(
            id: "24-tet",
            name: "24-TET Quarter-Tone",
            description: "24 equal divisions of the octave (50¢ quarter-tones)",
            cents: edoCents(24),
            isCustom: false
        ),
        MicrotonalScale(
            id: "31-tet",
            name: "31-TET Huygens",
            description: "31-tone equal temperament — near-just 5-limit & 7-limit intervals",
            cents: edoCents(31),
            isCustom: false
        ),
        MicrotonalScale(
            id: "just-5-limit",
            name: "5-Limit Just Intonation",
            description: "Pure harmonic ratios: 1/1, 9/8, 5/4, 4/3, 3/2, 5/3, 15/8, 2/1",
            cents: [
                ratioToCents(9, 8), ratioToCents(5, 4), ratioToCents(4, 3),
                ratioToCents(3, 2), ratioToCents(5, 3), ratioToCents(15, 8), 1200.0
            ],
            isCustom: false
        ),
        MicrotonalScale(
            id: "bohlen-pierce",
            name: "Bohlen-Pierce (13-ED3)",
            description: "13 equal divisions of the 3:1 tritave (1901.96¢ period)",
            cents: edoCents(13, period: 1901.955),
            isCustom: false
        ),
        MicrotonalScale(
            id: "slendro",
            name: "Javanese Slendro",
            description: "5-tone Javanese gamelan tuning (~240¢ intervals)",
            cents: [232, 474, 718, 956, 1200],
            isCustom: false
        ),
        MicrotonalScale(
            id: "pelog",
            name: "Balinese Pelog",
            description: "7-tone Balinese gamelan asymmetric scale",
            cents: [120, 270, 540, 670, 785, 950, 1200],
            isCustom: false
        ),
        MicrotonalScale(
            id: "maqam-hijaz",
            name: "Maqam Hijaz",
            description: "Arabic maqam with neutral & augmented microtones",
            cents: [112, 386, 498, 702, 814, 1018, 1200],
            isCustom: false
        ),
        MicrotonalScale(
            id: "pythagorean",
            name: "Pythagorean 3-Limit",
            description: "Stacked pure 3:2 fifths",
            cents: [
                ratioToCents(256, 243), ratioToCents(9, 8), ratioToCents(32, 27),
                ratioToCents(81, 64), ratioToCents(4, 3), ratioToCents(729, 512),
                ratioToCents(3, 2), ratioToCents(128, 81), ratioToCents(27, 16),
                ratioToCents(16, 9), ratioToCents(243, 128), 1200.0
            ],
            isCustom: false
        )
    ]

    public static func degreeToCents(_ degree: Double, scale: MicrotonalScale) -> Double {
        let n = scale.cents.count
        guard n > 0 else { return degree * 100.0 }
        let period = scale.cents.last ?? 1200.0
        let whole = Int(degree.rounded())
        let octaves = Int(floor(Double(whole) / Double(n)))
        var stepInOctave = whole % n
        if stepInOctave < 0 { stepInOctave += n }
        let stepCents = stepInOctave == 0 ? 0.0 : scale.cents[stepInOctave - 1]
        return Double(octaves) * period + stepCents
    }

    public static func degreeToPlaybackRatio(_ degree: Double, scale: MicrotonalScale) -> Double {
        pow(2.0, degreeToCents(degree, scale: scale) / 1200.0)
    }

    public static func midiNoteToPlaybackRatio(
        _ midiNote: Int,
        scale: MicrotonalScale,
        rootMidiNote: Int = 60,
        a4Hz: Double = 440.0
    ) -> Double {
        let cents = degreeToCents(Double(midiNote - rootMidiNote), scale: scale)
        return pow(2.0, cents / 1200.0) * (a4Hz / 440.0)
    }

    public static func degreeToHz(_ degree: Double, scale: MicrotonalScale, a4Hz: Double = 440.0) -> Double {
        let c4Hz = a4Hz * pow(2.0, -9.0 / 12.0)
        return c4Hz * degreeToPlaybackRatio(degree, scale: scale)
    }

    public static func parseScalaFile(url: URL) throws -> MicrotonalScale {
        let content = try String(contentsOf: url, encoding: .utf8)
        let lines = content
            .components(separatedBy: .newlines)
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty && !$0.hasPrefix("!") }

        guard lines.count >= 3, let count = Int(lines[1]), count > 0 else {
            throw NSError(domain: "Aether4.Scala", code: 1, userInfo: [NSLocalizedDescriptionKey: "Invalid Scala (.scl) file format."])
        }

        let description = lines[0]
        var cents: [Double] = []
        for i in 2..<lines.count {
            if cents.count >= count { break }
            guard let token = lines[i].split(whereSeparator: { $0.isWhitespace }).first else { continue }
            let str = String(token)
            if str.contains(".") {
                if let val = Double(str) { cents.append(val) }
            } else if str.contains("/") {
                let parts = str.split(separator: "/")
                if parts.count == 2, let n = Double(parts[0]), let d = Double(parts[1]), n > 0, d > 0 {
                    cents.append(ratioToCents(n, d))
                }
            } else if let n = Double(str), n > 0 {
                cents.append(ratioToCents(n, 1.0))
            }
        }

        guard !cents.isEmpty else {
            throw NSError(domain: "Aether4.Scala", code: 2, userInfo: [NSLocalizedDescriptionKey: "No valid intervals found in .scl file."])
        }

        return MicrotonalScale(
            id: "scl-\(UUID().uuidString.prefix(8))",
            name: url.deletingPathExtension().lastPathComponent,
            description: description,
            cents: cents,
            isCustom: true
        )
    }
}
