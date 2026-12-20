import Foundation
import CryptoKit

public final class SampleArchiveService {
    private let session: URLSession
    public let cacheDirectory: URL

    private let categoryKeywords: [SampleCategory: [String]] = [
        .drums: ["drum", "percussion", "snare", "kick", "cymbal", "rhythm", "beat", "tabla", "gong", "timpani"],
        .field: ["field recording", "nature", "rain", "forest", "bird", "ocean", "city", "train", "wind", "water", "thunder"],
        .instruments: ["piano", "guitar", "violin", "cello", "flute", "harp", "brass", "saxophone", "marimba", "organ"],
        .vocals: ["vocal", "voice", "choir", "singing", "speech", "chant", "spoken", "whisper", "opera"],
        .textures: ["drone", "texture", "synth", "pad", "modular", "noise", "metallic", "granular", "oscillator"],
        .fx: ["sound effect", "foley", "sci-fi", "radio", "sonar", "bell", "chime", "glitch", "whoosh", "alarm"],
        .ambient: ["ambient", "atmosphere", "soundscape", "space", "ethereal", "meditation", "underwater", "cosmic"]
    ]

    private let defaultQueries: [SampleCategory: String] = [
        .all: "sound sample recording",
        .drums: "drum percussion rhythm",
        .field: "field recording nature rain birds",
        .instruments: "piano violin flute harp guitar",
        .vocals: "choir vocal chant voice",
        .textures: "synth drone texture modular",
        .fx: "sound effect foley bell chime",
        .ambient: "ambient soundscape atmosphere space"
    ]

    public init() {
        let cfg = URLSessionConfiguration.default
        cfg.timeoutIntervalForRequest = 12
        cfg.timeoutIntervalForResource = 45
        cfg.httpAdditionalHeaders = ["User-Agent": "Aether4-macOS/1.0 (Native CoreAudio Sampler)"]
        self.session = URLSession(configuration: cfg)

        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let dir = appSupport.appendingPathComponent("Aether4/Cache", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        self.cacheDirectory = dir
    }

    public static let builtinSamples: [SampleItem] = [
        SampleItem(id: "builtin-analog-pad", title: "Warm Analog Tape Chord Pad (32-bit)", creator: "Aether Engine", category: .textures, source: .builtin, duration: 6, audioUrl: "builtin://analog-pad", license: "Built-in CC0", tags: ["textures", "pad"]),
        SampleItem(id: "builtin-perc-loop", title: "Metallic Polyrhythmic Percussion Kit", creator: "Aether Engine", category: .drums, source: .builtin, duration: 4, audioUrl: "builtin://perc-loop", license: "Built-in CC0", tags: ["drums", "percussion"]),
        SampleItem(id: "builtin-glass-bell", title: "FM Crystalline Harmonic Bell & Chime", creator: "Aether Engine", category: .instruments, source: .builtin, duration: 5, audioUrl: "builtin://glass-bell", license: "Built-in CC0", tags: ["instruments", "bell"]),
        SampleItem(id: "builtin-sub-drone", title: "Deep Sub-Harmonic Cosmic Drone", creator: "Aether Engine", category: .ambient, source: .builtin, duration: 8, audioUrl: "builtin://sub-drone", license: "Built-in CC0", tags: ["ambient", "drone"]),
    ]

    public func cacheFileURL(for sample: SampleItem) -> URL {
        let digest = SHA256.hash(data: Data(sample.audioUrl.utf8)).map { String(format: "%02x", $0) }.joined().prefix(16)
        let ext = URL(string: sample.audioUrl)?.pathExtension.lowercased()
        let safeExt = (ext?.isEmpty == false && (ext?.count ?? 0) <= 5) ? ext! : "mp3"
        return cacheDirectory.appendingPathComponent("\(digest).\(safeExt)")
    }

    public func isCached(_ sample: SampleItem) -> Bool {
        if sample.audioUrl.hasPrefix("builtin://") || sample.audioUrl.hasPrefix("file://") { return true }
        return FileManager.default.fileExists(atPath: cacheFileURL(for: sample).path)
    }

    /// Directly downloads (no CORS, no 4.5 MB cap) and caches any remote sample to disk.
    public func downloadAndCache(sample: SampleItem) async throws -> URL {
        if sample.audioUrl.hasPrefix("file://"), let localURL = URL(string: sample.audioUrl) {
            return localURL
        }
        let target = cacheFileURL(for: sample)
        if FileManager.default.fileExists(atPath: target.path) {
            return target
        }
        guard let remoteURL = URL(string: sample.audioUrl) else {
            throw NSError(domain: "Aether4.Archive", code: 1, userInfo: [NSLocalizedDescriptionKey: "Invalid audio URL"])
        }
        let (data, response) = try await session.data(from: remoteURL)
        if let http = response as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
            throw NSError(domain: "Aether4.Archive", code: http.statusCode, userInfo: [NSLocalizedDescriptionKey: "HTTP \(http.statusCode) downloading sample"])
        }
        try data.write(to: target, options: .atomic)
        return target
    }

