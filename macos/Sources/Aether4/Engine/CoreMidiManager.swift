import Foundation
import CoreMIDI

public final class CoreMidiManager {
    private var client = MIDIClientRef()
    private var inputPort = MIDIPortRef()

    public var mappings: [MidiMapping] = CoreMidiManager.defaultAlesisVI49Mappings()
    public var learnTarget: String?

    public var onDevicesChanged: (([String], Bool) -> Void)?
    public var onAction: ((String, Double) -> Void)?
    public var onKeyboardNote: ((Int, Double) -> Void)?
    public var onLog: ((MidiLogEntry) -> Void)?
    public var onLearnComplete: ((String, MidiMapping) -> Void)?
    public var onClockStart: (() -> Void)?
    public var onClockStop: (() -> Void)?

    public static func defaultAlesisVI49Mappings() -> [MidiMapping] {
        [
            // 12 Knobs (CC 20..31)
            MidiMapping(id: "knob-1", label: "Grain Position", hardwareControl: "VI49 K1", isCC: true, number: 20, target: "granular.position"),
            MidiMapping(id: "knob-2", label: "Grain Size", hardwareControl: "VI49 K2", isCC: true, number: 21, target: "granular.grainSize"),
            MidiMapping(id: "knob-3", label: "Grain Density", hardwareControl: "VI49 K3", isCC: true, number: 22, target: "granular.density"),
            MidiMapping(id: "knob-4", label: "Position Spray", hardwareControl: "VI49 K4", isCC: true, number: 23, target: "granular.spray"),
            MidiMapping(id: "knob-5", label: "Microtonal Pitch", hardwareControl: "VI49 K5", isCC: true, number: 24, target: "granular.pitch"),
            MidiMapping(id: "knob-6", label: "Pitch Jitter", hardwareControl: "VI49 K6", isCC: true, number: 25, target: "granular.pitchJitter"),
            MidiMapping(id: "knob-7", label: "Reverse Prob", hardwareControl: "VI49 K7", isCC: true, number: 26, target: "granular.reverseProb"),
            MidiMapping(id: "knob-8", label: "Stereo Spread", hardwareControl: "VI49 K8", isCC: true, number: 27, target: "granular.stereoSpread"),
            MidiMapping(id: "knob-9", label: "Filter Cutoff", hardwareControl: "VI49 K9", isCC: true, number: 28, target: "filter.cutoff"),
            MidiMapping(id: "knob-10", label: "Filter Resonance", hardwareControl: "VI49 K10", isCC: true, number: 29, target: "filter.resonance"),
            MidiMapping(id: "knob-11", label: "Filter Drive", hardwareControl: "VI49 K11", isCC: true, number: 30, target: "filter.drive"),
            MidiMapping(id: "knob-12", label: "Channel Volume", hardwareControl: "VI49 K12", isCC: true, number: 31, target: "channel.volume"),

            // 16 Velocity Pads (Notes 36..51)
            MidiMapping(id: "pad-1", label: "Trigger Ch 1", hardwareControl: "VI49 P1", isCC: false, number: 36, target: "channel.0.trigger"),
            MidiMapping(id: "pad-2", label: "Trigger Ch 2", hardwareControl: "VI49 P2", isCC: false, number: 37, target: "channel.1.trigger"),
            MidiMapping(id: "pad-3", label: "Trigger Ch 3", hardwareControl: "VI49 P3", isCC: false, number: 38, target: "channel.2.trigger"),
            MidiMapping(id: "pad-4", label: "Trigger Ch 4", hardwareControl: "VI49 P4", isCC: false, number: 39, target: "channel.3.trigger"),
            MidiMapping(id: "pad-5", label: "Slice 0%", hardwareControl: "VI49 P5", isCC: false, number: 40, target: "active.slice.0"),
            MidiMapping(id: "pad-6", label: "Slice 25%", hardwareControl: "VI49 P6", isCC: false, number: 41, target: "active.slice.25"),
            MidiMapping(id: "pad-7", label: "Slice 50%", hardwareControl: "VI49 P7", isCC: false, number: 42, target: "active.slice.50"),
            MidiMapping(id: "pad-8", label: "Slice 75%", hardwareControl: "VI49 P8", isCC: false, number: 43, target: "active.slice.75"),
            MidiMapping(id: "pad-9", label: "Freeze Ch 1", hardwareControl: "VI49 P9", isCC: false, number: 44, target: "channel.0.freeze"),
            MidiMapping(id: "pad-10", label: "Freeze Ch 2", hardwareControl: "VI49 P10", isCC: false, number: 45, target: "channel.1.freeze"),
            MidiMapping(id: "pad-11", label: "Freeze Ch 3", hardwareControl: "VI49 P11", isCC: false, number: 46, target: "channel.2.freeze"),
            MidiMapping(id: "pad-12", label: "Freeze Ch 4", hardwareControl: "VI49 P12", isCC: false, number: 47, target: "channel.3.freeze"),
            MidiMapping(id: "pad-13", label: "Quantum Oracle", hardwareControl: "VI49 P13", isCC: false, number: 48, target: "quantum.roll"),
            MidiMapping(id: "pad-14", label: "Toggle Seq", hardwareControl: "VI49 P14", isCC: false, number: 49, target: "active.seq.toggle"),
            MidiMapping(id: "pad-15", label: "Toggle Hold", hardwareControl: "VI49 P15", isCC: false, number: 50, target: "active.gate.toggle"),
            MidiMapping(id: "pad-16", label: "Play / Stop", hardwareControl: "VI49 P16", isCC: false, number: 51, target: "transport.toggle"),

            // 36 Assignable Buttons (CC 48..83)
            MidiMapping(id: "btn-1", label: "Select Ch 1", hardwareControl: "VI49 B1", isCC: true, number: 48, target: "channel.0.select"),
            MidiMapping(id: "btn-2", label: "Select Ch 2", hardwareControl: "VI49 B2", isCC: true, number: 49, target: "channel.1.select"),
            MidiMapping(id: "btn-3", label: "Select Ch 3", hardwareControl: "VI49 B3", isCC: true, number: 50, target: "channel.2.select"),
            MidiMapping(id: "btn-4", label: "Select Ch 4", hardwareControl: "VI49 B4", isCC: true, number: 51, target: "channel.3.select"),
            MidiMapping(id: "btn-5", label: "Mute Ch 1", hardwareControl: "VI49 B5", isCC: true, number: 52, target: "channel.0.mute"),
            MidiMapping(id: "btn-6", label: "Mute Ch 2", hardwareControl: "VI49 B6", isCC: true, number: 53, target: "channel.1.mute"),
            MidiMapping(id: "btn-7", label: "Mute Ch 3", hardwareControl: "VI49 B7", isCC: true, number: 54, target: "channel.2.mute"),
            MidiMapping(id: "btn-8", label: "Mute Ch 4", hardwareControl: "VI49 B8", isCC: true, number: 55, target: "channel.3.mute"),
            MidiMapping(id: "btn-9", label: "Solo Ch 1", hardwareControl: "VI49 B9", isCC: true, number: 56, target: "channel.0.solo"),
            MidiMapping(id: "btn-10", label: "Solo Ch 2", hardwareControl: "VI49 B10", isCC: true, number: 57, target: "channel.1.solo"),
            MidiMapping(id: "btn-11", label: "Solo Ch 3", hardwareControl: "VI49 B11", isCC: true, number: 58, target: "channel.2.solo"),
            MidiMapping(id: "btn-12", label: "Solo Ch 4", hardwareControl: "VI49 B12", isCC: true, number: 59, target: "channel.3.solo"),
            MidiMapping(id: "btn-13", label: "Seq Ch 1", hardwareControl: "VI49 B13", isCC: true, number: 60, target: "channel.0.seq"),
            MidiMapping(id: "btn-14", label: "Seq Ch 2", hardwareControl: "VI49 B14", isCC: true, number: 61, target: "channel.1.seq"),
            MidiMapping(id: "btn-15", label: "Seq Ch 3", hardwareControl: "VI49 B15", isCC: true, number: 62, target: "channel.2.seq"),
            MidiMapping(id: "btn-16", label: "Seq Ch 4", hardwareControl: "VI49 B16", isCC: true, number: 63, target: "channel.3.seq"),
            MidiMapping(id: "btn-25", label: "Hold Ch 1", hardwareControl: "VI49 B25", isCC: true, number: 72, target: "channel.0.gate"),
            MidiMapping(id: "btn-26", label: "Hold Ch 2", hardwareControl: "VI49 B26", isCC: true, number: 73, target: "channel.1.gate"),
            MidiMapping(id: "btn-27", label: "Hold Ch 3", hardwareControl: "VI49 B27", isCC: true, number: 74, target: "channel.2.gate"),
            MidiMapping(id: "btn-28", label: "Hold Ch 4", hardwareControl: "VI49 B28", isCC: true, number: 75, target: "channel.3.gate"),

            // Transport
            MidiMapping(id: "tr-stop", label: "Transport Stop", hardwareControl: "VI49 Stop", isCC: true, number: 117, target: "transport.stop"),
            MidiMapping(id: "tr-play", label: "Transport Play", hardwareControl: "VI49 Play", isCC: true, number: 118, target: "transport.play"),
        ]
    }

