using System.Collections.ObjectModel;
using System.IO;
using System.Text.Json;
using System.Windows;
using Microsoft.Web.WebView2.Core;

namespace TokFlow.Windows;

public partial class MainWindow : Window
{
    private const string RadarUrl = "https://tokflow.local/radar-lab.html";
    private static readonly HashSet<string> AllowedHosts = new(StringComparer.OrdinalIgnoreCase)
        { "tiktok.com", "www.tiktok.com", "m.tiktok.com", "ads.tiktok.com", "vm.tiktok.com", "vt.tiktok.com" };
    private readonly ObservableCollection<Cadastro> _cadastros = new();
    private TokFlowNativeBridge? _bridge;

    public MainWindow()
    {
        InitializeComponent();
        Loaded += async (_, _) => await InitializeBrowserAsync();
    }

    private static bool IsTikTok(Uri? uri) => uri is not null && uri.IsAbsoluteUri
        && uri.Scheme == Uri.UriSchemeHttps && uri.IsDefaultPort
        && string.IsNullOrEmpty(uri.UserInfo) && AllowedHosts.Contains(uri.Host);

    private static bool IsRadar(string raw) => Uri.TryCreate(raw, UriKind.Absolute, out var uri)
        && uri.Scheme == Uri.UriSchemeHttps && uri.IsDefaultPort && uri.Host == "tokflow.local"
        && string.IsNullOrEmpty(uri.UserInfo);

    private static bool IsContent(Uri? uri) => IsTikTok(uri) && uri is not null
        && (uri.AbsolutePath.StartsWith("/music/", StringComparison.Ordinal)
            || (uri.AbsolutePath.StartsWith("/@", StringComparison.Ordinal) && uri.AbsolutePath.Contains("/video/")));

    private async Task InitializeBrowserAsync()
    {
        try
        {
            await Radar.EnsureCoreWebView2Async();
            await Browser.EnsureCoreWebView2Async();
            var assets = Path.Combine(AppContext.BaseDirectory, "radar");
            if (!File.Exists(Path.Combine(assets, "radar-lab.html"))) throw new FileNotFoundException("Arquivos do Radar ausentes.");
            Radar.CoreWebView2.SetVirtualHostNameToFolderMapping("tokflow.local", assets, CoreWebView2HostResourceAccessKind.DenyCors);
            await Radar.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(
                "if(window===window.top && location.origin==='https://tokflow.local'){window.TokFlowNative={postMessage:function(raw){try{chrome.webview.postMessage(JSON.parse(raw));}catch(e){}}};}");
            _bridge = new TokFlowNativeBridge(ReturnToTokFlow, () => _cadastros.ToList(), SaveCadastro);
            Radar.CoreWebView2.WebMessageReceived += Radar_WebMessageReceived;
            Radar.CoreWebView2.NavigationStarting += (_, e) =>
            {
                if (IsRadar(e.Uri)) return;
                e.Cancel = true;
                if (Uri.TryCreate(e.Uri, UriKind.Absolute, out var uri) && IsTikTok(uri)) OpenTikTok(uri);
            };
            Radar.CoreWebView2.NewWindowRequested += (_, e) =>
            {
                e.Handled = true;
                if (Uri.TryCreate(e.Uri, UriKind.Absolute, out var uri) && IsTikTok(uri)) OpenTikTok(uri);
            };
            Browser.CoreWebView2.NewWindowRequested += (_, e) =>
            {
                e.Handled = true;
                if (Uri.TryCreate(e.Uri, UriKind.Absolute, out var uri) && IsTikTok(uri)) OpenTikTok(uri);
                else StatusText.Text = "Janela externa não permitida.";
            };
            Browser.CoreWebView2.Settings.AreDefaultContextMenusEnabled = true;
            Browser.CoreWebView2.Settings.IsStatusBarEnabled = false;
            Radar.CoreWebView2.Navigate(RadarUrl);
            StatusText.Text = "Radar pronto. Pesquise no TikTok.";
        }
        catch (Exception ex)
        {
            StatusText.Text = $"WebView2 indisponível: {ex.Message}";
        }
    }

