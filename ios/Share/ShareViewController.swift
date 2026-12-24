import UIKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
    private let status = UILabel()
    private var started = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        preferredContentSize = CGSize(width: 380, height: 210)
        status.font = .preferredFont(forTextStyle: .headline)
        status.adjustsFontForContentSizeCategory = true
        status.numberOfLines = 0
        status.textAlignment = .center
        status.text = NSLocalizedString("receiving", comment: "Shown while a shared EPUB is copied")
        let done = UIButton(type: .system, primaryAction: UIAction(title: NSLocalizedString("done", comment: "Close the share sheet")) { [weak self] _ in
            self?.extensionContext?.completeRequest(returningItems: nil)
        })
        done.configuration = .filled()
        done.setTitle(NSLocalizedString("done", comment: "Close the share sheet"), for: .normal)
        done.isHidden = true
        let stack = UIStackView(arrangedSubviews: [status,done])
        stack.axis = .vertical
        stack.spacing = 20
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerYAnchor.constraint(equalTo: view.safeAreaLayoutGuide.centerYAnchor),
            stack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
            done.heightAnchor.constraint(greaterThanOrEqualToConstant: 48)
        ])
        guard !started else { return }
        started = true
        Task {
            let attachments = (extensionContext?.inputItems as? [NSExtensionItem] ?? []).flatMap { $0.attachments ?? [] }
            var count = 0
            for provider in attachments where provider.hasItemConformingToTypeIdentifier(UTType.epub.identifier) {
                let name = provider.suggestedName.map { ($0 as NSString).deletingPathExtension }
                let ok: Bool = await withCheckedContinuation { continuation in
                    provider.loadFileRepresentation(forTypeIdentifier: UTType.epub.identifier) { url, _ in
                        guard let url else { continuation.resume(returning: false); return }
                        do {
                            try Inbox.receive(url, name: name)
                            continuation.resume(returning: true)
                        } catch { continuation.resume(returning: false) }
                    }
                }
                if ok { count += 1 }
            }
            let received = String(format: NSLocalizedString("received", comment: "How many books arrived"), count)
            let skipped = count < attachments.count
                ? "\n" + String(format: NSLocalizedString("skipped", comment: "How many files were not received"),
                                attachments.count - count)
                : ""
            status.text = count == 0 ? NSLocalizedString("receive_failed", comment: "Nothing could be received")
                : received + skipped
            done.isHidden = false
        }
    }
}
