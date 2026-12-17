import Foundation

enum Inbox {
    static let group = "group.ch.lkmc.satztatze"
    static func directory() throws -> URL {
        guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else {
            throw CocoaError(.fileNoSuchFile)
        }
        let dir = root.appendingPathComponent("Incoming", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    // Finish the copy before the provider releases its temporary URL. Publish
    // only complete files to the main app, even if it is running in another scene.
    static func receive(_ url: URL, name: String? = nil, into folder: URL? = nil) throws {
        guard url.isFileURL else { throw CocoaError(.fileReadUnsupportedScheme) }
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        var problem: NSError?
        var result: Result<Void,Error>?
        NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &problem) { source in
            result = Result {
                let info = try source.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey])
                guard info.isRegularFile == true, info.isSymbolicLink != true,
                      let size = info.fileSize, size > 0, size <= 64 * 1024 * 1024 else {
                    throw CocoaError(.fileReadTooLarge)
                }
                let dir = try folder ?? directory()
                let label = (name ?? url.deletingPathExtension().lastPathComponent)
                    .replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: "\\", with: "-")
                let prefix = UUID().uuidString
                let temp = dir.appendingPathComponent(prefix + ".partial")
                defer { try? FileManager.default.removeItem(at: temp) }
                try FileManager.default.copyItem(at: source, to: temp)
                let file = dir.appendingPathComponent(prefix + "-" + String(label.unicodeScalars.prefix(45)) + ".epub")
                try FileManager.default.moveItem(at: temp, to: file)
            }
        }
        if let problem { throw problem }
        guard let result else { throw CocoaError(.fileReadUnknown) }
        try result.get()
    }
}
