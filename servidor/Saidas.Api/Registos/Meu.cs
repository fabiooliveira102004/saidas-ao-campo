using System.Globalization;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Saidas.Api.Contas;
using Saidas.Api.Dados;

namespace Saidas.Api.Registos;

public sealed record PedidoAusencias(PedidoAusencia[]? Ausencias, string[]? Conhecidas);
public sealed record PedidoAusencia(string? Id, string? De, string? Ate);
public sealed record PedidoResposta(string? Mes, string? Saida, int Indice, bool? Pode);

/// <summary>
/// O que qualquer pessoa com conta vê. Só os programas já publicados, com os nomes que lá estão, e as coisas dela.
/// Ausências, emails e cargos dos outros nunca saem daqui.
/// </summary>
internal static class Meu
{
    public static void Mapear(RouteGroupBuilder api)
    {
        var dentro = api.MapGroup("/meu").AddEndpointFilter<ComSessao>();
        // Uma pessoa a escrever as suas datas nunca chega a isto.
        dentro.MapGet("", Ver);
        dentro.MapPut("/ausencias", GuardarAusencias).RequireRateLimiting("meu");
        dentro.MapPut("/resposta", Responder).RequireRateLimiting("meu");
    }

    private static async Task<object> Ver(HttpContext c, BaseDados bd, TimeProvider relogio)
    {
        var eu = c.Eu();
        var eMeu = eu.Conta.PessoaId;
        var registos = await bd.Registos.AsNoTracking().Where(r => r.CongregacaoId == eu.Congregacao && r.Dados != null && (r.Tipo == "mes" || r.Tipo == "pessoa" || (r.Tipo == "geral" && r.Id == "folha") || r.Tipo == "ausencia" || r.Tipo == "resposta" || r.Tipo == "escala" || r.Tipo == "turno")).ToListAsync();
        var lidos = registos.ToLookup(r => r.Tipo, r => (r.Id, Dados: JsonNode.Parse(r.Dados!)!));
        var meses = lidos["mes"].Where(m => m.Dados["publicado"]?["dias"] is JsonArray).Select(m => new { chave = m.Id, quando = Texto(m.Dados["publicado"]!["quando"]), desde = Texto(m.Dados["publicado"]!["desde"]), dias = m.Dados["publicado"]!["dias"] }).OrderBy(m => m.chave, StringComparer.Ordinal).ToList();
        var usados = new HashSet<string> { eMeu };
        foreach (var m in meses)
            foreach (var n in Nomes(m.dias!)) if (Texto(n["d"]) is { } d) usados.Add(d);
        // Um dia de folga, porque o relógio do servidor pode estar noutro fuso.
        var desde = relogio.GetUtcNow().AddDays(-1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        return new
        {
            pessoa = eMeu,
            folha = lidos["geral"].Select(x => x.Dados).FirstOrDefault(),
            meses,
            pessoas = lidos["pessoa"].Where(p => usados.Contains(p.Id)).Select(p => new { id = p.Id, nome = Texto(p.Dados["nome"]) ?? "", curto = Texto(p.Dados["curto"]) }),
            ausencias = lidos["ausencia"].Where(a => Texto(a.Dados["pessoa"]) == eMeu).Select(a => new { id = a.Id, de = Texto(a.Dados["de"]), ate = Texto(a.Dados["ate"]) }),
            respostas = lidos["resposta"].Where(a => Texto(a.Dados["pessoa"]) == eMeu).Select(a => new { saida = Texto(a.Dados["saida"]), indice = (int?)a.Dados["indice"], pode = (bool?)a.Dados["pode"], data = Texto(a.Dados["data"]), hora = Texto(a.Dados["hora"]) }),
            tambem = lidos["escala"].SelectMany(x => DaEscala(x.Dados, eMeu)).Concat(lidos["turno"].SelectMany(x => DoTurno(x.Dados, eMeu))).Where(x => string.CompareOrdinal(x.Data, desde) >= 0).OrderBy(x => x.Data, StringComparer.Ordinal).Take(40),
        };
    }

    /// <summary>Outra coisa em que a pessoa está marcada. Nunca diz quem mais lá está.</summary>
    private sealed record Marcada(string Data, string Nome, string Onde);
    private static bool E(JsonNode? n, string pessoa) => n is JsonObject o && Texto(o["d"]) == pessoa;

    private static IEnumerable<Marcada> DaEscala(JsonNode escala, string pessoa)
    {
        var lugares = escala["lugares"] as JsonArray ?? [];
        foreach (var (data, nomes) in escala["feita"] as JsonObject ?? [])
            if (nomes is JsonArray l)
                for (var i = 0; i < Math.Min(l.Count, lugares.Count); i++)
                    if (E(l[i], pessoa)) yield return new(data, Texto(escala["nome"]) ?? "", Texto(lugares[i]) ?? "");
    }

    private static IEnumerable<Marcada> DoTurno(JsonNode turno, string pessoa)
    {
        if (Texto(turno["data"]) is { } data && turno["nomes"] is JsonArray l && l.Any(n => E(n, pessoa)))
            yield return new(data, "Testemunho público", string.Join(", ", new[] { $"das {Texto(turno["de"])} às {Texto(turno["ate"])}", Texto(turno["local"]) }.Where(t => !string.IsNullOrEmpty(t))));
    }

    private static string? Texto(JsonNode? n) => n is JsonValue v && v.TryGetValue<string>(out var t) ? t : null;
    private static IEnumerable<JsonNode> Saidas(JsonNode dias) => dias.AsArray().OfType<JsonObject>().SelectMany(d => (d["saidas"] as JsonArray)?.OfType<JsonObject>() ?? []);
    private static IEnumerable<JsonNode> Nomes(JsonNode dias) => Saidas(dias).SelectMany(s => (s["nomes"] as JsonArray)?.OfType<JsonObject>() ?? []);
    private static bool EData(string? t) => DateOnly.TryParseExact(t, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);

    private static async Task<object> GuardarAusencias(PedidoAusencias p, HttpContext c, BaseDados bd, TimeProvider relogio)
    {
        var eu = c.Eu();
        var novas = p.Ausencias ?? [];
        if (novas.Length > 60 || novas.Any(a => !Sincronizar.IdValido(a.Id) || !EData(a.De) || !EData(a.Ate) || string.CompareOrdinal(a.De, a.Ate) > 0) || novas.DistinctBy(a => a.Id).Count() != novas.Length) throw new Recusa(400, "Há uma data que não está certa.");
        await Escrever(bd, eu, relogio, async (por) =>
        {
            var todas = await bd.Registos.Where(r => r.CongregacaoId == eu.Congregacao && r.Tipo == "ausencia").ToListAsync();
            var minhas = todas.Where(r => r.Dados is not null && Texto(JsonNode.Parse(r.Dados)!["pessoa"]) == eu.Conta.PessoaId).ToDictionary(r => r.Id);
            // Só sai o que este aparelho conhecia e tirou. O que outra pessoa juntou entretanto fica.
            foreach (var r in minhas.Values.Where(r => (p.Conhecidas ?? []).Contains(r.Id) && novas.All(a => a.Id != r.Id))) por(r, null);
            foreach (var a in novas)
            {
                var r = minhas.GetValueOrDefault(a.Id!);
                // Um número que já seja de outra pessoa nunca serve para lhe mexer na ausência. Se já foi apagada, volta com as datas de agora.
                if (r is null && todas.Any(x => x.Id == a.Id && x.Dados is not null)) throw new Recusa(409, "Tenta outra vez.");
                r ??= todas.FirstOrDefault(x => x.Id == a.Id);
                if (r is null) { r = new Registo { CongregacaoId = eu.Congregacao, Tipo = "ausencia", Id = a.Id! }; bd.Add(r); }
                por(r, new JsonObject { ["pessoa"] = eu.Conta.PessoaId, ["de"] = a.De, ["ate"] = a.Ate });
            }
        });
        return new { bem = true };
    }

    private static async Task<object> Responder(PedidoResposta p, HttpContext c, BaseDados bd, TimeProvider relogio)
    {
        var eu = c.Eu();
        if (!Sincronizar.IdValido(p.Saida) || p.Pode is null || p.Indice is < 0 or > 9) throw new Recusa(400, "Pedido inválido.");
        var mes = await bd.Registos.AsNoTracking().Where(r => r.CongregacaoId == eu.Congregacao && r.Tipo == "mes" && r.Id == p.Mes && r.Dados != null).Select(r => r.Dados).SingleOrDefaultAsync();
        var dias = mes is null ? null : JsonNode.Parse(mes)?["publicado"]?["dias"];
        var dia = (dias as JsonArray)?.OfType<JsonObject>().FirstOrDefault(d => Saidas(new JsonArray(d.DeepClone())).Any(s => Texto(s["id"]) == p.Saida));
        var saida = dia is null ? null : Saidas(dias!).First(s => Texto(s["id"]) == p.Saida);
        if (saida?["nomes"] is not JsonArray nomes || p.Indice >= nomes.Count || Texto(nomes[p.Indice]?["d"]) != eu.Conta.PessoaId) throw new Recusa(404, "Esta saída já não está em teu nome.");
        var id = $"{p.Saida}-{p.Indice}-{eu.Conta.PessoaId}";
        if (!Sincronizar.IdValido(id)) throw new Recusa(400, "Pedido inválido.");
        await Escrever(bd, eu, relogio, async (por) =>
        {
            // A resposta vale só para o dia e a hora que a pessoa viu. Se a saída mudar, a app volta a perguntar.
            var r = await bd.Registos.SingleOrDefaultAsync(x => x.CongregacaoId == eu.Congregacao && x.Tipo == "resposta" && x.Id == id);
            if (r is null) { r = new Registo { CongregacaoId = eu.Congregacao, Tipo = "resposta", Id = id }; bd.Add(r); }
            por(r, new JsonObject { ["pessoa"] = eu.Conta.PessoaId, ["mes"] = p.Mes, ["saida"] = p.Saida, ["indice"] = p.Indice, ["pode"] = p.Pode, ["data"] = Texto(dia!["data"]), ["hora"] = Texto(saida["hora"]) });
        });
        return new { bem = true };
    }

    private static async Task Escrever(BaseDados bd, Eu eu, TimeProvider relogio, Func<Action<Registo, JsonObject?>, Task> f)
    {
        await using var tudo = await bd.Database.BeginTransactionAsync();
        var congregacao = await bd.Congregacoes.FromSql($"""select * from "Congregacoes" where "Id" = {eu.Congregacao} for update""").SingleAsync();
        await f((r, dados) =>
        {
            r.Dados = dados?.ToJsonString();
            r.Versao = ++congregacao.Relogio;
            r.Alterado = relogio.GetUtcNow();
            r.AlteradoPor = eu.Conta.Id;
        });
        await bd.SaveChangesAsync();
        await tudo.CommitAsync();
    }
}