    public func search(
        query: String,
        category: SampleCategory,
        source: SampleSource,
        sortBy: SampleSortKey,
        page: Int,
        minDuration: Int,
        maxDuration: Int,
        collection: String? = nil,
        freesoundKey: String = ""
    ) async -> [SampleItem] {
        let effectiveQuery = query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            ? (defaultQueries[category] ?? "sound")
            : query.trimmingCharacters(in: .whitespacesAndNewlines)

        var collected: [SampleItem] = []

        await withTaskGroup(of: [SampleItem].self) { group in
            if source == .all || source == .openverse {
                group.addTask { await self.fetchOpenverse(query: effectiveQuery, category: category, page: page, maxDuration: maxDuration) }
            }
            if source == .all || source == .wikimedia {
                group.addTask { await self.fetchWikimedia(query: effectiveQuery, category: category, page: page) }
            }
            if source == .all || source == .internetArchive {
                group.addTask { await self.fetchInternetArchive(query: effectiveQuery, category: category, page: page, minDuration: minDuration, maxDuration: maxDuration, collection: collection) }
            }
            if source == .all || source == .loc {
                group.addTask { await self.fetchLibraryOfCongress(query: effectiveQuery, category: category, page: page) }
            }
            if (source == .all || source == .freesound) && !freesoundKey.isEmpty {
                group.addTask { await self.fetchFreesound(query: effectiveQuery, category: category, page: page, apiKey: freesoundKey, minDuration: minDuration, maxDuration: maxDuration) }
            }

            for await batch in group {
                collected.append(contentsOf: batch)
            }
        }

        if page == 1 || collected.count < 4 {
            let matchingBuiltins = Self.builtinSamples.filter { item in
                if source != .all && item.source != source { return false }
                if category != .all && item.category != category { return false }
                return true
            }
            collected.append(contentsOf: matchingBuiltins)
        }

        // Filter by category & length window (default 1..30s; maxDuration == 0 means Any)
        var filtered = collected.filter { item in
            if category != .all && item.category != category { return false }
            if item.duration < minDuration { return false }
            if maxDuration > 0 && item.duration > maxDuration { return false }
            return true
        }

        // Mark cached items
        for i in 0..<filtered.count {
            filtered[i].isCached = isCached(filtered[i])
        }

        return sortSamples(filtered, by: sortBy)
    }

    private func sortSamples(_ items: [SampleItem], by key: SampleSortKey) -> [SampleItem] {
        items.sorted { a, b in
            switch key {
            case .type:
                if a.category.rawValue != b.category.rawValue { return a.category.rawValue < b.category.rawValue }
                if a.source.rawValue != b.source.rawValue { return a.source.rawValue < b.source.rawValue }
                return a.title.localizedCaseInsensitiveCompare(b.title) == .orderedAscending
            case .source:
                if a.source.rawValue != b.source.rawValue { return a.source.rawValue < b.source.rawValue }
                return a.title.localizedCaseInsensitiveCompare(b.title) == .orderedAscending
            case .duration:
                return a.duration < b.duration
            case .title:
                return a.title.localizedCaseInsensitiveCompare(b.title) == .orderedAscending
            }
        }
    }

    private func inferCategory(from text: String, fallback: SampleCategory) -> SampleCategory {
        let lower = text.lowercased()
        for (cat, words) in categoryKeywords {
            if words.contains(where: { lower.contains($0) }) { return cat }
        }
        return fallback
    }

    // MARK: - Openverse Audio

    private func fetchOpenverse(query: String, category: SampleCategory, page: Int, maxDuration: Int) async -> [SampleItem] {
        let safePage = max(1, min(50, page))
        let lenParam = (maxDuration > 0 && maxDuration <= 30) ? "&length=shortest" : (maxDuration > 0 && maxDuration <= 120 ? "&length=short" : "")
        guard let qEnc = query.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let url = URL(string: "https://api.openverse.org/v1/audio/?q=\(qEnc)&page=\(safePage)&page_size=16\(lenParam)") else { return [] }

        guard let (data, res) = try? await session.data(from: url),
              (res as? HTTPURLResponse)?.statusCode == 200,
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let results = json["results"] as? [[String: Any]] else { return [] }

        return results.compactMap { r in
            guard let audioUrl = r["url"] as? String, !audioUrl.isEmpty else { return nil }
            let id = r["id"] as? String ?? UUID().uuidString
            let title = String((r["title"] as? String ?? "Openverse Audio").prefix(72))
            let creator = String((r["creator"] as? String ?? r["source"] as? String ?? "Openverse").prefix(40))
            let durMs = r["duration"] as? Double ?? 12000
            let dur = max(1, Int((durMs / 1000.0).rounded()))
            let inferred = category != .all ? category : inferCategory(from: title, fallback: .ambient)
            return SampleItem(
                id: "ov-\(id)",
                title: title,
                creator: creator,
                category: inferred,
                source: .openverse,
                duration: dur,
                audioUrl: audioUrl,
                license: "CC \((r["license"] as? String ?? "BY").uppercased())",
                tags: [inferred.rawValue, "openverse"]
            )
        }
    }

