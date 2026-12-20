import Foundation
import SwiftUI

public enum SampleCategory: String, CaseIterable, Codable, Identifiable {
    case all, drums, field, instruments, vocals, textures, fx, ambient
    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .all: return "All Types"
        case .drums: return "Drums"
        case .field: return "Field"
        case .instruments: return "Inst"
        case .vocals: return "Vocals"
        case .textures: return "Textures"
        case .fx: return "FX"
        case .ambient: return "Ambient"
        }
    }

    public static var selectable: [SampleCategory] {
        [.drums, .field, .instruments, .vocals, .textures, .fx, .ambient]
    }
}

public enum SampleSource: String, CaseIterable, Codable, Identifiable {
    case all
    case internetArchive = "internet-archive"
    case wikimedia
    case openverse
    case loc
    case freesound
    case local
    case builtin

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .all: return "All Sources"
        case .internetArchive: return "Internet Archive"
        case .wikimedia: return "Wikimedia"
        case .openverse: return "Openverse"
        case .loc: return "Library of Congress"
        case .freesound: return "Freesound"
        case .local: return "Local Disk"
        case .builtin: return "Built-in"
        }
    }
}

public enum SampleSortKey: String, CaseIterable, Identifiable {
    case type, source, title, duration
    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .type: return "Type (Category)"
        case .source: return "Source Database"
        case .title: return "Title (A–Z)"
        case .duration: return "Duration"
        }
    }
}

public struct SampleItem: Identifiable, Codable, Hashable {
    public let id: String
    public let title: String
    public let creator: String
    public let category: SampleCategory
    public let source: SampleSource
    public var duration: Int
    public let audioUrl: String
    public let license: String
    public let tags: [String]
    public var isCached: Bool = false
}

public enum WindowShape: Int, CaseIterable, Identifiable {
    case hann = 0
    case gaussian = 1
    case tukey = 2
    case triangle = 3

    public var id: Int { rawValue }

    public var displayName: String {
        switch self {
        case .hann: return "Hann"
        case .gaussian: return "Gauss"
        case .tukey: return "Tukey"
        case .triangle: return "Tri"
        }
    }
}

public enum FilterMode: Int, CaseIterable, Identifiable {
    case lowpass = 0
    case highpass = 1
    case bandpass = 2
    case notch = 3

    public var id: Int { rawValue }

    public var displayName: String {
        switch self {
        case .lowpass: return "Lowpass"
        case .highpass: return "Highpass"
        case .bandpass: return "Bandpass"
        case .notch: return "Notch"
        }
    }
}

public struct GranularParams: Equatable {
    public var position: Double = 0.25       // 0..1
    public var spray: Double = 0.08          // 0..1
    public var grainSizeMs: Double = 140     // 10..500 ms
    public var density: Double = 14          // 1..60 grains/s
    public var pitchDegrees: Double = 0      // -24..24 scale degrees
    public var pitchJitter: Double = 0.02    // 0..1
    public var reverseProb: Double = 0.0     // 0..1
    public var windowShape: WindowShape = .hann
    public var stereoSpread: Double = 0.35   // 0..1
    public var freeze: Bool = false
    public var scanSpeed: Double = 0.0       // -2..2
    public var active: Bool = false
}

public struct FilterParams: Equatable {
    public var mode: FilterMode = .lowpass
    public var cutoff: Double = 12000        // 40..18000 Hz
    public var resonance: Double = 1.4       // 0.5..16 Q
    public var drive: Double = 0.08          // 0..1
    public var lfoRate: Double = 0.5         // 0.05..12 Hz
    public var lfoDepth: Double = 0.05       // 0..1
}

public struct SequencerStep: Identifiable, Equatable {
    public let id: Int
    public var active: Bool
    public var degree: Int
    public var velocity: Double
    public var probability: Double
    public var ratchet: Int // 1..4
}

public enum SeqDivision: String, CaseIterable, Identifiable {
    case sixteenth = "1/16"
    case eighth = "1/8"
    case quarter = "1/4"
    public var id: String { rawValue }
}

public struct ChannelSequencer: Equatable {
    public var enabled: Bool
    public var steps: [SequencerStep]
    public var length: Int = 16
    public var division: SeqDivision = .sixteenth
}

public struct ChannelState: Identifiable {
    public let id: Int
    public let name: String
    public let accentHex: UInt
    public var sample: SampleItem?
    public var waveformPeaks: [Float] = []
    public var volume: Double = 0.82
    public var pan: Double = 0.0
    public var mute: Bool = false
    public var solo: Bool = false
    public var reverbSend: Double = 0.28
    public var delaySend: Double = 0.14
    public var granular: GranularParams = GranularParams()
    public var filter: FilterParams = FilterParams()
    public var sequencer: ChannelSequencer

    public var accentColor: Color {
        Color(hex: accentHex)
    }
}

public struct MicrotonalScale: Identifiable, Equatable {
    public let id: String
    public let name: String
    public let description: String
    public let cents: [Double]
    public let isCustom: Bool
}

public enum QuantumAnomalyType: String, CaseIterable, Identifiable {
    case attractor, void, anomaly, chaos
    public var id: String { rawValue }
    public var displayName: String { rawValue.uppercased() }
    public var summary: String {
        switch self {
        case .attractor: return "High-density cluster where quantum random points converge tightly."
        case .void: return "Low-density sparse pocket avoided by the quantum distribution."
        case .anomaly: return "Auto-selects whichever of Attractor or Void exhibits the highest Z-score."
        case .chaos: return "Raw single-point quantum collapse with zero spatial averaging."
        }
    }
}

public struct QuantumPoint: Identifiable {
    public let id = UUID()
    public let x: Double
    public let y: Double
}

public struct QuantumOracleResult {
    public let intention: String
    public let anomalyType: QuantumAnomalyType
    public let resolvedType: QuantumAnomalyType
    public let entropySource: String
    public let entropyHex: String
    public let zScore: Double
    public let power: Double
    public let radius: Double
    public let center: QuantumPoint
    public let points: [QuantumPoint]
    public let selectedCategory: SampleCategory
    public let selectedSource: SampleSource
    public let archiveCollection: String?
    public let pageOffset: Int
    public let itemIndex: Int
}

public struct GrainVisual: Identifiable {
    public let id: Int
    public let pos: Float
    public let age: Float
    public let pan: Float
}

public struct MidiMapping: Identifiable, Equatable {
    public let id: String
    public let label: String
    public let hardwareControl: String
    public let isCC: Bool
    public var number: UInt8
    public let target: String
}

public struct MidiLogEntry: Identifiable {
    public let id = UUID()
    public let timestamp: Date
    public let summary: String
}

public struct AudioOutputDevice: Identifiable, Hashable {
    public let id: UInt32
    public let name: String
    public let channels: Int
}

public extension Color {
    init(hex: UInt, alpha: Double = 1.0) {
        let r = Double((hex >> 16) & 0xFF) / 255.0
        let g = Double((hex >> 8) & 0xFF) / 255.0
        let b = Double(hex & 0xFF) / 255.0
        self.init(.sRGB, red: r, green: g, blue: b, opacity: alpha)
    }
}
