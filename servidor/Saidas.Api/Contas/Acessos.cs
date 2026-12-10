using System.Text.Json;

namespace Saidas.Api.Contas;

/// <summary>
/// O que uma conta pode fazer. Cada acesso é uma claim do Identity do tipo "pode". O cargo da pessoa só serve para a app
/// sugerir os acessos. Quem gere as contas é que os dá, para ninguém ganhar poderes só por lhe mudarem o cargo.
/// A lista está em acessos.json, na raiz, e é a mesma que a app usa. Uma área nova junta-se lá e mais nada muda aqui.
/// </summary>
public static class Acessos
{
    public const string Claim = "pode";
    public const string Programa = "programa", Pessoas = "pessoas", Contas = "contas";

    private sealed record Regra(string[] Ler, string[] Escrever);
    private sealed record Ficheiro(Dictionary<string, JsonElement> Acessos, Dictionary<string, Regra> Registos);

    private static readonly Ficheiro Lido = Ler();
    public static string[] Todos { get; } = [.. Lido.Acessos.Keys];

    private static Ficheiro Ler()
    {
        using var f = typeof(Acessos).Assembly.GetManifestResourceStream("acessos.json") ?? throw new InvalidOperationException("Falta o acessos.json.");
        var lido = JsonSerializer.Deserialize<Ficheiro>(f, JsonSerializerOptions.Web)!;
        // Um nome mal escrito fechava ou abria uma porta sem ninguém dar por isso. Assim o servidor nem arranca.
        foreach (var (tipo, r) in lido.Registos)
            if (tipo.Length > 20 || r.Escrever.Length == 0 || r.Ler.Concat(r.Escrever).Any(a => !lido.Acessos.ContainsKey(a)) || r.Escrever.Except(r.Ler).Any())
                throw new InvalidOperationException($"O registo {tipo} está mal no acessos.json.");
        return lido;
    }

    public static bool Existe(string tipo) => Lido.Registos.ContainsKey(tipo);
    public static bool PodeEscrever(string tipo, IReadOnlyCollection<string> pode) => Lido.Registos.TryGetValue(tipo, out var r) && r.Escrever.Any(pode.Contains);
    public static string[] QuePodeLer(IReadOnlyCollection<string> pode) => [.. Lido.Registos.Where(t => t.Value.Ler.Any(pode.Contains)).Select(t => t.Key)];
}
