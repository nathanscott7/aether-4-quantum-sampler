import Foundation
import Security
import CryptoKit

public final class QuantumOracleService {
    private let session: URLSession
    private let archiveCollections = [
        "78rpm", "oldtimeradio", "nasaaudiocollection", "netlabels",
        "opensource_audio", "librivoxaudio", "audio_music", "etree"
    ]

    public init() {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.timeoutIntervalForRequest = 4.5
        self.session = URLSession(configuration: cfg)
    }

    public func collapse(
        intention: String,
        anomalyType: QuantumAnomalyType,
        includeFreesound: Bool
    ) async -> QuantumOracleResult {
        let (bytes, sourceName) = await fetchQuantumBytes(count: 800)

        // Generate 200 2D quantum points
        let numPoints = min(200, bytes.count / 4)
        var points: [QuantumPoint] = []
        points.reserveCapacity(numPoints)
        for i in 0..<numPoints {
            let xRaw = (UInt16(bytes[i * 4]) << 8) | UInt16(bytes[i * 4 + 1])
            let yRaw = (UInt16(bytes[i * 4 + 2]) << 8) | UInt16(bytes[i * 4 + 3])
            points.append(QuantumPoint(x: Double(xRaw) / 65535.0, y: Double(yRaw) / 65535.0))
        }

        // 16x16 spatial density scan for Attractor & Void
        let gridSize = 16
        let radius = 0.14
        let expected = Double(numPoints) * Double.pi * radius * radius
        let stdDev = sqrt(max(1.0, expected * (1.0 - Double.pi * radius * radius)))

        var maxCount = -1
        var maxCenter = QuantumPoint(x: 0.5, y: 0.5)
        var minCount = Int.max
        var minCenter = QuantumPoint(x: 0.5, y: 0.5)

        for gx in 1..<(gridSize - 1) {
            for gy in 1..<(gridSize - 1) {
                let cx = (Double(gx) + 0.5) / Double(gridSize)
                let cy = (Double(gy) + 0.5) / Double(gridSize)
                var count = 0
                for p in points {
                    let dx = p.x - cx
                    let dy = p.y - cy
                    if dx * dx + dy * dy <= radius * radius { count += 1 }
                }
                if count > maxCount {
                    maxCount = count
                    maxCenter = QuantumPoint(x: cx, y: cy)
                }
                if count < minCount {
                    minCount = count
                    minCenter = QuantumPoint(x: cx, y: cy)
                }
            }
        }

        let attractorZ = (Double(maxCount) - expected) / stdDev
        let voidZ = (expected - Double(minCount)) / stdDev

        let resolvedType: QuantumAnomalyType
        let center: QuantumPoint
        let zScore: Double
        let power: Double

        if anomalyType == .chaos {
            resolvedType = .chaos
            center = points.first ?? QuantumPoint(x: 0.5, y: 0.5)
            zScore = ((abs(attractorZ - voidZ) + 1.1) * 100).rounded() / 100
            power = ((1.2 + Double(bytes[0]) / 128.0) * 100).rounded() / 100
        } else {
            if anomalyType == .void {
                resolvedType = .void
            } else if anomalyType == .anomaly {
                resolvedType = voidZ > attractorZ ? .void : .attractor
            } else {
                resolvedType = .attractor
            }
            center = resolvedType == .attractor ? maxCenter : minCenter
            let rawZ = resolvedType == .attractor ? attractorZ : -voidZ
            zScore = (rawZ * 100).rounded() / 100
            power = (max(1.05, abs(zScore) * 1.45 + 0.8) * 100).rounded() / 100
        }

        let categories = SampleCategory.selectable
        var sources: [SampleSource] = [.internetArchive, .wikimedia, .openverse, .loc]
        if includeFreesound { sources.append(.freesound) }

        let catIdx = min(categories.count - 1, Int(center.x * Double(categories.count)))
        let srcIdx = min(sources.count - 1, Int(center.y * Double(sources.count)))
        let selectedSource = sources[srcIdx]

        let b0 = Int(bytes[bytes.count - 3])
        let b1 = Int(bytes[bytes.count - 2])
        let b2 = Int(bytes[bytes.count - 1])

        let maxDepth: Int
        switch selectedSource {
        case .internetArchive: maxDepth = 180
        case .wikimedia: maxDepth = 120
        case .openverse: maxDepth = 35
        case .loc: maxDepth = 25
        case .freesound: maxDepth = 250
        default: maxDepth = 20
        }

        let pageOffset = (((b0 << 8) | b1) % maxDepth) + 1
        let itemIndex = b2 % 14
        let collection = selectedSource == .internetArchive ? archiveCollections[b0 % archiveCollections.count] : nil
        let hex = bytes.prefix(16).map { String(format: "%02X", $0) }.joined()

        return QuantumOracleResult(
            intention: intention.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "Open synchronicity" : intention,
            anomalyType: anomalyType,
            resolvedType: resolvedType,
            entropySource: sourceName,
            entropyHex: hex,
            zScore: zScore,
            power: power,
            radius: anomalyType == .chaos ? 0.08 : radius,
            center: center,
            points: points,
            selectedCategory: categories[catIdx],
            selectedSource: selectedSource,
            archiveCollection: collection,
            pageOffset: pageOffset,
            itemIndex: itemIndex
        )
    }

