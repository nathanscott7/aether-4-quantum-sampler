import SwiftUI

public struct SampleBrowserView: View {
    @ObservedObject public var store: SamplerStore
    @State private var showFreesoundKey = false

    private let lengthPresets: [(String, Int, Int)] = [
        ("1–10s", 1, 10),
        ("1–30s", 1, 30),
        ("1–120s", 1, 120),
        ("Any", 0, 0)
    ]

    public var body: some View {
        VStack(spacing: 0) {
            // Header
            HStack {
                Label("SAMPLE ARCHIVES", systemImage: "cylinder.split.1x2")
                    .font(.system(size: 11, weight: .bold))
                    .foregroundColor(Color(hex: 0x9BA3AE))
                Spacer()
                Button("FS Key") { showFreesoundKey.toggle() }
                    .buttonStyle(.bordered)
                    .controlSize(.mini)
                Button("Local") { store.importLocalAudioFile(into: store.activeChannelId) }
                    .buttonStyle(.bordered)
                    .controlSize(.mini)
            }
            .padding(10)
            .background(Color(hex: 0x1B1E22))

            if showFreesoundKey {
                HStack(spacing: 6) {
                    SecureField("Freesound API Key...", text: $store.freesoundKey)
                        .textFieldStyle(.roundedBorder)
                        .controlSize(.small)
                    Button("Apply") {
                        store.browserPage = 1
                        Task { await store.refreshSamples() }
                    }
                    .controlSize(.small)
                }
                .padding(8)
                .background(Color(hex: 0x090B0D))
            }

            // Search, Sort, Length Filter, Type & Source Filters
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 6) {
                    TextField("Search archives (cello, rain, tape)...", text: $store.searchQuery)
                        .textFieldStyle(.roundedBorder)
                        .controlSize(.small)
                        .onSubmit {
                            store.browserPage = 1
                            Task { await store.refreshSamples() }
                        }
                    Button {
                        store.browserPage = 1
                        Task { await store.refreshSamples() }
                    } label: {
                        Image(systemName: "magnifyingglass")
                    }
                    .controlSize(.small)
                }

                // Sort By
                HStack {
                    Text("SORT BY")
                        .font(.system(size: 9, weight: .bold))
                        .foregroundColor(Color(hex: 0x646C77))
                    Spacer()
                    Picker("", selection: $store.sortBy) {
                        ForEach(SampleSortKey.allCases) { key in
                            Text(key.displayName).tag(key)
                        }
                    }
                    .labelsHidden()
                    .controlSize(.small)
                    .frame(width: 150)
                    .onChange(of: store.sortBy) { _, _ in
                        Task { await store.refreshSamples() }
                    }
                }

                // Length Filter (default 1–30s)
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text("LENGTH (SEC)")
                            .font(.system(size: 9, weight: .bold))
                            .foregroundColor(Color(hex: 0x646C77))
                        Spacer()
                        Text(store.maxDuration == 0 ? "\(store.minDuration)s+" : "\(store.minDuration)–\(store.maxDuration)s")
                            .font(.system(size: 9, design: .monospaced))
                            .foregroundColor(Color(hex: 0xF59E0B))
                    }
                    HStack(spacing: 4) {
                        ForEach(lengthPresets, id: \.0) { preset in
                            let isActive = store.minDuration == preset.1 && store.maxDuration == preset.2
                            Button(preset.0) {
                                store.minDuration = preset.1
                                store.maxDuration = preset.2
                                store.browserPage = 1
                                Task { await store.refreshSamples() }
                            }
                            .font(.system(size: 9, weight: .semibold))
                            .padding(.horizontal, 6)
                            .padding(.vertical, 3)
                            .background(isActive ? Color(hex: 0xF59E0B).opacity(0.2) : Color(hex: 0x090B0D))
                            .foregroundColor(isActive ? Color(hex: 0xF59E0B) : Color(hex: 0x9BA3AE))
                            .cornerRadius(4)
                            .buttonStyle(.plain)
                        }
                    }
                }

                // Type Pills
                VStack(alignment: .leading, spacing: 4) {
                    Text("TYPE")
                        .font(.system(size: 9, weight: .bold))
                        .foregroundColor(Color(hex: 0x646C77))
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 4), spacing: 4) {
                        ForEach(SampleCategory.allCases) { cat in
                            let active = store.selectedCategory == cat
                            Button(cat.displayName) {
                                store.selectedCategory = cat
                                store.browserPage = 1
                                Task { await store.refreshSamples() }
                            }
                            .font(.system(size: 9, weight: .semibold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 3)
                            .background(active ? Color(hex: 0xF59E0B).opacity(0.2) : Color(hex: 0x090B0D))
                            .foregroundColor(active ? Color(hex: 0xF59E0B) : Color(hex: 0x9BA3AE))
                            .cornerRadius(4)
                            .buttonStyle(.plain)
                        }
                    }
                }

                // Source Picker
                HStack {
                    Text("SOURCE")
                        .font(.system(size: 9, weight: .bold))
                        .foregroundColor(Color(hex: 0x646C77))
                    Spacer()
                    Picker("", selection: $store.selectedSource) {
                        ForEach(SampleSource.allCases.filter { $0 != .local }) { src in
                            Text(src.displayName).tag(src)
                        }
                    }
                    .labelsHidden()
                    .controlSize(.small)
                    .frame(width: 150)
                    .onChange(of: store.selectedSource) { _, _ in
                        store.browserPage = 1
                        Task { await store.refreshSamples() }
                    }
                }
            }
            .padding(10)
            .background(Color(hex: 0x15171A))

            Divider().background(Color.white.opacity(0.08))

            // Sample List
            if store.isSearchingSamples {
                Spacer()
                ProgressView("Querying sample archives...")
                    .controlSize(.small)
                    .foregroundColor(Color(hex: 0x9BA3AE))
                Spacer()
            } else {
                ScrollView {
                    LazyVStack(spacing: 6) {
                        ForEach(store.browserSamples) { item in
                            sampleRow(item)
                        }
                    }
                    .padding(8)
                }
            }

            // Pagination Footer
            HStack {
                Button("Prev") {
                    store.browserPage = max(1, store.browserPage - 1)
                    Task { await store.refreshSamples() }
                }
                .disabled(store.browserPage <= 1 || store.isSearchingSamples)
                .controlSize(.mini)

                Spacer()
                Text("PAGE \(store.browserPage) · \(store.browserSamples.count) ITEMS")
                    .font(.system(size: 9, design: .monospaced))
                    .foregroundColor(Color(hex: 0x646C77))
                Spacer()

                Button("Next") {
                    store.browserPage += 1
                    Task { await store.refreshSamples() }
                }
                .disabled(store.isSearchingSamples)
                .controlSize(.mini)
            }
            .padding(8)
            .background(Color(hex: 0x1B1E22))
        }
        .background(Color(hex: 0x15171A))
    }

    private func sampleRow(_ item: SampleItem) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack(alignment: .top) {
                Text(item.title)
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundColor(.white)
                    .lineLimit(2)
                Spacer()
                Text("\(item.duration)s")
                    .font(.system(size: 10, design: .monospaced))
                    .foregroundColor(Color(hex: 0x646C77))
            }

            HStack(spacing: 5) {
                Text(item.category.rawValue.uppercased())
                    .font(.system(size: 8, weight: .bold))
                    .padding(.horizontal, 4)
                    .padding(.vertical, 1)
                    .background(Color(hex: 0x090B0D))
                    .foregroundColor(Color(hex: 0xF59E0B))
                    .cornerRadius(3)

                Text(item.source.rawValue.uppercased())
                    .font(.system(size: 8, weight: .bold))
                    .padding(.horizontal, 4)
                    .padding(.vertical, 1)
                    .background(Color(hex: 0x090B0D))
                    .foregroundColor(Color(hex: 0x14B8A6))
                    .cornerRadius(3)

                if item.isCached {
                    Text("CACHED")
                        .font(.system(size: 8, weight: .bold))
                        .foregroundColor(Color(hex: 0x22C55E))
                }
                Spacer()
            }

            HStack {
                Button {
                    store.previewSample(item)
                } label: {
                    Label("Audition", systemImage: "play.fill")
                        .font(.system(size: 10, weight: .semibold))
                }
                .buttonStyle(.bordered)
                .controlSize(.mini)

                Spacer()

                HStack(spacing: 3) {
                    ForEach(0..<4, id: \.self) { chIdx in
                        Button("\(chIdx + 1)") {
                            Task { await store.loadSample(item, into: chIdx) }
                        }
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .frame(width: 22, height: 20)
                        .background(store.channels[chIdx].accentColor.opacity(0.22))
                        .foregroundColor(store.channels[chIdx].accentColor)
                        .cornerRadius(3)
                        .buttonStyle(.plain)
                    }
                }
            }
        }
        .padding(8)
        .background(Color(hex: 0x1B1E22))
        .cornerRadius(6)
        .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color.white.opacity(0.06), lineWidth: 1))
    }
}
