import AppKit
import WebKit

// Run the iOS asset handler in an isolated macOS WebKit process.
@main
@MainActor
struct Smoke {
    static var view: WKWebView!
    static func loadReader() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = WKWebsiteDataStore(forIdentifier: UUID())
        let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
        config.setURLSchemeHandler(ReaderAssets(root: root.appendingPathComponent("dist")), forURLScheme: "satztatze")
        config.userContentController.addUserScript(WKUserScript(source: """
            window.testErrors = [];
            addEventListener('error', e=>testErrors.push(e.message||e.target.src),true);
            addEventListener('unhandledrejection',e=>testErrors.push(String(e.reason)));
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        view = WKWebView(frame: CGRect(x: 0, y: 0, width: 393, height: 770), configuration: config)
        AIBridge.attach(to: view)
        view.load(URLRequest(url: ReaderAssets.home))
    }

    static func main() {
        _ = NSApplication.shared
        Task {
            do {
                loadReader()
                let data = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
                for _ in 0..<100 {
                    try await Task.sleep(for: .milliseconds(100))
                    if try await view.evaluateJavaScript("!!document.querySelector('.answer')") as? Bool == true { break }
                }
                if let path = ProcessInfo.processInfo.environment["READER_SNAPSHOT"] {
                    let image = try await view.takeSnapshot(configuration: nil)
                    if let data = image.tiffRepresentation {
                        try NSBitmapImageRep(data: data)?.representation(using: .png, properties: [:])?
                            .write(to: URL(fileURLWithPath: path))
                    }
                }
                let answer = try await view.callAsyncJavaScript("""
                    const one = sel => document.querySelector(sel)
                    async function wait(sel, text="") {
                      for (let i=0; i<300; i++) {
                        if(one(sel)?.innerText.includes(text)) return one(sel)
                        if(one("dialog") || testErrors.length) break
                        await new Promise(r=>setTimeout(r,100))
                      }
                      throw new Error([sel, document.body.innerText, testErrors].join(" | "))
                    }
                    const invalid=await window.webkit.messageHandlers.ai.postMessage({endpoint:'http://example.invalid/',body:'{}'})
                    if(invalid.status!==400)throw Error('Invalid endpoint accepted')
                    await wait('.answer','蝴蝶')
                    if(document.documentElement.scrollWidth > innerWidth) throw Error('Overflow')
                    one('#line-0').click()
                    await wait('.answer','小狐狸')
                    const file = new File([Uint8Array.from(atob(epub), c=>c.charCodeAt(0))],
                      "Test.epub", { type: "application/epub+zip" })
                    const transfer = new DataTransfer()
                    transfer.items.add(file)
                    const input = one('input[type=file]')
                    input.files = transfer.files
                    input.dispatchEvent(new Event("change",{bubbles:true}))
                    ;(await wait('.tile a','Ein Tag')).click()
                    await wait('h1','Am Morgen')
                    ;(await wait('#line-0','Hund')).click()
                    const result = (await wait('.meaning','机器翻译')).innerText
                    if(!result.includes("狗")) throw Error(result)
                    one('.save').click()
                    await wait('[aria-label=取消收藏]')
                    one('nav a[href="#saved"]').click()
                    await wait('.saved','狗')
                    if(testErrors.length) throw Error(testErrors.join())
                    return result
                    """, arguments: ["epub": data.base64EncodedString()], in: nil, contentWorld: .page)
                print("WebKit EPUB import, German translation and saved sentence passed.", answer ?? "")
                exit(0)
            } catch {
                print(error)
                if let view {
                    print((try? await view.evaluateJavaScript("document.body.innerText + ' ' + window.testErrors")) ?? "")
                }
                exit(1)
            }
        }
        RunLoop.main.run()
    }
}
