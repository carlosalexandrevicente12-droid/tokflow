import UIKit
import WebKit

struct ConfirmedSong { let title: String; let artist: String; let duration: Int; let url: URL }

final class TikTokBrowserViewController: UIViewController, WKNavigationDelegate {
    private let startURL: URL
    private let onConfirm: (ConfirmedSong) -> Void
    private var browser: WKWebView!
    private let status = UILabel()
    private let hosts = ["tiktok.com", "www.tiktok.com", "m.tiktok.com", "ads.tiktok.com"]

    init(startURL: URL, onConfirm: @escaping (ConfirmedSong) -> Void) { self.startURL = startURL; self.onConfirm = onConfirm; super.init(nibName: nil, bundle: nil) }
    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    override func viewDidLoad() {
        super.viewDidLoad(); view.backgroundColor = .systemBackground; title = "TikTok interno"
        navigationItem.leftBarButtonItem = UIBarButtonItem(title: "← Voltar ao TokFlow", style: .done, target: self, action: #selector(close))
        navigationItem.rightBarButtonItem = UIBarButtonItem(title: "Confirmar som", style: .done, target: self, action: #selector(confirm))
        browser = WKWebView(frame: .zero); browser.navigationDelegate = self; browser.allowsBackForwardNavigationGestures = true
        let stack = UIStackView(arrangedSubviews: [browser, status]); stack.axis = .vertical; stack.spacing = 6; view.addSubview(stack)
        stack.translatesAutoresizingMaskIntoConstraints = false; NSLayoutConstraint.activate([stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor), stack.bottomAnchor.constraint(equalTo: view.bottomAnchor), stack.leadingAnchor.constraint(equalTo: view.leadingAnchor), stack.trailingAnchor.constraint(equalTo: view.trailingAnchor), status.heightAnchor.constraint(equalToConstant: 38)])
        status.text = "Carregando TikTok…"; status.numberOfLines = 2; status.font = .systemFont(ofSize: 12); status.textAlignment = .center; browser.load(URLRequest(url: startURL))
    }

    private func allowed(_ url: URL) -> Bool { url.scheme?.lowercased() == "https" && url.port == nil && hosts.contains(url.host?.lowercased() ?? "") }
    @objc private func close() { dismiss(animated: true) }
    @objc private func confirm() {
        guard let url = browser.url, allowed(url), url.path.contains("/video/") || url.path.hasPrefix("/music/") else { status.text = "Abra um vídeo ou som do TikTok antes de confirmar."; return }
        let alert = UIAlertController(title: "Confirmar música", message: "Confira os dados manualmente na página do TikTok.", preferredStyle: .alert)
        alert.addTextField { $0.placeholder = "Título exato" }; alert.addTextField { $0.placeholder = "Artista exato" }; alert.addTextField { $0.placeholder = "Duração em segundos (mín. 60)"; $0.keyboardType = .numberPad }
        alert.addAction(UIAlertAction(title: "Cancelar", style: .cancel)); alert.addAction(UIAlertAction(title: "Cadastrar", style: .default) { [weak self, weak alert] _ in
            guard let self, let fields = alert?.textFields, let duration = Int(fields[2].text?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""), let title = fields[0].text?.trimmingCharacters(in: .whitespacesAndNewlines), let artist = fields[1].text?.trimmingCharacters(in: .whitespacesAndNewlines), !title.isEmpty, !artist.isEmpty, duration >= 60 else { self.status.text = "Título, artista e duração mínima de 60 segundos são obrigatórios."; return }
            self.onConfirm(ConfirmedSong(title: title, artist: artist, duration: duration, url: url)); self.dismiss(animated: true)
        }); present(alert, animated: true)
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) { decisionHandler(navigationAction.request.url.map(allowed) == true ? .allow : .cancel) }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { status.text = "Página carregada. Confira título, artista e duração antes de confirmar." }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { status.text = "Não foi possível carregar o TikTok. Verifique a conexão ou login." }
}
