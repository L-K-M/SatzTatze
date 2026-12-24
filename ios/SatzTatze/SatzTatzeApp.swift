import SwiftUI
import UniformTypeIdentifiers
import WebKit

@main
struct SatzTatzeApp: App {
    @State private var importFailed = false
    var body: some Scene {
        WindowGroup {
            ReaderView()
                .onOpenURL { url in
                    guard url.isFileURL, url.pathExtension.lowercased() == "epub" else { return }
                    Task {
                        do {
                            try await Task.detached { try Inbox.receive(url) }.value
                            NotificationCenter.default.post(name: .inboxChanged, object: nil)
                        } catch { importFailed = true }
                    }
                }
                .alert(NSLocalizedString("receive_failed_title", comment: "An opened EPUB could not be received"), isPresented: $importFailed) {
                    Button(NSLocalizedString("ok", comment: "Dismiss"), role: .cancel) {}
                } message: {
                    Text(NSLocalizedString("receive_failed_message", comment: "Why receiving failed"))
                }
                .background(Color(uiColor: .systemBackground).ignoresSafeArea())
        }
    }
}

private extension Notification.Name {
    static let inboxChanged = Notification.Name("SatzTatzeInboxChanged")
}

private struct ReaderView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> ReaderController { ReaderController() }
    func updateUIViewController(_ controller: ReaderController, context: Context) {}
}

final class ReaderController: UIViewController, WKUIDelegate, WKNavigationDelegate, UIDocumentPickerDelegate {
    private var pickerResult: (([URL]?) -> Void)?

    override func loadView() {
        let config = WKWebViewConfiguration()
        let assets = Bundle.main.resourceURL!.appendingPathComponent("dist")
        config.setURLSchemeHandler(ReaderAssets(root: assets), forURLScheme: "satztatze")
        let reader = WKWebView(frame: .zero, configuration: config)
        SpeechBridge.attach(to: reader)
        AIBridge.attach(to: reader)
        FolderBridge.attach(to: reader, owner: self)
        for name in [Notification.Name.inboxChanged, UIApplication.didBecomeActiveNotification] {
            NotificationCenter.default.addObserver(self, selector: #selector(refreshLibrary), name: name, object: nil)
        }
        reader.uiDelegate = self
        reader.navigationDelegate = self
        reader.scrollView.contentInsetAdjustmentBehavior = .never
        reader.scrollView.keyboardDismissMode = .onDrag
        reader.allowsBackForwardNavigationGestures = true
        view = reader
        reader.load(URLRequest(url: ReaderAssets.home))
    }

    @objc private func refreshLibrary() {
        (viewIfLoaded as? WKWebView)?.evaluateJavaScript("window.dispatchEvent(new Event('booksAvailable'))")
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        let local = url?.scheme == ReaderAssets.home.scheme && url?.host == ReaderAssets.home.host
            && url?.path == ReaderAssets.home.path
        decisionHandler(local && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.load(URLRequest(url: ReaderAssets.home))
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        guard frame.isMainFrame, pickerResult == nil, presentedViewController == nil else {
            completionHandler(nil)
            return
        }
        pickerResult = completionHandler
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.epub], asCopy: true)
        picker.allowsMultipleSelection = parameters.allowsMultipleSelection
        picker.delegate = self
        present(picker, animated: true)
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        finishPicking(urls)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finishPicking(nil)
    }

    private func finishPicking(_ urls: [URL]?) {
        let callback = pickerResult
        pickerResult = nil
        callback?(urls)
    }
}
