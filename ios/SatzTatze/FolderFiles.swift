import Foundation

// File providers may download data during coordination. Keep this work off
// the main thread and release the folder permission between operations.
actor FolderFiles {
    private let bookmarkKey = "reading-folder"
    private let nameKey = "reading-folder-label"
    private let defaults: UserDefaults
    private let inboxURL: () throws -> URL
    init(suite: String? = nil, inbox: @escaping () throws -> URL = Inbox.directory) {
        defaults = suite.flatMap { UserDefaults(suiteName: $0) } ?? .standard
        inboxURL = inbox
    }
    private let fm = FileManager.default
    private let chunk = 262144
    private let invalid = CocoaError(.fileReadNoPermission)

    func choose(_ url: URL) throws -> String {
        let access = url.startAccessingSecurityScopedResource()
        defer { if access { url.stopAccessingSecurityScopedResource() } }
        let data = try url.bookmarkData(options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil)
        defaults.set(data, forKey: bookmarkKey)
        defaults.set(url.lastPathComponent, forKey: nameKey)
        return url.lastPathComponent
    }

    private func isState(_ name: String) -> Bool {
        name.range(of: #"^satztatze-[a-f0-9]{32}\.json$"#, options: .regularExpression) != nil && name.utf8.count == 47
    }

    private func coordinated<T>(_ url: URL, writing: Bool = false, _ action: (URL) throws -> T) throws -> T {
        var failure: NSError?
        var outcome: Result<T, Error>?
        let co = NSFileCoordinator()
        if writing {
            co.coordinate(writingItemAt: url, options: .forReplacing, error: &failure) { item in
                outcome = Result { try action(item) }
            }
        } else {
            co.coordinate(readingItemAt: url, options: [], error: &failure) { item in
                outcome = Result { try action(item) }
            }
        }
        if let failure { throw failure }
        guard let outcome else { throw invalid }
        return try outcome.get()
    }

    func perform(_ request: [String:Any]) throws -> [String:Any] {
        guard let op = request["op"] as? String else { throw invalid }
        if op == "status" { return ["name": defaults.string(forKey: nameKey) ?? ""] }
        if op == "unlink" {
            defaults.removeObject(forKey: bookmarkKey)
            defaults.removeObject(forKey: nameKey)
            return [:]
        }
        let inbox = request["inbox"] as? Bool == true
        let root: URL
        if inbox {
            root = try inboxURL()
        } else {
            guard let data = defaults.data(forKey: bookmarkKey) else { throw invalid }
            var stale = false
            root = try URL(resolvingBookmarkData: data, options: [.withoutUI], relativeTo: nil, bookmarkDataIsStale: &stale)
            if stale { _ = try choose(root) }
        }
        let access = root.startAccessingSecurityScopedResource()
        defer { if access { root.stopAccessingSecurityScopedResource() } }
        if op == "list" {
            let files: [[String:Any]] = try coordinated(root) { dir in
                let keys: Set<URLResourceKey> = [.isRegularFileKey, .isSymbolicLinkKey, .contentModificationDateKey, .fileSizeKey]
                return try fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: Array(keys), options: [.skipsHiddenFiles]).compactMap { file in
                    guard file.pathExtension.lowercased() == "epub" || (!inbox && isState(file.lastPathComponent)),
                          let info = try? file.resourceValues(forKeys: keys),
                          info.isRegularFile == true, info.isSymbolicLink != true else { return nil }
                    return ["name": file.lastPathComponent, "size": info.fileSize ?? 0,
                            "stamp": String(info.contentModificationDate?.timeIntervalSince1970 ?? 0)]
                }
            }
            return ["files":files]
        }
        guard let name = request["name"] as? String, !name.contains("/"), !name.contains("\\"),
              !name.contains("\u{0}"), !name.hasPrefix("."),
              name.lowercased().hasSuffix(".epub") || (!inbox && isState(name)) else { throw invalid }
        let file = root.appendingPathComponent(name)
        if op == "write", !inbox, isState(name), let text = request["text"] as? String, text.utf8.count <= 8388608 {
            try coordinated(file, writing: true) { dest in
                if (try? dest.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink) == true { throw invalid }
                try Data(text.utf8).write(to: dest, options: .atomic)
            }
            return [:]
        }
        if op == "ack", inbox {
            try fm.removeItem(at: file)
            return [:]
        }
        guard op == "read", let offset = request["offset"] as? Int, offset >= 0 else { throw invalid }
        if !inbox, offset == 0,
           let meta = try? file.resourceValues(forKeys: [.ubiquitousItemDownloadingStatusKey]),
           meta.ubiquitousItemDownloadingStatus == .notDownloaded {
            try fm.startDownloadingUbiquitousItem(at: file)
        }
        let data: Data = try coordinated(file) { url in
            let info = try url.resourceValues(forKeys: [.isRegularFileKey,.isSymbolicLinkKey,.fileSizeKey])
            guard info.isRegularFile == true, info.isSymbolicLink != true, let size = info.fileSize,
                  size <= (isState(name) ? 8 : 64) * 1024 * 1024, offset <= size else { throw invalid }
            let handle = try FileHandle(forReadingFrom: url)
            defer { try? handle.close() }
            try handle.seek(toOffset: UInt64(offset))
            return try handle.read(upToCount: chunk) ?? Data()
        }
        return ["data":data.base64EncodedString()]
    }
}
