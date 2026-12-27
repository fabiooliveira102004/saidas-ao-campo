using System.Globalization;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Saidas.Api.Contas;
using Saidas.Api.Dados;

namespace Saidas.Api.Registos;

/// <summary>
/// As partes nas reuniões, como as vê quem as faz. Cada um aceita ou diz que não pode, e nesse caso entra logo a pessoa
/// seguinte da lista que a app deixou pronta quando se publicou.
/// </summary>
internal static partial class Meu
{
    private sealed record UmNome(string? D, string? T);
    private sealed record UmaParte(string Id, string Papel, string? Titulo, int? Minutos, string? Nota, string? Onde, UmNome? Quem, UmNome? Com);
    private sealed record UmEncontro(string Id, string Semana, string Tipo, string? Leitura, string[] Canticos, string Data, string Hora, string Local, UmaParte[] Partes);

    /// <summary>
    /// As reuniões publicadas, da semana passada para a frente. Vai o que se põe no quadro de anúncios. Quem recusou, quem
    /// é suplente e quem se pediu para evitar nunca saem daqui.
    /// </summary>
    private static UmEncontro[] Encontros(IEnumerable<(string Id, JsonNode Dados)> todos, TimeProvider relogio, string? soDe)
    {
        // Quem não vê o programa das reuniões recebe só as partes em que está, com o nome de quem a faz com ele.
        IEnumerable<JsonObject> DeQuemVe(JsonNode x) => AsPartes(x).Where(p => soDe is null || E(p["quem"], soDe) || E(p["com"], soDe));
        var desde = relogio.GetUtcNow().AddDays(-8).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        return [.. todos.Where(x => string.CompareOrdinal(Texto(x.Dados["publicado"]?["data"]) ?? "", desde) >= 0).Select(x => new UmEncontro(
            x.Id, Texto(x.Dados["semana"]) ?? "", Texto(x.Dados["tipo"]) ?? "", soDe is null ? Texto(x.Dados["leitura"]) : null,
            [.. (soDe is null ? x.Dados["canticos"] as JsonArray ?? [] : []).Select(Texto).OfType<string>()],
            Texto(x.Dados["publicado"]!["data"])!, Texto(x.Dados["publicado"]!["hora"]) ?? "", Texto(x.Dados["publicado"]!["local"]) ?? "",
            [.. DeQuemVe(x.Dados).Select(p => new UmaParte(Texto(p["id"]) ?? "", Texto(p["papel"]) ?? "", Texto(p["titulo"]), p["minutos"] is JsonValue v && v.TryGetValue<int>(out var m) ? m : null, Texto(p["nota"]), Texto(p["onde"]), QuemE(p["quem"]), QuemE(p["com"])))])).Where(x => soDe is null || x.Partes.Length > 0).OrderBy(x => x.Data, StringComparer.Ordinal)];
    }
    private static UmNome? QuemE(JsonNode? n) => n is JsonObject o ? new(Texto(o["d"]), Texto(o["t"])) : null;
    private static IEnumerable<JsonObject> AsPartes(JsonNode encontro) => (encontro["partes"] as JsonArray ?? []).OfType<JsonObject>();
    private static string Lado(int lado) => lado == 1 ? "com" : "quem";
    private static readonly int[] Lados = [0, 1];

