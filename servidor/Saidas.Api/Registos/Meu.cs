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
/// Ausências, emails, telefones e cargos dos outros nunca saem daqui. De um cargo só se sabe com quem falar sobre cada coisa.
/// O que não é dela depende do cargo, como quem administra tiver escolhido em Vistas. O que está fechado nem sai do servidor.
/// Quem cuida de um grupo vê sempre quem lá está.
/// </summary>
internal static partial class Meu
{
    public static void Mapear(RouteGroupBuilder api)
    {
        var dentro = api.MapGroup("/meu").AddEndpointFilter<ComSessao>();
        // Uma pessoa a escrever as suas datas nunca chega a isto.
        dentro.MapGet("", Ver);
        dentro.MapGet("/como/{pessoa}", VerComo);
        dentro.MapGet("/foto/{id}/{i:int}", Foto);
        dentro.MapPut("/ausencias", GuardarAusencias).RequireRateLimiting("meu");
        dentro.MapPut("/resposta", Responder).RequireRateLimiting("meu");
        dentro.MapPut("/designacao", Designado).RequireRateLimiting("meu");
        dentro.MapPut("/lembrete", Tratado).RequireRateLimiting("meu");
        api.MapGroup("/designacoes").AddEndpointFilter<ComSessao>().MapPost("/saltar", Saltar).RequireRateLimiting("designar");
    }

    private static Task<object> Ver(HttpContext c, BaseDados bd, TimeProvider relogio) => OQueVe(c.Eu(), c.Eu().Conta.PessoaId, bd, relogio, c.Eu().Pode.Contains(Acessos.Contas));

    /// <summary>Quem administra e já vê tudo pode ver a app como a vê outra pessoa. Serve para confirmar que ninguém vê de mais.</summary>
    private static async Task<object> VerComo(string pessoa, HttpContext c, BaseDados bd, TimeProvider relogio)
    {
        var eu = c.Eu();
        foreach (var a in Acessos.Todos) eu.Exigir(a);
        if (!Sincronizar.IdValido(pessoa) || !await bd.Registos.AnyAsync(r => r.CongregacaoId == eu.Congregacao && r.Tipo == "pessoa" && r.Id == pessoa && r.Dados != null)) throw new Recusa(404, "Essa pessoa já não está na lista.");
        return await OQueVe(eu, pessoa, bd, relogio, tudo: false);
    }

    /// <summary>O que esta pessoa pode ver além do que é dela. Quem administra as contas vê tudo.</summary>
    public static async Task<string[]> QueVe(BaseDados bd, Guid congregacao, string pessoa, bool tudo)
    {
        if (tudo) return Acessos.Vistas;
        var ficha = await bd.Registos.AsNoTracking().Where(r => r.CongregacaoId == congregacao && r.Tipo == "pessoa" && r.Id == pessoa && r.Dados != null).Select(r => r.Dados).SingleOrDefaultAsync();
        var ve = Vistas.De(Cargos(ficha is null ? null : JsonNode.Parse(ficha)), await Vistas.Mudadas(bd, congregacao));
        return [.. Acessos.Vistas.Where(ve.Contains)];
    }

