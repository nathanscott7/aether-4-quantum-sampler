// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "Aether4",
    platforms: [
        .macOS(.v14)
    ],
    products: [
        .executable(name: "Aether4", targets: ["Aether4"])
    ],
    targets: [
        .executableTarget(
            name: "Aether4",
            path: "Sources/Aether4",
            linkerSettings: [
                .linkedFramework("AVFoundation"),
                .linkedFramework("AudioToolbox"),
                .linkedFramework("CoreAudio"),
                .linkedFramework("CoreMIDI"),
                .linkedFramework("AppKit"),
                .linkedFramework("SwiftUI")
            ]
        )
    ]
)