    private static async Task<object> Designado(PedidoDesignacao p, HttpContext c, BaseDados bd, TimeProvider relogio)
    {
        var eu = c.Eu();
        var minha = eu.Conta.PessoaId;
        var id = $"{p.Encontro}-{p.Parte}-{p.Lado}-{minha}";
        if (!Sincronizar.IdValido(p.Encontro) || !Sincronizar.IdValido(p.Parte) || p.Pode is null || p.Lado is < 0 or > 1 || !Sincronizar.IdValido(id)) throw new Recusa(400, "Pedido inválido.");
        var ficou = false;
        await Escrever(bd, eu, relogio, async (por) =>
        {
            // A congregação está presa, por isso duas pessoas a recusar ao mesmo tempo nunca chamam a mesma.
            var r = await bd.Registos.SingleOrDefaultAsync(x => x.CongregacaoId == eu.Congregacao && x.Tipo == "encontro" && x.Id == p.Encontro && x.Dados != null);
            var encontro = r is null ? null : JsonNode.Parse(r.Dados!) as JsonObject;
            var data = Texto(encontro?["publicado"]?["data"]);
            var parte = encontro is null || data is null ? null : AsPartes(encontro).FirstOrDefault(x => Texto(x["id"]) == p.Parte);
            if (parte is null) throw new Recusa(404, "Esta parte já não está em teu nome.");
            if (string.CompareOrdinal(data, relogio.GetUtcNow().AddDays(-1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)) < 0) throw new Recusa(409, "Esta reunião já passou.");

            var respostas = await bd.Registos.Where(x => x.CongregacaoId == eu.Congregacao && x.Tipo == "aceite" && x.Id.StartsWith(p.Encontro + "-")).ToListAsync();
            var antes = respostas.FirstOrDefault(x => x.Id == id);
            var recusei = antes?.Dados is { } a && (bool?)JsonNode.Parse(a)!["pode"] == false;
            var lugar = parte[Lado(p.Lado)] as JsonObject;
            var eMeu = E(lugar, minha);
            // Quem tinha recusado e afinal pode volta ao lugar, se ainda ninguém lá estiver.
            var vago = lugar is not null && Texto(lugar["d"]) is null && string.IsNullOrWhiteSpace(Texto(lugar["t"]));
            if (!eMeu && !(recusei && p.Pode == true && vago)) throw recusei && p.Pode == true ? new Recusa(409, "Já entrou outra pessoa nesta parte. Fala com quem faz as designações.") : new Recusa(404, "Esta parte já não está em teu nome.");

            if (antes is null) { antes = new Registo { CongregacaoId = eu.Congregacao, Tipo = "aceite", Id = id }; bd.Add(antes); }
            por(antes, new JsonObject { ["encontro"] = p.Encontro, ["parte"] = p.Parte, ["lado"] = p.Lado, ["pessoa"] = minha, ["pode"] = p.Pode, ["data"] = data });
            if (p.Pode == true)
            {
                if (!eMeu) { parte[Lado(p.Lado)] = new JsonObject { ["d"] = minha }; por(r!, encontro!); }
                return;
            }
            var recusaram = respostas.Where(x => x.Dados is not null).Select(x => JsonNode.Parse(x.Dados!)!).Where(x => (bool?)x["pode"] == false && Texto(x["data"]) == data).Select(x => Texto(x["pessoa"])).OfType<string>().Append(minha).ToHashSet();
            var entra = await QuemEntra(bd, eu, encontro!, parte, p.Lado, data!, recusaram);
            parte[Lado(p.Lado)] = entra is null ? [] : new JsonObject { ["d"] = entra, ["a"] = 1 };
            ficou = entra is not null;
            por(r!, encontro!);
        });
        return new { bem = true, entrou = ficou };
    }