    private static async Task<object> OQueVe(Eu eu, string eMeu, BaseDados bd, TimeProvider relogio, bool tudo)
    {
        var ve = await QueVe(bd, eu.Congregacao, eMeu, tudo);
        bool Ve(string v) => ve.Contains(v);
        var registos = await bd.Registos.AsNoTracking().Where(r => r.CongregacaoId == eu.Congregacao && r.Dados != null && (r.Tipo == "mes" || r.Tipo == "pessoa" || (r.Tipo == "geral" && (r.Id == "folha" || r.Id == "opcoes")) || r.Tipo == "ausencia" || r.Tipo == "resposta" || r.Tipo == "escala" || r.Tipo == "limpeza" || r.Tipo == "turno" || r.Tipo == "local" || r.Tipo == "tarefa" || r.Tipo == "territorio" || r.Tipo == "grupo" || r.Tipo == "evento" || r.Tipo == "encontro" || r.Tipo == "cargo" || (r.Tipo == "aceite" && r.Id.EndsWith("-" + eMeu)))).ToListAsync();
        var lidos = registos.ToLookup(r => r.Tipo, r => (r.Id, r.Versao, Dados: JsonNode.Parse(r.Dados!)!));
        var recente = Recente(relogio);
        var meses = lidos["mes"].Where(m => string.CompareOrdinal(m.Id, recente) >= 0 && m.Dados["publicado"]?["dias"] is JsonArray).Select(m => new { chave = m.Id, quando = Texto(m.Dados["publicado"]!["quando"]), desde = Texto(m.Dados["publicado"]!["desde"]), dias = Ve("saidas") ? m.Dados["publicado"]!["dias"] : SoMeus(m.Dados["publicado"]!["dias"]!, eMeu) }).OrderBy(m => m.chave, StringComparer.Ordinal).ToList();
        var usados = new HashSet<string> { eMeu };
        foreach (var m in meses)
            foreach (var n in Nomes(m.dias!)) if (Texto(n["d"]) is { } d) usados.Add(d);
        var encontros = Encontros(lidos["encontro"].Select(x => (x.Id, x.Dados)), relogio, Ve("reunioes") ? null : eMeu);
        foreach (var n in encontros.SelectMany(x => x.Partes).SelectMany(p => new[] { p.Quem, p.Com })) if (n?.D is { } d) usados.Add(d);
        // Só os sítios que estão num programa publicado. Alguns são casas de pessoas.
        var sitios = Sitios(meses.Select(m => m.dias));
        var osMeusCargos = Cargos(lidos["pessoa"].Where(p => p.Id == eMeu).Select(p => p.Dados).FirstOrDefault());
        var fichas = lidos["pessoa"].ToLookup(p => p.Id, p => p.Dados);
        var grupos = PorOrdem([.. lidos["grupo"].Select(g => (g.Id, g.Dados))]);
        var qual = QualGrupo(grupos, eMeu, fichas);
        // Um dia de folga, porque o relógio do servidor pode estar noutro fuso.
        var desde = relogio.GetUtcNow().AddDays(-1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        return new
        {
            pessoa = eMeu,
            ve,
            folha = lidos["geral"].Where(x => x.Id == "folha").Select(x => x.Dados).FirstOrDefault(),
            // O que falta preparar é só de quem organiza.
            eventos = lidos["evento"].Where(v => Ve("eventos") && string.CompareOrdinal(Texto(v.Dados["ate"]) ?? "", recente) >= 0).Select(v => new { id = v.Id, tipo = Texto(v.Dados["tipo"]), nome = Texto(v.Dados["nome"]), de = Texto(v.Dados["de"]), ate = Texto(v.Dados["ate"]), hora = Texto(v.Dados["hora"]), local = Texto(v.Dados["local"]), nota = Texto(v.Dados["nota"]), semSaida = v.Dados["semSaida"], reunioes = v.Dados["reunioes"] }).OrderBy(v => v.de, StringComparer.Ordinal),
            concelho = lidos["geral"].Where(x => x.Id == "opcoes").Select(x => Texto(x.Dados["feriado"])).FirstOrDefault(),
            meses,
            pessoas = lidos["pessoa"].Where(p => usados.Contains(p.Id)).Select(p => new { id = p.Id, nome = Texto(p.Dados["nome"]) ?? "", curto = Texto(p.Dados["curto"]) }),
            ausencias = lidos["ausencia"].Where(a => Texto(a.Dados["pessoa"]) == eMeu).Select(a => new { id = a.Id, de = Texto(a.Dados["de"]), ate = Texto(a.Dados["ate"]) }),
            respostas = lidos["resposta"].Where(a => Texto(a.Dados["pessoa"]) == eMeu).Select(a => new { saida = Texto(a.Dados["saida"]), indice = (int?)a.Dados["indice"], pode = (bool?)a.Dados["pode"], data = Texto(a.Dados["data"]), hora = Texto(a.Dados["hora"]) }),
            encontros,
            aceites = lidos["aceite"].Where(a => Texto(a.Dados["pessoa"]) == eMeu).Select(a => new { encontro = Texto(a.Dados["encontro"]), parte = Texto(a.Dados["parte"]), lado = (int?)a.Dados["lado"], pode = (bool?)a.Dados["pode"], data = Texto(a.Dados["data"]) }),
            tambem = lidos["escala"].SelectMany(x => DaEscala(x.Dados, eMeu, qual < 0 ? null : grupos[qual].Id)).Concat(lidos["turno"].SelectMany(x => DoTurno(x.Dados, eMeu))).Where(x => string.CompareOrdinal(x.Data, desde) >= 0).OrderBy(x => x.Data, StringComparer.Ordinal).Take(40),
            lembretes = lidos["tarefa"].Where(t => DeQuem(t.Dados, eMeu, osMeusCargos)).Select(t => { t.Dados["id"] = t.Id; return t.Dados; }),
            territorios = lidos["territorio"].Select(t => (t.Dados, Entrega: (t.Dados["entregas"] as JsonArray ?? []).OfType<JsonObject>().Where(x => Texto(x["voltou"]) is null).MaxBy(x => Texto(x["saiu"]), StringComparer.Ordinal))).Where(t => t.Entrega is not null && E(t.Entrega["quem"], eMeu)).Select(t => new { numero = Texto(t.Dados["numero"]) ?? "", nome = Texto(t.Dados["nome"]) ?? "", etiquetas = t.Dados["etiquetas"], saiu = Texto(t.Entrega!["saiu"]) }),
            grupo = qual < 0 ? null : UmGrupo(grupos, qual, fichas, eMeu, comQuem: Ve("grupo") || Ve("grupos") || Cuida(grupos[qual].Dados, eMeu)),
            limpeza = lidos["limpeza"].Select(x => DaLimpeza(x.Dados, grupos, qual, desde, Ve("limpeza"))).FirstOrDefault(),
            grupos = Ve("grupos") ? grupos.Select((_, i) => UmGrupo(grupos, i, fichas, eMeu, comQuem: true)) : null,
            assistencia = Ve("assistencia") ? lidos["encontro"].Select(x => new { data = Texto(x.Dados["publicado"]?["data"]) ?? Texto(x.Dados["semana"]), tipo = Texto(x.Dados["tipo"]), quantos = Numero(x.Dados["assistencia"]) }).Where(x => x.quantos > 0 && x.data is not null).OrderBy(x => x.data, StringComparer.Ordinal) : null,
            falar = !Ve("falar") ? [] : ComQuemFalar(lidos["cargo"].Select(x => x.Id).ToHashSet(), lidos["pessoa"].Select(p => p.Dados)),
            locais = lidos["local"].Where(l => sitios.Contains(Nome(l.Dados["nome"]))).Select(l => new { id = l.Id, nome = Texto(l.Dados["nome"]), mapa = Texto(l.Dados["mapa"]), fotos = (l.Dados["fotos"] as JsonArray)?.Count ?? 0, versao = l.Versao }),
        };
    }

    private sealed record OMeuGrupo(string Nome, int Ordem, string? Superintendente, string? Ajudante, bool Sou, string[]? Pessoas);
    /// <summary>A mesma ordem da app, em que o Grupo 10 vem depois do 9. É ela que dá a cor.</summary>
    private static (string Id, JsonNode Dados)[] PorOrdem((string Id, JsonNode Dados)[] grupos) =>
        [.. grupos.OrderBy(g => Numeros().Replace(Texto(g.Dados["nome"]) ?? "", m => m.Value.PadLeft(9, '0')), StringComparer.OrdinalIgnoreCase).ThenBy(g => g.Id, StringComparer.Ordinal)];
    private static bool Cuida(JsonNode grupo, string pessoa) => Texto(grupo["responsavel"]) == pessoa || Texto(grupo["ajudante"]) == pessoa;
    /// <summary>O lugar do grupo desta pessoa na lista, ou -1. Quem cuida de um grupo é desse grupo, diga a ficha o que disser.</summary>
    private static int QualGrupo((string Id, JsonNode Dados)[] grupos, string pessoa, ILookup<string, JsonNode> fichas)
    {
        var i = Array.FindIndex(grupos, g => Cuida(g.Dados, pessoa));
        return i < 0 && Texto(fichas[pessoa].FirstOrDefault()?["grupo"]) is { } id ? Array.FindIndex(grupos, g => g.Id == id) : i;
    }
    /// <summary>Um grupo e quem o superintende. Os nomes de quem lá está só vão para quem os pode ver.</summary>
    private static OMeuGrupo UmGrupo((string Id, JsonNode Dados)[] grupos, int i, ILookup<string, JsonNode> fichas, string eu, bool comQuem)
    {
        var g = grupos[i].Dados;
        string? NomeDe(string cargo) => Texto(g[cargo]) is { } id ? Texto(fichas[id].FirstOrDefault()?["nome"]) : null;
        return new(Texto(g["nome"]) ?? "", i, NomeDe("responsavel"), NomeDe("ajudante"), Texto(g["responsavel"]) == eu,
            comQuem ? [.. fichas.Where(f => QualGrupo(grupos, f.Key, fichas) == i).Select(f => Texto(f.First()["nome"])).OfType<string>().Order(StringComparer.InvariantCultureIgnoreCase)] : null);
    }

    private sealed record Contacto(string Sobre, string[] Nomes);
    /// <summary>Com quem se fala sobre cada coisa. Só os nomes, e só destas responsabilidades.</summary>
    private static readonly (string Sobre, string[] Cargos)[] Sobre = [("saidas", ["superintendente-servico"]), ("reunioes", ["designacoes", "vida-ministerio"]), ("territorios", ["territorios"]), ("publico", ["testemunho-publico"]), ("publicacoes", ["publicacoes"]), ("limpeza", ["limpeza"])];
    private static IEnumerable<Contacto> ComQuemFalar(HashSet<string> existem, IEnumerable<JsonNode> pessoas)
    {
        var gente = pessoas.Select(p => (Nome: Texto(p["nome"]), Cargos: Cargos(p))).Where(p => !string.IsNullOrWhiteSpace(p.Nome)).ToArray();
        // O primeiro destes cargos que alguém tenha. Sem responsável pelas designações, fala-se com quem cuida da reunião.
        return Sobre.Select(s => new Contacto(s.Sobre, s.Cargos.Where(existem.Contains).Select(k => gente.Where(p => p.Cargos.Contains(k)).Select(p => p.Nome!).Order(StringComparer.InvariantCultureIgnoreCase).ToArray()).FirstOrDefault(l => l.Length > 0) ?? [])).Where(x => x.Nomes.Length > 0);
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
        var todas = (await QueVe(bd, eu.Congregacao, eu.Conta.PessoaId, eu.Pode.Contains(Acessos.Contas))).Contains("saidas");
        if (!Sitios(meses.Select(m => JsonNode.Parse(m)?["publicado"]?["dias"]).Select(d => todas || d is null ? d : SoMeus(d, eu.Conta.PessoaId))).Contains(Nome(local!["nome"]))) throw new Recusa(404, "Não existe.");
        var bytes = new byte[foto!.Length];
        if (!Convert.TryFromBase64String(foto[(foto.IndexOf(',') + 1)..], bytes, out var n)) throw new Recusa(404, "Não existe.");
        c.Response.Headers.CacheControl = "private, max-age=31536000, immutable";
        return Results.Bytes(bytes[..n], tipo);
    }
    private static readonly string[] TiposDeFoto = ["image/jpeg", "image/png", "image/webp"];

    /// <summary>
    /// Só os dias em que a pessoa dirige, para quem não vê o programa das saídas. Do dia fica o lugar dela e o sítio, e onde
    /// estava outro nome fica vazio, porque é pela posição que se sabe qual é o sítio de cada um.
    /// </summary>
    private static JsonArray SoMeus(JsonNode dias, string pessoa)
    {
        var l = new JsonArray();
        foreach (var d in dias.AsArray().OfType<JsonObject>())
        {
            var saidas = (d["saidas"] as JsonArray ?? []).OfType<JsonObject>().Where(s => (s["nomes"] as JsonArray ?? []).Any(n => E(n, pessoa))).Select(s => s.DeepClone().AsObject()).ToArray();
            if (saidas.Length == 0) continue;
            var lugares = new HashSet<int>();
            foreach (var s in saidas)
            {
                var nomes = s["nomes"]!.AsArray();
                for (var i = 0; i < nomes.Count; i++) if (E(nomes[i], pessoa)) lugares.Add(i); else nomes[i] = new JsonObject();
            }
            var dia = d.DeepClone().AsObject();
            dia["saidas"] = new JsonArray([.. saidas]);
            if (dia["locais"] is JsonArray { Count: > 1 } locais) for (var i = 0; i < locais.Count; i++) if (!lugares.Contains(i)) locais[i] = "";
            l.Add(dia);
        }
        return l;
    }

    /// <summary>Outra coisa em que a pessoa está marcada. Nunca diz quem mais lá está.</summary>
    private sealed record Marcada(string Data, string Nome, string Onde);
    private static bool E(JsonNode? n, string pessoa) => n is JsonObject o && Texto(o["d"]) == pessoa;

    /// <summary>Numa escala que se reparte pelos grupos, o que lá está escrito é o grupo e não a pessoa.</summary>
    private static IEnumerable<Marcada> DaEscala(JsonNode escala, string pessoa, string? grupo)
    {
        var porGrupos = escala["grupos"] is JsonValue v && v.TryGetValue<bool>(out var sim) && sim;
        if (porGrupos && grupo is null) yield break;
        var lugares = escala["lugares"] as JsonArray ?? [];
        foreach (var (data, nomes) in escala["feita"] as JsonObject ?? [])
            if (nomes is JsonArray l)
                for (var i = 0; i < Math.Min(l.Count, lugares.Count); i++)
                    if (E(l[i], porGrupos ? grupo! : pessoa)) yield return new(data, Texto(escala["nome"]) ?? "", string.Join(", ", new[] { Texto(lugares[i]), porGrupos ? "com o teu grupo" : null }.Where(t => !string.IsNullOrEmpty(t))));
    }

    private sealed record ALimpeza(string Como, JsonNode? Fazer, string[] Grupos, int? Meu, Dictionary<string, int?[]> Semanas, IEnumerable<AGeral> Gerais, AManutencao? Manutencao);
    private sealed record UmMes(string? Semana, bool Nao, int? Dia, string? Hora, bool Todos, int[] Grupos, string? Nota);
    private sealed record AManutencao(int Semana, int? Dia, string? Hora, bool Todos, int[] Grupos, string? Nota, Dictionary<string, UmMes> Meses);
    private sealed record AGeral(string Id, string Data, string? Hora, string? Nota, int[] Grupos);
    /// <summary>
    /// Que grupo limpa em cada semana. Vão os nomes dos grupos e mais nenhum. Um grupo diz-se pelo lugar que tem na lista, que é
    /// também o que lhe dá a cor. Quem não vê a limpeza sabe na mesma quando é a vez do seu grupo.
    /// </summary>
    private static ALimpeza DaLimpeza(JsonNode limpeza, (string Id, JsonNode Dados)[] grupos, int meu, string desde, bool toda)
    {
        int? Lugar(string? id) => Array.FindIndex(grupos, g => g.Id == id) is >= 0 and var i && (toda || i == meu) ? i : null;
        var semana = DateOnly.ParseExact(desde, "yyyy-MM-dd", CultureInfo.InvariantCulture).AddDays(-6).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        return new(Texto(limpeza["como"]) ?? "semana", limpeza["fazer"]?.DeepClone(), [.. grupos.Select((g, i) => toda || i == meu ? Texto(g.Dados["nome"]) ?? "" : "")], meu < 0 ? null : meu,
            (limpeza["semanas"] as JsonObject ?? []).Where(x => string.CompareOrdinal(x.Key, semana) >= 0 && x.Value is JsonArray).ToDictionary(x => x.Key, x => x.Value!.AsArray().Select(n => Lugar(n is JsonObject o ? Texto(o["d"]) : null)).ToArray()).Where(x => toda || x.Value.Any(i => i is not null)).ToDictionary(),
            (limpeza["gerais"] as JsonArray ?? []).OfType<JsonObject>().Where(g => string.CompareOrdinal(Texto(g["data"]) ?? "", desde) >= 0).Select(g => new AGeral(Texto(g["id"]) ?? "", Texto(g["data"])!, Texto(g["hora"]), Texto(g["nota"]), Lugares(g))).Where(g => toda || g.Grupos.Length > 0), Manutencao());
        int[] Lugares(JsonNode x) => [.. (x["grupos"] as JsonArray ?? []).Select(y => Lugar(Texto(y))).OfType<int>()];
        // A regra vai inteira, e dos meses que são diferentes só os que ainda não passaram.
        AManutencao? Manutencao() => limpeza["manutencao"] is not JsonObject m ? null : new(Numero(m["semana"]), Inteiro(m["dia"]), Texto(m["hora"]), Sim(m["todos"]), Lugares(m), Texto(m["nota"]),
            (m["meses"] as JsonObject ?? []).Where(x => string.CompareOrdinal(x.Key, semana[..7]) >= 0 && x.Value is JsonObject)
                .ToDictionary(x => x.Key, x => new UmMes(Texto(x.Value!["semana"]), Sim(x.Value["nao"]), Inteiro(x.Value["dia"]), Texto(x.Value["hora"]), Sim(x.Value["todos"]), Lugares(x.Value), Texto(x.Value["nota"]))));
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
    private static int? Inteiro(JsonNode? n) => n is JsonValue v && v.TryGetValue<int>(out var i) ? i : null;
    private static bool Sim(JsonNode? n) => n is JsonValue v && v.TryGetValue<bool>(out var b) && b;
    private static int Numero(JsonNode? n) => n is JsonValue v && v.TryGetValue<int>(out var i) ? i : 0;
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

    internal static async Task Escrever(BaseDados bd, Eu eu, TimeProvider relogio, Func<Action<Registo, JsonObject?>, Task> f)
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
