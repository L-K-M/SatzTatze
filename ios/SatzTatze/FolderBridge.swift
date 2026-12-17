import WebKit
import UniformTypeIdentifiers

@MainActor
final class FolderBridge: NSObject, WKScriptMessageHandlerWithReply, UIDocumentPickerDelegate {
    private weak var owner: UIViewController?
    private let files = FolderFiles()
    private var reply: ((Any?,String?) -> Void)?

    static func attach(to web: WKWebView, owner: UIViewController) {
        let handler = FolderBridge()
        handler.owner = owner
        web.configuration.userContentController.addScriptMessageHandler(handler, contentWorld: .page, name: "folders")
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame,
              message.frameInfo.securityOrigin.protocol == ReaderAssets.home.scheme,
              message.frameInfo.securityOrigin.host == ReaderAssets.home.host,
              let request = message.body as? [String:Any] else {
            replyHandler(["error":true],nil)
            return
        }
        if request["op"] as? String == "choose" {
            guard let owner, reply == nil, owner.presentedViewController == nil else {
                replyHandler(["cancelled":true],nil)
                return
            }
            reply = replyHandler
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.folder], asCopy: false)
            picker.delegate = self
            owner.present(picker,animated: true)
            return
        }
        Task {
            do { replyHandler(try await files.perform(request),nil) }
            catch { replyHandler(["error":true],nil) }
        }
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        reply?(["cancelled":true],nil)
        reply = nil
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        let callback = reply
        reply = nil
        guard let url = urls.first else { callback?(["cancelled":true],nil); return }
        Task {
            do { callback?(["name":try await files.choose(url)],nil) }
            catch { callback?(["error":true],nil) }
        }
    }
}