    private void OpenTikTok(Uri uri)
    {
        if (!IsTikTok(uri) || Browser.CoreWebView2 is null) return;
        Radar.Visibility = Visibility.Collapsed;
        Browser.Visibility = Visibility.Visible;
        CandidateButton.IsEnabled = false;
        Browser.CoreWebView2.Navigate(uri.AbsoluteUri);
    }

    private void Back_Click(object sender, RoutedEventArgs e) { if (Browser.Visibility == Visibility.Visible && Browser.CanGoBack) Browser.GoBack(); }
    private void TokFlow_Click(object sender, RoutedEventArgs e) => ReturnToTokFlow();
    private void ReturnToTokFlow() => Dispatcher.Invoke(() =>
    {
        Browser.Visibility = Visibility.Collapsed;
        Radar.Visibility = Visibility.Visible;
        CandidateButton.IsEnabled = false;
        BackButton.IsEnabled = false;
        StatusText.Text = "Radar pronto. Sua pesquisa continua no aplicativo.";
    });

    private async void Candidate_Click(object sender, RoutedEventArgs e)
    {
        var source = Browser.Source;
        if (Radar.CoreWebView2 is null || !IsContent(source) || !IsRadar(Radar.Source?.AbsoluteUri ?? "")) return;
        try
        {
            // Only a user-selected URL is transferred, never cookies, DOM contents or account data.
            var detail = JsonSerializer.Serialize(new { url = source!.AbsoluteUri });
            var result = await Radar.CoreWebView2.ExecuteScriptAsync(
                $"window.TokFlowAddCandidate ? window.TokFlowAddCandidate({detail}) : false");
            ReturnToTokFlow();
            StatusText.Text = result == "true" ? "Som candidato guardado no Radar." : "Não foi possível guardar: link repetido, inválido ou armazenamento indisponível.";
        }
        catch (Exception ex) { StatusText.Text = $"Falha ao guardar candidato: {ex.Message}"; }
    }

    private void Register_Click(object sender, RoutedEventArgs e)
    {
        var dialog = new CadastroWindow(_cadastros.Count);
        if (dialog.ShowDialog() == true && dialog.Result is not null)
        {
            bool saved = SaveCadastro(dialog.Result);
            StatusText.Text = saved ? $"Cadastro salvo. Total: {_cadastros.Count}/60" : "Cadastro já existente.";
        }
    }

    private bool SaveCadastro(Cadastro cadastro)
    {
        if (_cadastros.Any(x => string.Equals(x.Usuario, cadastro.Usuario, StringComparison.OrdinalIgnoreCase))) return false;
        _cadastros.Add(cadastro with { CriadoEm = cadastro.CriadoEm == default ? DateTime.Now : cadastro.CriadoEm });
        return true;
    }

    private void Browser_NavigationStarting(object? sender, CoreWebView2NavigationStartingEventArgs e)
    {
        CandidateButton.IsEnabled = false;
        if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out var uri) || !IsTikTok(uri))
        {
            e.Cancel = true;
            StatusText.Text = "Navegação fora do TikTok bloqueada.";
            return;
        }
        StatusText.Text = "Carregando TikTok…";
    }

    private void Browser_NavigationCompleted(object? sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        BackButton.IsEnabled = Browser.Visibility == Visibility.Visible && Browser.CanGoBack;
        CandidateButton.IsEnabled = Browser.Visibility == Visibility.Visible && e.IsSuccess && IsContent(Browser.Source);
        StatusText.Text = e.IsSuccess ? "TikTok carregado." : $"Falha ao carregar: {e.WebErrorStatus}";
    }

    private async void Radar_WebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!IsRadar(e.Source) || Radar.CoreWebView2 is null) return;
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return;
            if (root.TryGetProperty("action", out var action) && action.ValueKind == JsonValueKind.String && action.GetString() == "openTikTok")
            {
                if (root.TryGetProperty("url", out var raw) && raw.ValueKind == JsonValueKind.String
                    && Uri.TryCreate(raw.GetString(), UriKind.Absolute, out var uri) && IsTikTok(uri))
                    OpenTikTok(uri);
                else StatusText.Text = "Link TikTok inválido.";
                return;
            }
        }
        catch (JsonException) { StatusText.Text = "Comando inválido."; return; }
        if (_bridge is not null) await _bridge.HandleAsync(e, Radar.CoreWebView2);
    }
}
