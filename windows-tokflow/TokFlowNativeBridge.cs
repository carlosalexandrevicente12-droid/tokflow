using System.Text.Json;
using Microsoft.Web.WebView2.Core;

namespace TokFlow.Windows;

/// Ponte única entre a página hospedada e o shell WPF. A página nunca recebe acesso
/// a APIs .NET: somente mensagens tipadas e respostas JSON são expostas.
public sealed class TokFlowNativeBridge
{
    private readonly Action _returnToTokFlow;
    private readonly Func<IReadOnlyList<Cadastro>> _getCadastros;
    private readonly Func<Cadastro, bool> _saveCadastro;

    public TokFlowNativeBridge(Action returnToTokFlow,
        Func<IReadOnlyList<Cadastro>> getCadastros,
        Func<Cadastro, bool> saveCadastro)
    {
        _returnToTokFlow = returnToTokFlow;
        _getCadastros = getCadastros;
        _saveCadastro = saveCadastro;
    }

    public async Task HandleAsync(CoreWebView2WebMessageReceivedEventArgs args, CoreWebView2 webView)
    {
        NativeRequest? request;
        try { request = JsonSerializer.Deserialize<NativeRequest>(args.WebMessageAsJson); }
        catch (JsonException) { await ReplyAsync(webView, "error", "Mensagem inválida."); return; }
        if (request is null) return;

        switch (request.Type)
        {
            case "returnToTokFlow":
                _returnToTokFlow();
                await ReplyAsync(webView, "returned", new { ok = true });
                break;
            case "listCadastros":
                await ReplyAsync(webView, "cadastros", _getCadastros());
                break;
            case "saveCadastro":
                var cadastro = request.Payload is JsonElement json
                    ? json.Deserialize<Cadastro>() : null;
                if (cadastro is null || string.IsNullOrWhiteSpace(cadastro.Nome) ||
                    string.IsNullOrWhiteSpace(cadastro.Usuario))
                {
                    await ReplyAsync(webView, "error", "Nome e usuário são obrigatórios.");
                    break;
                }
                var saved = _saveCadastro(cadastro);
                await ReplyAsync(webView, saved ? "saved" : "error",
                    saved ? new { ok = true } : "Não foi possível salvar.");
                break;
            default:
                await ReplyAsync(webView, "error", "Tipo de mensagem não suportado.");
                break;
        }
    }

    private static Task ReplyAsync(CoreWebView2 webView, string type, object payload)
    {
        var message = JsonSerializer.Serialize(new { type, payload });
        webView.PostWebMessageAsJson(message);
        return Task.CompletedTask;
    }
}
