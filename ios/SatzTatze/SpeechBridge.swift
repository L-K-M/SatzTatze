import AVFoundation
import WebKit

@MainActor
final class SpeechBridge: NSObject, WKScriptMessageHandler, AVSpeechSynthesizerDelegate {
    private weak var reader: WKWebView?
    private let voice = AVSpeechSynthesizer()
    private var current: (utterance: AVSpeechUtterance, id: Int)?
    private var rate: Float = 0.82

    static func attach(to reader: WKWebView) {
        let bridge = SpeechBridge()
        bridge.reader = reader
        bridge.voice.delegate = bridge
        let scripts = reader.configuration.userContentController
        scripts.add(bridge, name: "speech")
        let source = """
            window.SatzTatzeAudio = {
              speak: (text,id,lang) => window.webkit.messageHandlers.speech.postMessage({text,id,lang}),
              rate: value => window.webkit.messageHandlers.speech.postMessage({rate:value}),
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
        if let value = body["rate"] as? Double, value.isFinite {
            rate = Float(min(1.5, max(0.5, value)))
            return
        }
        current = nil
        voice.stopSpeaking(at: .immediate)
        guard let id = body["id"] as? Int else { return }
        let language = body["lang"] as? String ?? "de-DE"
        let valid = language.range(of: #"^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$"#, options: .regularExpression) != nil
        guard let text = body["text"] as? String, !text.isEmpty, text.count <= 2000, valid else {
            complete(id, ok: false)
            return
        }
        let base = String(language.split(separator: "-").first ?? "").lowercased()
        let voices = AVSpeechSynthesisVoice.speechVoices()
        let selected = AVSpeechSynthesisVoice(language: language)
            ?? voices.first(where: { $0.language.lowercased() == language.lowercased() })
            ?? voices.first(where: { $0.language.lowercased().hasPrefix(base + "-") || $0.language.lowercased() == base })
        guard let selectedVoice = selected else {
            complete(id, ok: false)
            return
        }
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = selectedVoice
        utterance.rate = AVSpeechUtteranceDefaultSpeechRate * rate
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