    // MARK: - Wikimedia Commons Audio

    private func fetchWikimedia(query: String, category: SampleCategory, page: Int) async -> [SampleItem] {
        let offset = max(0, min(9500, (page - 1) * 14))
        let searchTerm = "\(query) filetype:audio"
        guard let qEnc = searchTerm.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let url = URL(string: "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=\(qEnc)&gsrnamespace=6&gsrlimit=14&gsroffset=\(offset)&prop=imageinfo&iiprop=url|mime|size&format=json") else { return [] }

        guard let (data, res) = try? await session.data(from: url),
              (res as? HTTPURLResponse)?.statusCode == 200,
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let queryObj = json["query"] as? [String: Any],
              let pages = queryObj["pages"] as? [String: [String: Any]] else { return [] }

        var items: [SampleItem] = []
        for (_, p) in pages {
            guard let infos = p["imageinfo"] as? [[String: Any]],
                  let info = infos.first,
                  let audioUrl = info["url"] as? String else { continue }
            // Native AVAudioFile supports mp3, wav, m4a, flac, aiff (skip ogg on pure AVFoundation if not supported)
            let lowerUrl = audioUrl.lowercased()
            guard lowerUrl.hasSuffix(".mp3") || lowerUrl.hasSuffix(".wav") || lowerUrl.hasSuffix(".flac") || lowerUrl.hasSuffix(".m4a") else { continue }

            let rawTitle = (p["title"] as? String ?? "Wikimedia Audio")
                .replacingOccurrences(of: "File:", with: "")
                .replacingOccurrences(of: "_", with: " ")
            let size = info["size"] as? Int ?? 160000
            let estDur = max(1, min(600, size / 16000))
            let inferred = category != .all ? category : inferCategory(from: rawTitle, fallback: .field)
            let pid = p["pageid"] as? Int ?? Int.random(in: 1...999999)

            items.append(SampleItem(
                id: "wm-\(pid)",
                title: String(rawTitle.prefix(72)),
                creator: "Wikimedia Commons",
                category: inferred,
                source: .wikimedia,
                duration: estDur,
                audioUrl: audioUrl,
                license: "CC / Public Domain",
                tags: [inferred.rawValue, "wikimedia"]
            ))
        }
        return items
    }

    // MARK: - Internet Archive (+ Specialty Collections)