    public func start() {
        MIDIClientCreateWithBlock("Aether4.MIDI" as CFString, &client) { [weak self] _ in
            self?.refreshSources()
        }

        MIDIInputPortCreateWithProtocol(
            client,
            "Aether4.Input" as CFString,
            ._1_0,
            &inputPort
        ) { [weak self] eventList, _ in
            self?.handleEventList(eventList)
        }

        refreshSources()
    }

    public func refreshSources() {
        let count = MIDIGetNumberOfSources()
        var names: [String] = []
        var hasAlesis = false

        for i in 0..<count {
            let src = MIDIGetSource(i)
            MIDIPortConnectSource(inputPort, src, nil)
            var cfName: Unmanaged<CFString>?
            if MIDIObjectGetStringProperty(src, kMIDIPropertyDisplayName, &cfName) == noErr,
               let name = cfName?.takeRetainedValue() as String? {
                names.append(name)
                if name.localizedCaseInsensitiveContains("alesis") || name.localizedCaseInsensitiveContains("vi49") {
                    hasAlesis = true
                }
            }
        }

        DispatchQueue.main.async { [weak self] in
            self?.onDevicesChanged?(names, hasAlesis)
        }
    }

    private func handleEventList(_ eventListPtr: UnsafePointer<MIDIEventList>) {
        let list = eventListPtr.pointee
        var packet = list.packet
        for _ in 0..<list.numPackets {
            let wordCount = Int(packet.wordCount)
            if wordCount > 0 {
                let word = packet.words.0
                let msgType = (word >> 28) & 0x0F
                if msgType == 0x02 { // MIDI 1.0 Channel Voice Message
                    let status = UInt8((word >> 16) & 0xFF)
                    let data1 = UInt8((word >> 8) & 0xFF)
                    let data2 = UInt8(word & 0xFF)
                    dispatchMidi1Message(status: status, data1: data1, data2: data2)
                } else if msgType == 0x01 { // System Real-Time (DAW MIDI Clock Start/Stop)
                    let status = UInt8((word >> 16) & 0xFF)
                    if status == 0xFA {
                        DispatchQueue.main.async { [weak self] in self?.onClockStart?() }
                    } else if status == 0xFC {
                        DispatchQueue.main.async { [weak self] in self?.onClockStop?() }
                    }
                }
            }
            packet = MIDIEventPacketNext(&packet).pointee
        }
    }

