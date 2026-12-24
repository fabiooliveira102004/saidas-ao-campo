using System.Globalization;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Saidas.Api.Contas;
using Saidas.Api.Dados;

namespace Saidas.Api.Registos;

public sealed record PedidoAusencias(PedidoAusencia[]? Ausencias, string[]? Conhecidas);
public sealed record PedidoAusencia(string? Id, string? De, string? Ate);
public sealed record PedidoLembrete(string? Id, string? Mes);
public sealed record PedidoResposta(string? Mes, string? Saida, int Indice, bool? Pode);

public sealed record PedidoDesignacao(string? Encontro, string? Parte, int Lado, bool? Pode);

/// <summary>
/// O que qualquer pessoa com conta vê. Só os programas já publicados, com os nomes que lá estão, e as coisas dela.
/// Ausências, emails e cargos dos outros nunca saem daqui.
/// </summary>
internal static partial class Meu
{
    public static void Mapear(RouteGroupBuilder api)
    {
        var dentro = api.MapGroup("/meu").AddEndpointFilter<ComSessao>();
        // Uma pessoa a escrever as suas datas nunca chega a isto.
        dentro.MapGet("", Ver);
        dentro.MapGet("/foto/{id}/{i:int}", Foto);
        dentro.MapPut("/ausencias", GuardarAusencias).RequireRateLimiting("meu");
        dentro.MapPut("/resposta", Responder).RequireRateLimiting("meu");
        dentro.MapPut("/designacao", Designado).RequireRateLimiting("meu");
        dentro.MapPut("/lembrete", Tratado).RequireRateLimiting("meu");
        api.MapGroup("/designacoes").AddEndpointFilter<ComSessao>().MapPost("/saltar", Saltar).RequireRateLimiting("designar");
    }