    private func fetchInternetArchive(
        query: String,
        category: SampleCategory,
        page: Int,
        minDuration: Int,
        maxDuration: Int,
        collection: String?
    ) async -> [SampleItem] {
        let safePage = max(1, min(500, page))
        let colClause = (collection != nil && !(collection!.isEmpty)) ? " AND collection:\(collection!)" : ""
        let fullQ = "(\(query))\(colClause) AND mediatype:audio AND format:(VBR MP3 OR WAVE)"
        guard let qEnc = fullQ.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let url = URL(string: "https://archive.org/advancedsearch.php?q=\(qEnc)&fl[]=identifier,title,creator&rows=8&page=\(safePage)&output=json") else { return [] }

        guard let (data, res) = try? await session.data(from: url),
              (res as? HTTPURLResponse)?.statusCode == 200,
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let resp = json["response"] as? [String: Any],
              let docs = resp["docs"] as? [[String: Any]] else { return [] }

        var results: [SampleItem] = []
        for doc in docs.prefix(6) {
            guard let identifier = doc["identifier"] as? String,
                  let metaURL = URL(string: "https://archive.org/metadata/\(identifier)/files"),
                  let (mData, _) = try? await session.data(from: metaURL),
                  let mJson = try? JSONSerialization.jsonObject(with: mData) as? [String: Any],
                  let files = mJson["result"] as? [[String: Any]] else { continue }

            let audioFiles = files.filter { f in
                guard let name = f["name"] as? String else { return false }
                let low = name.lowercased()
                return (low.hasSuffix(".mp3") || low.hasSuffix(".wav")) && !low.contains("_64kb")
            }
            guard !audioFiles.isEmpty else { continue }

            let match = audioFiles.first { f in
                guard let lenStr = f["length"] as? String, let sec = Double(lenStr) else { return false }
                let d = Int(sec.rounded())
                return d >= minDuration && (maxDuration == 0 || d <= maxDuration)
            } ?? audioFiles[0]

            guard let fileName = match["name"] as? String,
                  let fileEnc = fileName.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) else { continue }
            let dur = Int((Double(match["length"] as? String ?? "") ?? 18.0).rounded())
            if dur < minDuration || (maxDuration > 0 && dur > maxDuration) { continue }

            let title = String((doc["title"] as? String ?? identifier).prefix(72))
            let creator: String
            if let arr = doc["creator"] as? [String], let first = arr.first {
                creator = String(first.prefix(40))
            } else {
                creator = String((doc["creator"] as? String ?? "Internet Archive").prefix(40))
            }
            let inferred = category != .all ? category : inferCategory(from: title, fallback: .textures)

            results.append(SampleItem(
                id: "ia-\(identifier)-\(fileName.prefix(10))",
                title: title,
                creator: creator,
                category: inferred,
                source: .internetArchive,
                duration: max(1, dur),
                audioUrl: "https://archive.org/download/\(identifier)/\(fileEnc)",
                license: collection.map { "Archive · \($0)" } ?? "Internet Archive / CC",
                tags: [inferred.rawValue, collection ?? "archive.org"]
            ))
        }
        return results
    }

    // MARK: - Library of Congress Audio

    private func fetchLibraryOfCongress(query: String, category: SampleCategory, page: Int) async -> [SampleItem] {
        let safePage = max(1, min(40, page))
        guard let qEnc = query.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let url = URL(string: "https://www.loc.gov/audio/?q=\(qEnc)&fo=json&sp=\(safePage)&c=12") else { return [] }

        guard let (data, res) = try? await session.data(from: url),
              (res as? HTTPURLResponse)?.statusCode == 200,
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let results = json["results"] as? [[String: Any]] else { return [] }

        var items: [SampleItem] = []
        for r in results {
            guard let resources = r["resources"] as? [[String: Any]] else { continue }
            var audioLink: String?
            for resObj in resources {
                if let a = resObj["audio"] as? String, (a.lowercased().hasSuffix(".mp3") || a.lowercased().hasSuffix(".wav")) {
                    audioLink = a; break
                }
                if let u = resObj["url"] as? String, (u.lowercased().hasSuffix(".mp3") || u.lowercased().hasSuffix(".wav")) {
                    audioLink = u; break
                }
            }
            guard let link = audioLink else { continue }
            let title = String((r["title"] as? String ?? "Library of Congress Audio").prefix(72))
            let inferred = category != .all ? category : inferCategory(from: title, fallback: .instruments)
            items.append(SampleItem(
                id: "loc-\(r["id"] as? String ?? UUID().uuidString)",
                title: title,
                creator: "Library of Congress",
                category: inferred,
                source: .loc,
                duration: 24,
                audioUrl: link,
                license: "Public Domain",
                tags: [inferred.rawValue, "loc.gov"]
            ))
        }
        return items
    }

    // MARK: - Freesound.org (Optional Free API Key)

    private func fetchFreesound(
        query: String,
        category: SampleCategory,
        page: Int,
        apiKey: String,
        minDuration: Int,
        maxDuration: Int
    ) async -> [SampleItem] {
        let safePage = max(1, min(500, page))
        let maxStr = maxDuration > 0 ? String(maxDuration) : "*"
        let filter = "duration:[\(max(0, minDuration)) TO \(maxStr)]"
        guard let qEnc = query.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let fEnc = filter.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let kEnc = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let url = URL(string: "https://freesound.org/apiv2/search/text/?query=\(qEnc)&filter=\(fEnc)&page=\(safePage)&page_size=16&fields=id,name,username,duration,previews,license&token=\(kEnc)") else { return [] }

        guard let (data, res) = try? await session.data(from: url),
              (res as? HTTPURLResponse)?.statusCode == 200,
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let results = json["results"] as? [[String: Any]] else { return [] }

        return results.compactMap { r in
            guard let previews = r["previews"] as? [String: String],
                  let previewUrl = previews["preview-hq-mp3"] ?? previews["preview-lq-mp3"] else { return nil }
            let title = String((r["name"] as? String ?? "Freesound").prefix(72))
            let user = String((r["username"] as? String ?? "Freesound").prefix(40))
            let dur = max(1, Int((r["duration"] as? Double ?? 5.0).rounded()))
            let id = r["id"] as? Int ?? Int.random(in: 1...999999)
            let inferred = category != .all ? category : inferCategory(from: title, fallback: .fx)
            return SampleItem(
                id: "fs-\(id)",
                title: title,
                creator: user,
                category: inferred,
                source: .freesound,
                duration: dur,
                audioUrl: previewUrl,
                license: "Creative Commons",
                tags: [inferred.rawValue, "freesound"]
            )
        }
    }
}
