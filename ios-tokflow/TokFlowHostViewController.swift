import UIKit
import WebKit

final class TokFlowHostViewController: UIViewController, WKScriptMessageHandler {
    private var webView: WKWebView!
    private let allowedHosts = ["tiktok.com", "www.tiktok.com", "m.tiktok.com", "ads.tiktok.com"]

    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.userContentController.add(self, name: "TokFlowNative")
        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        view = webView
        guard let url = Bundle.main.url(forResource: "TokFlowWebContent", withExtension: "html") else { return }
        webView.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "TokFlowNative", let body = message.body as? [String: Any],
              body["action"] as? String == "openTikTok", let rawURL = body["url"] as? String,
              let url = URL(string: rawURL), isAllowedTikTok(url) else { return }
        present(UINavigationController(rootViewController: TikTokBrowserViewController(startURL: url) { [weak self] song in
            self?.deliver(song)
        }), animated: true)
    }

    private func isAllowedTikTok(_ url: URL) -> Bool {
        url.scheme?.lowercased() == "https" && url.port == nil && allowedHosts.contains(url.host?.lowercased() ?? "")
    }

    private func deliver(_ song: ConfirmedSong) {
        let payload: [String: Any] = ["title": song.title, "artist": song.artist, "duration": song.duration, "url": song.url.absoluteString]
        guard let data = try? JSONSerialization.data(withJSONObject: payload), let json = String(data: data, encoding: .utf8) else { return }
        webView.evaluateJavaScript("window.dispatchEvent(new CustomEvent('tokflow:song-confirmed',{detail:\(json)}));")
    }
}

extension TokFlowHostViewController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        decisionHandler(url.isFileURL || isAllowedTikTok(url) ? .allow : .cancel)
    }
}
