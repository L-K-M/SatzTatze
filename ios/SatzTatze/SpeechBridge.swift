import AVFoundation
import WebKit

@MainActor
final class SpeechBridge: NSObject, WKScriptMessageHandler, AVSpeechSynthesizerDelegate {
    private weak var reader: WKWebView?
    private let voice = AVSpeechSynthesizer()
    private var current: (utterance: AVSpeechUtterance, id: Int)?

    static func attach(to reader: WKWebView) {
        let bridge = SpeechBridge()
        bridge.reader = reader
        bridge.voice.delegate = bridge
        let scripts = reader.configuration.userContentController
        scripts.add(bridge, name: "speech")
        let source = """
            window.SatzTatzeAudio = {
              speak: (text,id) => window.webkit.messageHandlers.speech.postMessage({text,id}),
              stop: () => window.webkit.messageHandlers.speech.postMessage({})
            }
            """
        scripts.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.webView === reader,
              message.frameInfo.securityOrigin.protocol == ReaderAssets.home.scheme,
              message.frameInfo.securityOrigin.host == ReaderAssets.home.host,
              let body = message.body as? [String: Any] else { return }
        current = nil
        voice.stopSpeaking(at: .immediate)
        guard let id = body["id"] as? Int else { return }
        guard let text = body["text"] as? String, !text.isEmpty, text.count <= 2000,
              let german = AVSpeechSynthesisVoice(language: "de-DE") else {
            complete(id, ok: false)
            return
        }
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = german
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.82
        current = (utterance, id)
        voice.speak(utterance)
    }

    private func complete(_ id: Int, ok: Bool) {
        reader?.evaluateJavaScript("window.speechFinished?.(\(id),\(ok))")
    }

    private nonisolated func finished(_ utterance: AVSpeechUtterance, ok: Bool) {
        let token = ObjectIdentifier(utterance)
        Task { @MainActor [weak self] in
            guard let self, let active = current, ObjectIdentifier(active.utterance) == token else { return }
            current = nil
            complete(active.id, ok: ok)
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        finished(utterance, ok: true)
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        finished(utterance, ok: false)
    }
}