    private func dispatchMidi1Message(status: UInt8, data1: UInt8, data2: UInt8) {
        let cmd = status & 0xF0
        let ch = Int(status & 0x0F) + 1

        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }

            // MIDI Learn
            if let target = self.learnTarget, (cmd == 0xB0 || (cmd == 0x90 && data2 > 0)) {
                let isCC = cmd == 0xB0
                self.learnTarget = nil
                if let idx = self.mappings.firstIndex(where: { $0.target == target }) {
                    self.mappings[idx].number = data1
                    self.onLearnComplete?(target, self.mappings[idx])
                } else {
                    let m = MidiMapping(
                        id: "learn-\(UUID().uuidString.prefix(6))",
                        label: target,
                        hardwareControl: isCC ? "CC \(data1)" : "Note \(data1)",
                        isCC: isCC,
                        number: data1,
                        target: target
                    )
                    self.mappings.append(m)
                    self.onLearnComplete?(target, m)
                }
                return
            }

            if cmd == 0xB0 { // CC
                if data1 == 1 {
                    self.onAction?("granular.spray", Double(data2) / 127.0)
                    self.onLog?(MidiLogEntry(timestamp: Date(), summary: "[CC] CH\(ch) ModWheel -> Spray (\(data2))"))
                    return
                }
                if let m = self.mappings.first(where: { $0.isCC && $0.number == data1 }) {
                    let isButton = data1 >= 48
                    if !isButton || data2 >= 64 {
                        self.onAction?(m.target, Double(data2) / 127.0)
                    }
                    self.onLog?(MidiLogEntry(timestamp: Date(), summary: "[CC] CH\(ch) CC\(data1)=\(data2) -> \(m.label)"))
                } else {
                    self.onLog?(MidiLogEntry(timestamp: Date(), summary: "[CC] CH\(ch) CC\(data1)=\(data2)"))
                }
            } else if cmd == 0x90 && data2 > 0 { // Note On
                // On Alesis VI49, pads send on MIDI channel 10 (notes 36-51), while the 49-key keyboard sends on channel 1.
                if ch == 10,
                   let pad = self.mappings.first(where: { !$0.isCC && $0.number == data1 }) {
                    self.onAction?(pad.target, Double(data2) / 127.0)
                    self.onLog?(MidiLogEntry(timestamp: Date(), summary: "[PAD] CH\(ch) N\(data1) v\(data2) -> \(pad.label)"))
                } else {
                    self.onKeyboardNote?(Int(data1), Double(data2) / 127.0)
                    self.onLog?(MidiLogEntry(timestamp: Date(), summary: "[KEY] CH\(ch) Note \(data1) v\(data2)"))
                }
            }
        }
    }
}
