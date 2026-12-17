import SwiftUI
import UniformTypeIdentifiers
import WebKit

@main
struct SatzTatzeApp: App {
    var body: some Scene {
        WindowGroup {
            ReaderView()
                .background(Color(uiColor: .systemBackground).ignoresSafeArea())
        }
    }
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
        reader.uiDelegate = self
        reader.navigationDelegate = self
        reader.scrollView.contentInsetAdjustmentBehavior = .never
        reader.scrollView.keyboardDismissMode = .onDrag
        reader.allowsBackForwardNavigationGestures = true
        view = reader
        reader.load(URLRequest(url: ReaderAssets.home))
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
