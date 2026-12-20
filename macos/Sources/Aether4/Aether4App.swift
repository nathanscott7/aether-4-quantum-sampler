import SwiftUI
import AppKit

@main
struct Aether4App: App {
    init() {
        NSApplication.shared.setActivationPolicy(.regular)
    }

    var body: some Scene {
        WindowGroup("AETHER-4 // Quantum Granular Sampler") {
            ContentView()
                .frame(minWidth: 1120, minHeight: 740)
        }
        .defaultSize(width: 1280, height: 820)
    }
}
