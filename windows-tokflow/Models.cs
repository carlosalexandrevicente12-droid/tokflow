using System.Text.Json.Serialization;

namespace TokFlow.Windows;

public sealed record Cadastro(
    string Nome,
    string Usuario,
    string Url,
    string Categoria,
    string Observacao,
    DateTime CriadoEm);

public sealed record NativeRequest(
    [property: JsonPropertyName("type")] string Type,
    [property: JsonPropertyName("payload")] object? Payload);
