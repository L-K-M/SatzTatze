import WebKit

/// A stable origin for IndexedDB and the translation workers, backed only by
/// the files shipped with the app. External AI calls use a separate native bridge.
final class ReaderAssets: NSObject, WKURLSchemeHandler {
    static let home = URL(string: "satztatze://reader/index.html")!
    private let root: URL
    private let types = [
        "html": "text/html", "js": "text/javascript", "css": "text/css",
        "png": "image/png", "webp": "image/webp", "svg": "image/svg+xml", "woff2": "font/woff2",
        "wasm": "application/wasm", "webmanifest": "application/manifest+json",
        "spm": "application/octet-stream", "bin": "application/octet-stream",
        "traineddata": "application/octet-stream"
    ]

    init(root: URL) {
        self.root = root
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.host == Self.home.host,
              let mime = types[url.pathExtension],
              url.path.range(of: #"^/[a-zA-Z0-9_./-]+$"#, options: .regularExpression) != nil,
              !url.path.contains("..") else {
            task.didFailWithError(URLError(.badURL))
            return
        }
        do {
            let file = root.appendingPathComponent(String(url.path.dropFirst()))
            let data = try Data(contentsOf: file, options: .mappedIfSafe)
            // Streaming WebAssembly compilation reads the HTTP Content-Type.
            let headers = ["Content-Type": mime, "Content-Length": String(data.count)]
            let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: headers)!
            task.didReceive(response)
            task.didReceive(data)
            task.didFinish()
        } catch {
            task.didFailWithError(error)
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        // All responses above finish synchronously.
    }
}