    private static async Task<object> Ver(HttpContext c, BaseDados bd, TimeProvider relogio)
    {
        var eu = c.Eu();
        var eMeu = eu.Conta.PessoaId;
        var registos = await bd.Registos.AsNoTracking().Where(r => r.CongregacaoId == eu.Congregacao && r.Dados != null && (r.Tipo == "mes" || r.Tipo == "pessoa" || (r.Tipo == "geral" && (r.Id == "folha" || r.Id == "opcoes")) || r.Tipo == "ausencia" || r.Tipo == "resposta" || r.Tipo == "escala" || r.Tipo == "turno" || r.Tipo == "local" || r.Tipo == "tarefa" || r.Tipo == "territorio" || r.Tipo == "grupo" || r.Tipo == "evento" || r.Tipo == "encontro" || (r.Tipo == "aceite" && r.Id.EndsWith("-" + eMeu)))).ToListAsync();
        var lidos = registos.ToLookup(r => r.Tipo, r => (r.Id, r.Versao, Dados: JsonNode.Parse(r.Dados!)!));
        var recente = Recente(relogio);
        var meses = lidos["mes"].Where(m => string.CompareOrdinal(m.Id, recente) >= 0 && m.Dados["publicado"]?["dias"] is JsonArray).Select(m => new { chave = m.Id, quando = Texto(m.Dados["publicado"]!["quando"]), desde = Texto(m.Dados["publicado"]!["desde"]), dias = m.Dados["publicado"]!["dias"] }).OrderBy(m => m.chave, StringComparer.Ordinal).ToList();
        var usados = new HashSet<string> { eMeu };
        foreach (var m in meses)
            foreach (var n in Nomes(m.dias!)) if (Texto(n["d"]) is { } d) usados.Add(d);
        var encontros = Encontros(lidos["encontro"].Select(x => (x.Id, x.Dados)), relogio);
        foreach (var n in encontros.SelectMany(x => x.Partes).SelectMany(p => new[] { p.Quem, p.Com })) if (n?.D is { } d) usados.Add(d);
        // Só os sítios que estão num programa publicado. Alguns são casas de pessoas.
        var sitios = Sitios(meses.Select(m => m.dias));
        var osMeusCargos = Cargos(lidos["pessoa"].Where(p => p.Id == eMeu).Select(p => p.Dados).FirstOrDefault());
        // Um dia de folga, porque o relógio do servidor pode estar noutro fuso.
        var desde = relogio.GetUtcNow().AddDays(-1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        return new
        {
            pessoa = eMeu,
            folha = lidos["geral"].Where(x => x.Id == "folha").Select(x => x.Dados).FirstOrDefault(),
            // O que a congregação tem marcado é de todos. O que falta preparar é só de quem organiza.
            eventos = lidos["evento"].Where(v => string.CompareOrdinal(Texto(v.Dados["ate"]) ?? "", recente) >= 0).Select(v => new { id = v.Id, tipo = Texto(v.Dados["tipo"]), nome = Texto(v.Dados["nome"]), de = Texto(v.Dados["de"]), ate = Texto(v.Dados["ate"]), hora = Texto(v.Dados["hora"]), local = Texto(v.Dados["local"]), semSaida = v.Dados["semSaida"], reunioes = v.Dados["reunioes"] }).OrderBy(v => v.de, StringComparer.Ordinal),
            concelho = lidos["geral"].Where(x => x.Id == "opcoes").Select(x => Texto(x.Dados["feriado"])).FirstOrDefault(),
            meses,
            pessoas = lidos["pessoa"].Where(p => usados.Contains(p.Id)).Select(p => new { id = p.Id, nome = Texto(p.Dados["nome"]) ?? "", curto = Texto(p.Dados["curto"]) }),
            ausencias = lidos["ausencia"].Where(a => Texto(a.Dados["pessoa"]) == eMeu).Select(a => new { id = a.Id, de = Texto(a.Dados["de"]), ate = Texto(a.Dados["ate"]) }),
            respostas = lidos["resposta"].Where(a => Texto(a.Dados["pessoa"]) == eMeu).Select(a => new { saida = Texto(a.Dados["saida"]), indice = (int?)a.Dados["indice"], pode = (bool?)a.Dados["pode"], data = Texto(a.Dados["data"]), hora = Texto(a.Dados["hora"]) }),
            encontros,
            aceites = lidos["aceite"].Where(a => Texto(a.Dados["pessoa"]) == eMeu).Select(a => new { encontro = Texto(a.Dados["encontro"]), parte = Texto(a.Dados["parte"]), lado = (int?)a.Dados["lado"], pode = (bool?)a.Dados["pode"], data = Texto(a.Dados["data"]) }),
            tambem = lidos["escala"].SelectMany(x => DaEscala(x.Dados, eMeu)).Concat(lidos["turno"].SelectMany(x => DoTurno(x.Dados, eMeu))).Where(x => string.CompareOrdinal(x.Data, desde) >= 0).OrderBy(x => x.Data, StringComparer.Ordinal).Take(40),
            lembretes = lidos["tarefa"].Where(t => DeQuem(t.Dados, eMeu, osMeusCargos)).Select(t => { t.Dados["id"] = t.Id; return t.Dados; }),
            territorios = lidos["territorio"].Select(t => (t.Dados, Entrega: (t.Dados["entregas"] as JsonArray ?? []).OfType<JsonObject>().Where(x => Texto(x["voltou"]) is null).MaxBy(x => Texto(x["saiu"]), StringComparer.Ordinal))).Where(t => t.Entrega is not null && E(t.Entrega["quem"], eMeu)).Select(t => new { numero = Texto(t.Dados["numero"]) ?? "", nome = Texto(t.Dados["nome"]) ?? "", saiu = Texto(t.Entrega!["saiu"]) }),
            grupo = OGrupo([.. lidos["grupo"].Select(g => (g.Id, g.Dados))], eMeu, lidos["pessoa"].ToLookup(p => p.Id, p => p.Dados)),
            locais = lidos["local"].Where(l => sitios.Contains(Nome(l.Dados["nome"]))).Select(l => new { id = l.Id, nome = Texto(l.Dados["nome"]), mapa = Texto(l.Dados["mapa"]), fotos = (l.Dados["fotos"] as JsonArray)?.Count ?? 0, versao = l.Versao }),
        };
    }

    private sealed record OMeuGrupo(string Nome, int Ordem, string? Superintendente, bool Sou);
    /// <summary>O grupo da pessoa e quem o superintende, e mais nada. Quem cuida de um grupo é desse grupo, diga a ficha o que disser.</summary>
    private static OMeuGrupo? OGrupo((string Id, JsonNode Dados)[] grupos, string eu, ILookup<string, JsonNode> pessoas)
    {
        // A mesma ordem da app, em que o Grupo 10 vem depois do 9. É ela que dá a cor.
        var l = grupos.OrderBy(g => Numeros().Replace(Texto(g.Dados["nome"]) ?? "", m => m.Value.PadLeft(9, '0')), StringComparer.OrdinalIgnoreCase).ThenBy(g => g.Id, StringComparer.Ordinal).ToArray();
        var i = Array.FindIndex(l, g => Texto(g.Dados["responsavel"]) == eu || Texto(g.Dados["ajudante"]) == eu);
        if (i < 0 && Texto(pessoas[eu].FirstOrDefault()?["grupo"]) is { } meu) i = Array.FindIndex(l, g => g.Id == meu);
        if (i < 0) return null;
        var quem = Texto(l[i].Dados["responsavel"]);
        return new(Texto(l[i].Dados["nome"]) ?? "", i, quem is null ? null : Texto(pessoas[quem].FirstOrDefault()?["nome"]), quem == eu);
    }
    [GeneratedRegex(@"\d{1,9}")]
    private static partial Regex Numeros();

    /// <summary>Quem não trata do programa vê do mês passado para a frente. Quem dirigiu há meses já não lhe diz respeito.</summary>
    private static string Recente(TimeProvider relogio) => relogio.GetUtcNow().AddDays(-1).AddMonths(-1).ToString("yyyy-MM", CultureInfo.InvariantCulture);

    private static HashSet<string> Sitios(IEnumerable<JsonNode?> dias) =>
        dias.OfType<JsonArray>().SelectMany(d => d.OfType<JsonObject>()).SelectMany(d => d["locais"] as JsonArray ?? []).Select(Nome).Where(t => t.Length > 0).ToHashSet();

    /// <summary>
    /// A fotografia de um sítio que esteja num programa publicado. Vai à parte para não pesar sempre que se abre a app. O
    /// endereço leva a versão do registo, por isso o aparelho pode guardá-la.
    /// </summary>
    private static async Task<IResult> Foto(string id, int i, HttpContext c, BaseDados bd, TimeProvider relogio)
    {
        var eu = c.Eu();
        var dados = await bd.Registos.AsNoTracking().Where(r => r.CongregacaoId == eu.Congregacao && r.Tipo == "local" && r.Id == id && r.Dados != null).Select(r => r.Dados).SingleOrDefaultAsync();
        var local = dados is null ? null : JsonNode.Parse(dados);
        var foto = local?["fotos"] is JsonArray l && i >= 0 && i < l.Count ? Texto(l[i]) : null;
        var tipo = foto is null ? null : TiposDeFoto.FirstOrDefault(t => foto.StartsWith($"data:{t};base64,", StringComparison.Ordinal));
        if (tipo is null) throw new Recusa(404, "Não existe.");
        var recente = Recente(relogio);
        var meses = await bd.Registos.AsNoTracking().Where(r => r.CongregacaoId == eu.Congregacao && r.Tipo == "mes" && r.Id.CompareTo(recente) >= 0 && r.Dados != null).Select(r => r.Dados!).ToListAsync();
        if (!Sitios(meses.Select(m => JsonNode.Parse(m)?["publicado"]?["dias"])).Contains(Nome(local!["nome"]))) throw new Recusa(404, "Não existe.");
        var bytes = new byte[foto!.Length];
        if (!Convert.TryFromBase64String(foto[(foto.IndexOf(',') + 1)..], bytes, out var n)) throw new Recusa(404, "Não existe.");
        c.Response.Headers.CacheControl = "private, max-age=31536000, immutable";
        return Results.Bytes(bytes[..n], tipo);
    }
    private static readonly string[] TiposDeFoto = ["image/jpeg", "image/png", "image/webp"];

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

    private static HashSet<string> Cargos(JsonNode? pessoa) => (pessoa?["cargos"] as JsonArray ?? []).Select(Texto).OfType<string>().ToHashSet();
    /// <summary>Um lembrete é de uma pessoa certa ou de quem tiver a responsabilidade. Se não for de ninguém, só o vê quem organiza o serviço.</summary>
    private static bool DeQuem(JsonNode tarefa, string pessoa, HashSet<string> cargos) =>
        tarefa["quem"] is JsonObject q ? Texto(q["d"]) == pessoa : Texto(tarefa["cargo"]) is { } c && cargos.Contains(c);

    private static string Nome(JsonNode? n) => (Texto(n) ?? "").Trim().ToLowerInvariant();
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

    /// <summary>Quem trata de um lembrete diz que já está, mesmo sem poder mexer nos outros.</summary>
    private static async Task<object> Tratado(PedidoLembrete p, HttpContext c, BaseDados bd, TimeProvider relogio)
    {
        var eu = c.Eu();
        if (!Sincronizar.IdValido(p.Id) || !DateOnly.TryParseExact($"{p.Mes}-01", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _)) throw new Recusa(400, "Pedido inválido.");
        await Escrever(bd, eu, relogio, async (por) =>
        {
            var pessoa = await bd.Registos.AsNoTracking().Where(x => x.CongregacaoId == eu.Congregacao && x.Tipo == "pessoa" && x.Id == eu.Conta.PessoaId).Select(x => x.Dados).SingleOrDefaultAsync();
            var r = await bd.Registos.SingleOrDefaultAsync(x => x.CongregacaoId == eu.Congregacao && x.Tipo == "tarefa" && x.Id == p.Id && x.Dados != null);
            var dados = r is null ? null : JsonNode.Parse(r.Dados!) as JsonObject;
            if (dados is null || !DeQuem(dados, eu.Conta.PessoaId, Cargos(pessoa is null ? null : JsonNode.Parse(pessoa)))) throw new Recusa(404, "Este lembrete já não é teu.");
            var feitas = (dados["feitas"] as JsonArray ?? []).Select(Texto).OfType<string>().Append(p.Mes!).Distinct().TakeLast(36);
            dados["feitas"] = new JsonArray([.. feitas.Select(x => (JsonNode)x)]);
            por(r!, dados);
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
