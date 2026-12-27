using System.Text.Json;
using System.Text.Json.Nodes;

namespace Saidas.Api.Contas;

/// <summary>
/// O que uma conta pode fazer. Cada acesso é uma claim do Identity do tipo "pode". O cargo da pessoa só serve para a app
/// sugerir os acessos. Quem gere as contas é que os dá, para ninguém ganhar poderes só por lhe mudarem o cargo.
/// A lista está em acessos.json, na raiz, e é a mesma que a app usa. Uma área nova junta-se lá e mais nada muda aqui.
/// </summary>
public static class Acessos
{
    public const string Claim = "pode";
    public const string Programa = "programa", Pessoas = "pessoas", Designacoes = "designacoes", Contas = "contas";
    /// <summary>Não é uma claim e ninguém o pode dar a uma conta. Têm-no os anciãos, pela nomeação que está na ficha, e quem administra as contas.</summary>
    public const string Anciao = "anciao";

    /// <summary>SoNome é de quem precisa de saber que a pessoa existe e mais nada. Campos são os que não chegam a todos os que leem o registo.</summary>
    private sealed record Regra(string[] Ler, string[] Escrever, string[]? SoNome, Dictionary<string, string[]>? Campos);
    private sealed record Partes(Dictionary<string, string> Segundos);
    private sealed record Vista(string Nome, string[] De);
    private sealed record Ficheiro(int Formato, Dictionary<string, Vista> Vistas, Dictionary<string, JsonElement> Acessos, Dictionary<string, JsonElement> Nomeados, Partes Partes, Dictionary<string, Regra> Registos);

    private static readonly Ficheiro Lido = Ler();
    public static string[] Todos { get; } = [.. Lido.Acessos.Keys];
    /// <summary>O que se pode mostrar ou esconder a cada cargo a quem não trata de nada. O que é da própria pessoa não está aqui, porque o vê sempre.</summary>
    public static string[] Vistas { get; } = [.. Lido.Vistas.Keys];
    /// <summary>O que um cargo vê enquanto ninguém disser outra coisa.</summary>
    public static IEnumerable<string> VistasDeCostume(string cargo) => Lido.Vistas.Where(v => v.Value.De.Contains(cargo)).Select(v => v.Key);
    /// <summary>Sobe quando os registos ganham campos ou tipos. Uma app de antes não os conhece, e ao gravar deitava-os fora.</summary>
    public static int Formato => Lido.Formato;
    /// <summary>O leitor de um estudo é um papel à parte. O ajudante de uma demonstração não.</summary>
    public static string PapelDoLado(string papel, int lado) => lado == 1 && Lido.Partes.Segundos.TryGetValue(papel, out var leitor) ? leitor : papel;

    private static Ficheiro Ler()
    {
        using var f = typeof(Acessos).Assembly.GetManifestResourceStream("acessos.json") ?? throw new InvalidOperationException("Falta o acessos.json.");
        var lido = JsonSerializer.Deserialize<Ficheiro>(f, JsonSerializerOptions.Web)!;
        // Um nome mal escrito fechava ou abria uma porta sem ninguém dar por isso. Assim o servidor nem arranca.
        foreach (var (tipo, r) in lido.Registos)
            if (tipo.Length > 20 || r.Escrever.Length == 0 || r.Ler.Concat(r.Escrever).Concat(r.SoNome ?? []).Concat(r.Campos?.Values.SelectMany(c => c) ?? []).Any(a => !lido.Acessos.ContainsKey(a) && !lido.Nomeados.ContainsKey(a)) || r.Escrever.Except(r.Ler).Any()
                // Quem escreve tem de ver tudo, senão ao gravar apagava o que não vê.
                || r.Campos?.Values.Any(c => r.Escrever.Except(c).Any()) is true)
                throw new InvalidOperationException($"O registo {tipo} está mal no acessos.json.");
        return lido;
    }

    public static bool Existe(string tipo) => Lido.Registos.ContainsKey(tipo);
    public static bool PodeEscrever(string tipo, IReadOnlyCollection<string> pode) => Lido.Registos.TryGetValue(tipo, out var r) && r.Escrever.Any(pode.Contains);
    public static string[] QuePodeLer(IReadOnlyCollection<string> pode) => [.. Lido.Registos.Where(t => t.Value.Ler.Any(pode.Contains) || SoNome(t.Value, pode)).Select(t => t.Key)];

    private static bool SoNome(Regra r, IReadOnlyCollection<string> pode) => r.SoNome is { } s && s.Any(pode.Contains) && !r.Ler.Any(pode.Contains);

    /// <summary>O registo como esta conta o pode ver. Quem só administra as contas recebe o nome e nem sabe que falta o resto. Quem trata só dos territórios não recebe os telefones.</summary>
    public static JsonNode? Mostrar(string tipo, string? dados, IReadOnlyCollection<string> pode)
    {
        if (dados is null) return null;
        var n = JsonNode.Parse(dados);
        var r = Lido.Registos[tipo];
        if (SoNome(r, pode)) return new JsonObject { ["nome"] = (n as JsonObject)?["nome"]?.DeepClone() };
        if (n is JsonObject o) foreach (var (campo, quem) in r.Campos ?? []) if (!quem.Any(pode.Contains)) o.Remove(campo);
        return n;
    }
}