    private func fetchQuantumBytes(count: Int) async -> ([UInt8], String) {
        // 1. ANU Quantum Vacuum Fluctuations
        if let url = URL(string: "https://qrng.anu.edu.au/API/jsonI.php?length=\(min(1024, count))&type=uint8"),
           let (data, res) = try? await session.data(from: url),
           (res as? HTTPURLResponse)?.statusCode == 200,
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let arr = json["data"] as? [Int], arr.count >= count {
            return (arr.prefix(count).map { UInt8(clamping: $0) }, "ANU Quantum Vacuum RNG")
        }

        // 2. LFDR Photonic QRNG
        if let url = URL(string: "https://lfdr.de/qrng_api/qrng?length=\(min(512, count))&format=HEX"),
           let (data, res) = try? await session.data(from: url),
           (res as? HTTPURLResponse)?.statusCode == 200,
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let hex = json["qrn"] as? String {
            let parsed = hexToBytes(hex)
            if parsed.count >= 64 {
                return (expandSeed(parsed, to: count), "LFDR Photonic Quantum RNG")
            }
        }

        // 3. NIST Randomness Beacon v2
        if let url = URL(string: "https://beacon.nist.gov/beacon/2.0/pulse/last"),
           let (data, res) = try? await session.data(from: url),
           (res as? HTTPURLResponse)?.statusCode == 200,
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           let pulse = json["pulse"] as? [String: Any],
           let outputHex = pulse["outputValue"] as? String {
            return (expandSeed(Array(outputHex.utf8), to: count), "NIST Randomness Beacon v2")
        }

        // 4. Apple Secure Enclave / Hardware CSPRNG
        var out = [UInt8](repeating: 0, count: count)
        _ = SecRandomCopyBytes(kSecRandomDefault, count, &out)
        return (out, "macOS Hardware CSPRNG (Fallback)")
    }

    private func hexToBytes(_ hex: String) -> [UInt8] {
        var bytes: [UInt8] = []
        var idx = hex.startIndex
        while idx < hex.endIndex {
            guard let next = hex.index(idx, offsetBy: 2, limitedBy: hex.endIndex) else { break }
            if let b = UInt8(hex[idx..<next], radix: 16) { bytes.append(b) }
            idx = next
        }
        return bytes
    }

    private func expandSeed(_ seed: [UInt8], to count: Int) -> [UInt8] {
        var result: [UInt8] = []
        result.reserveCapacity(count)
        var round: UInt32 = 0
        while result.count < count {
            var localEntropy = [UInt8](repeating: 0, count: 16)
            _ = SecRandomCopyBytes(kSecRandomDefault, 16, &localEntropy)
            var input = Data(seed)
            withUnsafeBytes(of: round) { input.append(contentsOf: $0) }
            input.append(contentsOf: localEntropy)
            let digest = SHA512.hash(data: input)
            result.append(contentsOf: digest)
            round += 1
        }
        return Array(result.prefix(count))
    }
}
