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

    static func testFolder(_ book: URL) async throws {
        let root = book.deletingLastPathComponent()
        let inbox = root.appendingPathComponent("Incoming")
        try FileManager.default.createDirectory(at: inbox, withIntermediateDirectories: true)
        let suite = UUID().uuidString
        defer { UserDefaults.standard.removePersistentDomain(forName: suite) }
        try Inbox.receive(book, into: inbox)
        let folder = FolderFiles(suite: suite, inbox: {inbox})
        let first = try await folder.perform(["op":"list","inbox":true])
        guard let pending = (first["files"] as? [[String:Any]])?.first?["name"] as? String else { throw CocoaError(.fileReadUnknown) }
        let result = try await folder.perform(["op":"read","inbox":true,"name":pending,"offset":0])
        let bytes = try Data(contentsOf: book)
        precondition(result["data"] as? String == bytes.base64EncodedString())
        _ = try await folder.perform(["op":"ack","inbox":true,"name":pending])
        precondition(FileManager.default.fileExists(atPath: book.path))
        _ = try await folder.choose(root)
        let other = FolderFiles(suite: suite)
        let sync = "satztatze-" + String(repeating:"a",count:32) + ".json"
        _ = try await other.perform(["op":"write","name":sync,"text":"{}"])
        let list = try await other.perform(["op":"list"])
        let names = (list["files"] as? [[String:Any]])?.compactMap { $0["name"] as? String }
        precondition(names?.sorted() == [sync,"test.epub"])
        let second = try await other.perform(["op":"read","name":sync,"offset":0])
        precondition(second["data"] as? String == "e30=")
        let rejected = try? await other.perform(["op":"write","name":"test.epub","text":"bad"])
        precondition(rejected == nil)
        _ = try await other.perform(["op":"unlink"])
        let unlinked = try? await other.perform(["op":"list"])
        precondition(unlinked == nil)
        print("Native EPUB inbox, folder restoration, coordinated read and write, original protection and disconnect passed.")
    }

    static func main() {
        _ = NSApplication.shared
        Task {
            do {
                try await testFolder(URL(fileURLWithPath: CommandLine.arguments[1]))
                let chat = URL(string: "https://example.invalid/gateway/v1/chat/completions")!
                precondition(AIBridge.catalogURL(chat, "models?type=text")?.absoluteString == "https://example.invalid/gateway/v1/models?type=text")
                precondition(AIBridge.catalogURL(chat, "../models") == nil)
                precondition(AIBridge.catalogURL(chat, "models?after_id=id-5&test") == nil)
                let messages = URL(string: "https://example.invalid/v1/messages")!
                precondition(AIBridge.catalogURL(messages, "models?after_id=id-5")?.absoluteString == "https://example.invalid/v1/models?after_id=id-5")
                loadReader()
                let data = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
                let scan = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[2]))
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
                      for (const end=Date.now()+15000; Date.now()<end;) {
                        const found = Array.from(document.querySelectorAll(sel)).find(e=>e.innerText.includes(text))
                        if(found) return found
                        if(testErrors.length) break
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
                    location.hash='shelf'
                    await wait('.shelf')
                    input.files = transfer.files
                    input.dispatchEvent(new Event("change",{bubbles:true}))
                    ;(await wait('.tile a','Ein Tag')).click()
                    await wait('h1','Am Morgen')
                    ;(await wait('#line-0','Hund')).click()
                    const result = (await wait('.answer','机器翻译')).innerText
                    if(!result.includes("狗")) throw Error(result)
                    one('.save').click()
                    await wait('.save[aria-pressed=true]')
                    one('.reader-menu').click()
                    ;(await wait('dialog[open] a[href="#saved"]')).click()
                    await wait('.saved','狗')
                    const scans = new DataTransfer()
                    scans.items.add(new File([Uint8Array.from(atob(scan), c=>c.charCodeAt(0))],
                      "Scan.epub", {type:"application/epub+zip"}))
                    location.hash='shelf'
                    await wait('.shelf')
                    input.files=scans.files
                    input.dispatchEvent(new Event("change",{bubbles:true}))
                    ;(await wait('.tile a','Bildertest')).click()
                    const img=await wait('.scan .line img')
                    await img.decode()
                    const rect=img.getBoundingClientRect()
                    const scale=Math.min(rect.width/960,rect.height/1200)
                    img.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1,
                      clientX:rect.left+rect.width/2+(290-480)*scale,
                      clientY:rect.top+rect.height/2+(920-600)*scale}))
                    await wait('.scan-answer p','Hund')
                    await wait('.meaning','狗')
                    one('.scan-answer .add-word').click()
                    await wait('dialog[open] .word-picker','Hund')
                    Array.from(document.querySelectorAll('.word-picker button')).find(b=>b.textContent==='Hund').click()
                    const meaning=await wait('#card-meaning')
                    meaning.value='狗'
                    meaning.dispatchEvent(new Event('input',{bubbles:true}))
                    await new Promise(resolve=>setTimeout(resolve,50))
                    one('.save-word').click()
                    ;(await wait('.to-cards')).click()
                    ;(await wait('.practise')).click()
                    ;(await wait('.reveal')).click()
                    await wait('.solution','狗')
                    one('.grades button:nth-child(3)').click()
                    await wait('.round-result','爪印')
                    if(testErrors.length) throw Error(testErrors.join())
                    return result
                    """, arguments: ["epub": data.base64EncodedString(), "scan": scan.base64EncodedString()], in: nil, contentWorld: .page)
                print("WebKit EPUB import, German translation, saved sentence scan OCR and word review passed.", answer ?? "")
                if ProcessInfo.processInfo.environment["CHECK_PUBLIC_MODELS"] == "1" {
                    let count = try await view.callAsyncJavaScript("""
                        const q = sel=>document.querySelector(sel)
                        const tick = ()=>new Promise(resolve=>setTimeout(resolve,100))
                        location.hash='#read/fox/0'
                        for(let i=0;i<80 && !q('.reader-menu');i++) await tick()
                        q('.reader-menu').click()
                        for(let i=0;i<80 && !q('dialog[open] .ai-settings');i++) await tick()
                        q('.ai-settings').click()
                        await tick()
                        q('#ai-enabled').click()
                        await tick()
                        const provider=q('#ai-provider')
                        provider.value='venice'
                        provider.dispatchEvent(new Event('change',{bubbles:true}))
                        await tick()
                        q('#ai-load-models').click()
                        for(let i=0;i<220;i++) {
                          await tick()
                          if(q('.model-status'))throw Error(q('.model-status').innerText)
                          if(q('.model-results button'))return document.querySelectorAll('.model-results button').length
                        }
                        throw Error('No models')
                        """, arguments: [:], in: nil, contentWorld: .page)
                    print("WebKit loaded the public Venice text catalog. Models:",count ?? 0)
                }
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
