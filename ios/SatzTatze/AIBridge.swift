import CryptoKit
import Security
import WebKit

// A device-only key seals the credential together with its exact destination.
// WebKit gets an opaque blob, never an operation to decrypt it.
private enum Vault {
    enum Failure: Error { case unavailable }
    static func key(create: Bool) throws -> SymmetricKey {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "ch.lkmc.satztatze.translation",
            kSecAttrAccount as String: "wrapping-key"
        ]
        var lookup = query
        lookup[kSecReturnData as String] = true
        var value: CFTypeRef?
        let status = SecItemCopyMatching(lookup as CFDictionary, &value)
        if status == errSecSuccess, let data = value as? Data { return SymmetricKey(data: data) }
        guard create, status == errSecItemNotFound else { throw Failure.unavailable }
        let key = SymmetricKey(size: .bits256)
        var record = query
        record[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        record[kSecValueData as String] = key.withUnsafeBytes { Data($0) }
        let added = SecItemAdd(record as CFDictionary, nil)
        // Another request created it a moment ago.
        if added == errSecDuplicateItem { return try Self.key(create: false) }
        guard added == errSecSuccess else { throw Failure.unavailable }
        return key
    }
}

// Takes the answer in the pieces the network delivers and stops when it gets too
// large. Never follows a redirect, because that would send the key elsewhere.
private final class Answer: NSObject, URLSessionDataDelegate, @unchecked Sendable {
    private let limit: Int
    private let done: CheckedContinuation<(Int, Data), Error>
    private var status = 0
    private var body = Data()

    init(limit: Int, done: CheckedContinuation<(Int, Data), Error>) {
        self.limit = limit
        self.done = done
    }

    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        status = (response as? HTTPURLResponse)?.statusCode ?? 0
        completionHandler(status == 200 ? .allow : .cancel)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        guard status == 200 else { return }
        guard body.count + data.count <= limit else {
            status = 502
            body = Data()
            dataTask.cancel()
            return
        }
        body.append(data)
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        // Cancelling because of the status or the size also ends with an error.
        if let error, status == 0 || status == 200 { done.resume(throwing: error) }
        else { done.resume(returning: (status, body)) }
    }
}

@MainActor
final class AIBridge: NSObject, WKScriptMessageHandlerWithReply {
    static func attach(to reader: WKWebView) {
        reader.configuration.userContentController.addScriptMessageHandler(AIBridge(), contentWorld: .page, name: "ai")
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == ReaderAssets.home.scheme,
              message.frameInfo.securityOrigin.host == ReaderAssets.home.host,
              let data = message.body as? [String: Any], let endpoint = data["endpoint"] as? String,
              endpoint.count <= 1024, let url = URL(string: endpoint), url.scheme == "https", url.host != nil,
              url.user == nil, url.password == nil, url.query == nil, url.fragment == nil else {
            replyHandler(["status": 400], nil)
            return
        }
        Task {
            do { replyHandler(try await request(data, url, Data(endpoint.utf8)), nil) }
            catch { replyHandler(["status": 0], nil) }
        }
    }

    // Derive the catalog from the authenticated endpoint. No caller-supplied
    // host or path is allowed when using a saved key.
    nonisolated static func catalogURL(_ url: URL, _ catalog: String) -> URL? {
        guard catalog.wholeMatch(of: #/models(\?(type=text|after_id=[a-zA-Z0-9_.:\-]{1,160}))?/#) != nil,
              let suffix = ["/chat/completions", "/messages"].first(where: { url.absoluteString.hasSuffix($0) })
        else { return nil }
        return URL(string: String(url.absoluteString.dropLast(suffix.count)) + "/" + catalog)
    }

    // Off the main actor: sealing and opening a key touches the Keychain, which
    // can block for tens of milliseconds on every translation and model list.
    private nonisolated func request(_ data: [String: Any], _ url: URL, _ binding: Data) async throws -> [String: Any] {
        var token = data["key"] as? String ?? ""
        var req = URLRequest(url: url)
        if let catalog = data["catalog"] as? String {
            guard data["body"] == nil, let target = Self.catalogURL(url, catalog) else { return ["status": 400] }
            req.url = target
            req.httpMethod = "GET"
        } else if let body = data["body"] as? String {
            guard body.utf8.count <= 65536 else { return ["status": 400] }
            req.httpMethod = "POST"
            req.httpBody = Data(body.utf8)
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        } else {
            guard !token.isEmpty, token.count <= 2048 else { return ["status": 400] }
            let box = try AES.GCM.seal(Data(token.utf8), using: Vault.key(create: true), authenticating: binding)
            guard let sealed = box.combined else { return ["status": -1] }
            return ["status": 200, "sealed": sealed.base64EncodedString()]
        }
        if let sealed = data["sealed"] as? String {
            guard let bytes = Data(base64Encoded: sealed) else { return ["status": 403] }
            let key = try AES.GCM.open(AES.GCM.SealedBox(combined: bytes),
                                       using: Vault.key(create: false), authenticating: binding)
            token = String(decoding: key, as: UTF8.self)
        }
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        if data["anthropic"] as? Bool == true {
            req.setValue(token, forHTTPHeaderField: "x-api-key")
            req.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        } else if !token.isEmpty {
            req.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        }
        return try await Self.send(req)
    }

    nonisolated private static func send(_ req: URLRequest) async throws -> [String: Any] {
        let limit = req.httpMethod == "GET" ? 4194304 : 65536
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForResource = 20
        let (status, body) = try await withCheckedThrowingContinuation { done in
            let session = URLSession(configuration: config, delegate: Answer(limit: limit, done: done), delegateQueue: nil)
            session.dataTask(with: req).resume()
            session.finishTasksAndInvalidate()
        }
        guard status == 200 else { return ["status": status] }
        return ["status": status, "text": String(decoding: body, as: UTF8.self)]
    }
}