    /// <summary>
    /// A primeira pessoa da lista que ainda serve. A lista foi feita ao publicar, e desde então alguém pode ter ficado
    /// ausente ou inativo, entrado noutra parte ou recebido uma indicação dos anciãos. Aqui conta sempre o que está guardado agora.
    /// </summary>
    private static async Task<string?> QuemEntra(BaseDados bd, Eu eu, JsonObject encontro, JsonObject parte, int lado, string data, HashSet<string> recusaram)
    {
        var lista = ((parte["suplentes"] as JsonArray)?.ElementAtOrDefault(lado) as JsonArray ?? []).Select(Texto).OfType<string>().ToArray();
        if (lista.Length == 0) return null;
        var papel = Acessos.PapelDoLado(Texto(parte["papel"]) ?? "", lado);
        var par = Texto(parte[Lado(1 - lado)]?["d"]);
        // Quem já tem uma responsabilidade nesta reunião não fica com outra.
        var ocupados = AsPartes(encontro).SelectMany(x => Lados.Select(l => Texto(x[Lado(l)]?["d"]))).OfType<string>().ToHashSet();
        var guardados = await bd.Registos.AsNoTracking().Where(x => x.CongregacaoId == eu.Congregacao && x.Dados != null && ((x.Tipo == "pessoa" && lista.Contains(x.Id)) || x.Tipo == "ausencia" || x.Tipo == "limite")).ToListAsync();
        var fichas = guardados.Where(x => x.Tipo == "pessoa").ToDictionary(x => x.Id, x => JsonNode.Parse(x.Dados!)!);
        var ausentes = guardados.Where(x => x.Tipo == "ausencia").Select(x => JsonNode.Parse(x.Dados!)!).Where(x => string.CompareOrdinal(Texto(x["de"]), data) <= 0 && string.CompareOrdinal(data, Texto(x["ate"]) is { Length: > 0 } ate ? ate : Texto(x["de"])) <= 0).Select(x => Texto(x["pessoa"])).ToHashSet();
        var limites = QueValem(guardados.Where(x => x.Tipo == "limite").Select(x => x.Dados!), data);
        return lista.FirstOrDefault(q => fichas.TryGetValue(q, out var f) && !(f["ativo"] is JsonValue v && v.TryGetValue<bool>(out var ativo) && !ativo) && !Cargos(f).Contains("inativo")
            && !ocupados.Contains(q) && !recusaram.Contains(q) && !ausentes.Contains(q) && !limites.Any(l => Impede(l, papel, q, par)));
    }

    private static JsonNode[] QueValem(IEnumerable<string> limites, string data) =>
        [.. limites.Select(x => JsonNode.Parse(x)!).Where(x => Texto(x["ate"]) is not { Length: > 0 } ate || string.CompareOrdinal(ate, data) >= 0)];
    private static bool Impede(JsonNode l, string papel, string quem, string? par) => Texto(l["tipo"]) switch
    {
        "nada" => Texto(l["pessoa"]) == quem,
        "papeis" => Texto(l["pessoa"]) == quem && (l["papeis"] as JsonArray ?? []).Any(x => Texto(x) == papel),
        "par" => par is not null && ((Texto(l["pessoa"]) == quem && Texto(l["com"]) == par) || (Texto(l["pessoa"]) == par && Texto(l["com"]) == quem)),
        _ => false,
    };

    /// <summary>
    /// Quem faz as designações pode não ser ancião, e então não recebe o que os anciãos escreveram. A app dele pergunta
    /// pelos nomes que está prestes a pôr, e daqui sai só quais saltar. Nunca a razão, nem quem a escreveu.
    /// </summary>
    private static async Task<object> Saltar(PedidoSaltar p, HttpContext c, BaseDados bd)
    {
        var eu = c.Eu();
        eu.Exigir(Acessos.Designacoes);
        if (p.Data is not { Length: 10 } data || p.Nomes is not { Length: <= 400 } nomes || nomes.Any(n => n is null || !Sincronizar.IdValido(n.Pessoa) || string.IsNullOrEmpty(n.Papel))) throw new Recusa(400, "Pedido inválido.");
        var limites = QueValem(await bd.Registos.AsNoTracking().Where(x => x.CongregacaoId == eu.Congregacao && x.Tipo == "limite" && x.Dados != null).Select(x => x.Dados!).ToListAsync(), data);
        return new { saltar = Enumerable.Range(0, nomes.Length).Where(i => limites.Any(l => Impede(l, nomes[i].Papel!, nomes[i].Pessoa!, nomes[i].Com))) };
    }
    private sealed record NomeAPor(string? Papel, string? Pessoa, string? Com);
    private sealed record PedidoSaltar(string? Data, NomeAPor[]? Nomes);
}
