using System.Collections.ObjectModel;
using System.Text.Json;
using System.Windows;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;

namespace TokFlow.Windows;

public partial class MainWindow : Window
{
    private const string TokFlowUrl = "https://www.tiktok.com/";
    private static readonly HashSet<string> AllowedHosts = new(StringComparer.OrdinalIgnoreCase)
        { "tiktok.com", "www.tiktok.com", "m.tiktok.com", "ads.tiktok.com" };
    private readonly ObservableCollection<Cadastro> _cadastros = new();
    private TokFlowNativeBridge? _bridge;

    public MainWindow()
    {
        InitializeComponent();
        Loaded += async (_, _) => await InitializeBrowserAsync();
    }

    private async Task InitializeBrowserAsync()
    {
        try
        {
            await Browser.EnsureCoreWebView2Async();
            Browser.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(
                "window.TokFlowNative={postMessage:function(raw){try{chrome.webview.postMessage(JSON.parse(raw));}catch(e){}}};");
            _bridge = new TokFlowNativeBridge(ReturnToTokFlow, () => _cadastros.ToList(), SaveCadastro);
            Browser.CoreWebView2.Settings.AreDefaultContextMenusEnabled = true;
            Browser.CoreWebView2.Settings.IsStatusBarEnabled = false;
            Browser.CoreWebView2.Settings.AreDevToolsEnabled = true;
            Browser.CoreWebView2.Navigate(TokFlowUrl);
        }
        catch (Exception ex)
        {
            StatusText.Text = $"WebView2 indisponível: {ex.Message}";
        }
    }

    private void Back_Click(object sender, RoutedEventArgs e) { if (Browser.CanGoBack) Browser.GoBack(); }
    private void TokFlow_Click(object sender, RoutedEventArgs e) => ReturnToTokFlow();
    private void ReturnToTokFlow() => Dispatcher.Invoke(() => Browser.CoreWebView2?.Navigate(TokFlowUrl));

    private void Register_Click(object sender, RoutedEventArgs e)
    {
        var dialog = new CadastroWindow(_cadastros.Count);
        if (dialog.ShowDialog() == true && dialog.Result is not null)
        {
            SaveCadastro(dialog.Result);
            StatusText.Text = $"Cadastro salvo. Total: {_cadastros.Count}/60";
        }
    }

    private bool SaveCadastro(Cadastro cadastro)
    {
        if (_cadastros.Any(x => string.Equals(x.Usuario, cadastro.Usuario, StringComparison.OrdinalIgnoreCase))) return false;
        _cadastros.Add(cadastro with { CriadoEm = cadastro.CriadoEm == default ? DateTime.Now : cadastro.CriadoEm });
        return true;
    }

    private void Browser_NavigationStarting(object? sender, CoreWebView2NavigationStartingEventArgs e) => StatusText.Text = "Carregando TikTok…";
    private void Browser_NavigationCompleted(object? sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        BackButton.IsEnabled = Browser.CanGoBack;
        StatusText.Text = e.IsSuccess ? "TikTok pronto · TokFlowNative ativo" : $"Falha ao carregar: {e.WebErrorStatus}";
    }

    private async void Browser_WebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var root = doc.RootElement;
            if (root.TryGetProperty("action", out var action) && action.GetString() == "openTikTok"
                && root.TryGetProperty("url", out var raw) && Uri.TryCreate(raw.GetString(), UriKind.Absolute, out var uri)
                && uri.Scheme == Uri.UriSchemeHttps && uri.Port == -1 && uri.Host is not null && AllowedHosts.Contains(uri.Host))
            {
                Browser.CoreWebView2.Navigate(uri.ToString());
                StatusText.Text = "TikTok aberto dentro do TokFlow.";
                return;
            }
        }
        catch (JsonException) { StatusText.Text = "Comando inválido."; return; }
        if (_bridge is not null) await _bridge.HandleAsync(e, Browser.CoreWebView2);
    }
}
