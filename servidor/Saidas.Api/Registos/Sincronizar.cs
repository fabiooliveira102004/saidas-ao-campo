using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Saidas.Api.Contas;
using Saidas.Api.Dados;

namespace Saidas.Api.Registos;

public sealed record Mudanca(string? Tipo, string? Id, long Base, JsonElement? Dados);
public sealed record PedidoSincronizar(long Desde, string? Acessos, Mudanca[]? Mudancas, int Formato = 0);
public sealed record RegistoLido(string Tipo, string Id, long Versao, JsonNode? Dados);
public sealed record Resposta(long Ate, string Acessos, bool Tudo, RegistoLido[] Novos, string[] Conflitos, string[] Recusados, string[]? ComConta);

internal static partial class Sincronizar
{
    private const int MaxMudancas = 2000, MaxRegistos = 20_000, MaxVersoes = 20;
    private const int MaxTexto = 200_000, MaxTextoLocal = 400_000, MaxTextoGeral = 1_500_000;
    /// <summary>Escrever um nome letra a letra não deve encher o histórico. Guarda-se uma versão por cada dez minutos.</summary>
    private static readonly TimeSpan EntreVersoes = TimeSpan.FromMinutes(10);

    [GeneratedRegex(@"^[A-Za-z0-9_-]{1,60}\z")]
    private static partial Regex FormaDoId();
    public static bool IdValido(string? id) => id is not null && FormaDoId().IsMatch(id);

    public static void Mapear(RouteGroupBuilder api)
    {
        var dentro = api.MapGroup("").AddEndpointFilter<ComSessao>();
        dentro.MapPost("/sincronizar", Trocar);
        dentro.MapGet("/antigos/{tipo}/{id}", Antigos);
    }

    /// <summary>
    /// Recebe o que mudou no aparelho e devolve o que mudou nos outros. Cada mudança diz em que versão se baseou. Se
    /// entretanto houve outra, não se escreve por cima, vai para os conflitos e o aparelho junta as duas.
    /// </summary>
    private static async Task<Resposta> Trocar(PedidoSincronizar p, HttpContext c, BaseDados bd, TimeProvider relogio)
    {
        var eu = c.Eu();
        if (eu.Pode.Length == 0) throw new Recusa(403, "A tua conta só vê os programas publicados.");
        if (p.Formato < Acessos.Formato) throw new Recusa(426, "Há uma versão nova da app. Fecha-a e volta a abrir.");
        var mudancas = p.Mudancas ?? [];
        if (mudancas.Length > MaxMudancas) throw new Recusa(413, "São demasiadas mudanças de uma vez.");
        foreach (var m in mudancas) Validar(m, eu);

        var conflitos = new List<string>();
        var recusados = new HashSet<string>();
        await using var tudo = await bd.Database.BeginTransactionAsync();
        if (mudancas.Length > 0)
        {
            // A linha da congregação fica presa até ao fim. As escritas vão uma de cada vez e nenhuma novidade se perde.
            var congregacao = await bd.Congregacoes.FromSql($"""select * from "Congregacoes" where "Id" = {eu.Congregacao} for update""").SingleAsync();
            var agora = relogio.GetUtcNow();
            if (mudancas.Any(m => m.Base == 0) && await bd.Registos.CountAsync(r => r.CongregacaoId == eu.Congregacao && r.Dados != null) + mudancas.Length > MaxRegistos) throw new Recusa(413, "Esta congregação já tem demasiados registos.");
            recusados = await QueNaoSePodeTirar(bd, eu, mudancas);
            var tirados = new Dictionary<string, string>();
            foreach (var grupo in mudancas.Where(m => !recusados.Contains($"{m.Tipo}/{m.Id}")).GroupBy(m => m.Tipo!))
            {
                var ids = grupo.Select(m => m.Id!).ToArray();
                var atuais = await bd.Registos.Where(r => r.CongregacaoId == eu.Congregacao && r.Tipo == grupo.Key && ids.Contains(r.Id)).ToDictionaryAsync(r => r.Id);
                var ultimas = await bd.Antigos.Where(a => a.CongregacaoId == eu.Congregacao && a.Tipo == grupo.Key && ids.Contains(a.Id)).GroupBy(a => a.Id).Select(g => new { g.Key, Quando = g.Max(a => a.Guardado) }).ToDictionaryAsync(x => x.Key, x => x.Quando);
                foreach (var m in grupo)
                {
                    atuais.TryGetValue(m.Id!, out var atual);
                    if ((atual?.Versao ?? 0) != m.Base) { conflitos.Add($"{m.Tipo}/{m.Id}"); continue; }
                    var dados = m.Dados is { ValueKind: not JsonValueKind.Null } d ? d.GetRawText() : null;
                    if (atual is null)
                    {
                        if (dados is null) continue;
                        atual = new Registo { CongregacaoId = eu.Congregacao, Tipo = m.Tipo!, Id = m.Id! };
                        bd.Add(atual);
                        atuais[m.Id!] = atual;
                    }
                    else if (atual.Dados is not null && (dados is null || !ultimas.TryGetValue(m.Id!, out var quando) || agora - quando > EntreVersoes))
                    {
                        bd.Add(new Antigo { CongregacaoId = eu.Congregacao, Tipo = m.Tipo!, Id = m.Id!, Dados = atual.Dados, Guardado = agora });
                    }
                    if (m.Tipo == "pessoa" && dados is null && atual.Dados is not null) tirados[m.Id!] = (string?)JsonNode.Parse(atual.Dados)!["nome"] ?? "";
                    atual.Dados = dados;
                    atual.Versao = ++congregacao.Relogio;
                    atual.Alterado = agora;
                    atual.AlteradoPor = eu.Conta.Id;
                }
            }
            await bd.SaveChangesAsync();
            if (tirados.Count > 0) await Esquecer(bd, eu, congregacao, tirados, agora);
            await Arrumar(bd, eu, mudancas);
        }

        // Quem ganhou ou perdeu acessos desde a última vez recebe tudo de novo, só com o que agora pode ver.
        var acessos = string.Join(',', eu.Pode.Order());
        var completo = p.Desde <= 0 || p.Acessos != acessos;
        var ate = await bd.Congregacoes.Where(x => x.Id == eu.Congregacao).Select(x => x.Relogio).SingleAsync();
        if (p.Desde > ate) completo = true;
        var desde = completo ? 0 : p.Desde;
        var tipos = Acessos.QuePodeLer(eu.Pode);
        var novos = await bd.Registos.AsNoTracking()
            .Where(r => r.CongregacaoId == eu.Congregacao && r.Versao > desde && tipos.Contains(r.Tipo) && (!completo || r.Dados != null))
            .OrderBy(r => r.Versao).ToListAsync();
        // Um conflito leva sempre o registo como está agora, mesmo apagado, para o aparelho saber a versão certa.
        foreach (var k in conflitos.Concat(recusados).Where(k => novos.All(r => $"{r.Tipo}/{r.Id}" != k)))
        {
            var (tipo, id) = (k[..k.IndexOf('/')], k[(k.IndexOf('/') + 1)..]);
            if (await bd.Registos.AsNoTracking().SingleOrDefaultAsync(r => r.CongregacaoId == eu.Congregacao && r.Tipo == tipo && r.Id == id) is { } r) novos.Add(r);
        }
        // Quem trata das pessoas precisa de saber quem tem conta, para não as tirar por engano. O email não vai.
        var comConta = eu.Pode.Contains(Acessos.Pessoas) || eu.Pode.Contains(Acessos.Contas) ? await bd.Users.Where(u => u.CongregacaoId == eu.Congregacao).Select(u => u.PessoaId).ToArrayAsync() : null;
        await tudo.CommitAsync();
        return new Resposta(ate, acessos, completo, [.. novos.Select(r => new RegistoLido(r.Tipo, r.Id, r.Versao, Acessos.Mostrar(r.Tipo, r.Dados, eu.Pode)))], [.. conflitos], [.. recusados], comConta);
    }

    private static void Validar(Mudanca m, Eu eu)
    {
        if (m.Tipo is null || !Acessos.Existe(m.Tipo) || !IdValido(m.Id) || m.Base < 0) throw new Recusa(400, "Pedido inválido.");
        if (!Acessos.PodeEscrever(m.Tipo, eu.Pode)) throw new Recusa(403, "A tua conta não pode mudar isto.");
        if (m.Dados is not { ValueKind: not JsonValueKind.Null } d) return;
        if (d.ValueKind is not (JsonValueKind.Object or JsonValueKind.Array)) throw new Recusa(400, "Pedido inválido.");
        var texto = d.GetRawText();
        if (texto.Length > m.Tipo switch { "geral" => MaxTextoGeral, "local" => MaxTextoLocal, _ => MaxTexto }) throw new Recusa(413, "Isto é demasiado grande para guardar.");
        // O Postgres não aceita o carácter nulo dentro de JSON e o pedido inteiro falhava.
        if (texto.Contains("\\u0000", StringComparison.Ordinal)) throw new Recusa(400, "Há um carácter que não se pode guardar.");
    }

    /// <summary>
    /// Uma pessoa com conta só sai da lista depois de lhe tirarem a conta. Apagar uma conta nunca é um efeito ao lado de
    /// outra coisa. Só esse pedido é recusado, o resto do que o aparelho enviou entra na mesma.
    /// </summary>
    private static async Task<HashSet<string>> QueNaoSePodeTirar(BaseDados bd, Eu eu, Mudanca[] mudancas)
    {
        var sozinho = await FazSeAnciao(bd, eu, mudancas);
        var apagar = mudancas.Where(m => m.Dados is not { ValueKind: not JsonValueKind.Null }).ToArray();
        var pessoas = apagar.Where(m => m.Tipo == "pessoa").Select(m => m.Id!).ToArray();
        if (pessoas.Length == 0) return sozinho;
        var ficam = await bd.Users.Where(u => u.CongregacaoId == eu.Congregacao && pessoas.Contains(u.PessoaId)).Select(u => u.PessoaId).ToListAsync();
        if (ficam.Count == 0) return sozinho;
        var r = ficam.Select(p => $"pessoa/{p}").Concat(sozinho).ToHashSet();
        // As ausências, as respostas e as indicações que iam com ela também ficam.
        var ids = apagar.Where(m => DaPessoa.Contains(m.Tipo)).Select(m => m.Id!).ToArray();
        foreach (var x in await bd.Registos.AsNoTracking().Where(x => x.CongregacaoId == eu.Congregacao && DaPessoa.Contains(x.Tipo) && ids.Contains(x.Id) && x.Dados != null).ToListAsync())
            if ((string?)JsonNode.Parse(x.Dados!)!["pessoa"] is { } dono && ficam.Contains(dono)) r.Add($"{x.Tipo}/{x.Id}");
        return r;
    }

    /// <summary>O que é de uma pessoa e sai com ela.</summary>
    private static readonly string[] DaPessoa = ["ausencia", "resposta", "aceite", "limite"];

    /// <summary>
    /// Ser ancião abre as indicações que só os anciãos veem. Por isso ninguém se faz ancião a si próprio quando já há outro
    /// que o pode fazer. Numa congregação que começa agora, o primeiro põe-se a si.
    /// </summary>
    private static async Task<HashSet<string>> FazSeAnciao(BaseDados bd, Eu eu, Mudanca[] mudancas)
    {
        var minha = mudancas.FirstOrDefault(m => m.Tipo == "pessoa" && m.Id == eu.Conta.PessoaId);
        if (minha?.Dados is not { ValueKind: JsonValueKind.Object } d || !Eu.Anciao(d.GetRawText())) return [];
        var fichas = await bd.Registos.AsNoTracking().Where(r => r.CongregacaoId == eu.Congregacao && r.Tipo == "pessoa" && r.Dados != null).Select(r => new { r.Id, r.Dados }).ToListAsync();
        if (fichas.Any(f => f.Id == minha.Id && Eu.Anciao(f.Dados)) || !fichas.Any(f => f.Id != minha.Id && Eu.Anciao(f.Dados))) return [];
        return [$"pessoa/{minha.Id}"];
    }

    /// <summary>
    /// Apagar uma pessoa apaga mesmo. Saem as ausências, as respostas, as indicações e o histórico dela. Onde dirigiu ou teve um território
    /// fica o nome escrito, para o programa não ficar com buracos. Faz-se aqui porque o aparelho que a tirou pode não ter
    /// acesso aos meses nem aos territórios.
    /// </summary>
    private static async Task Esquecer(BaseDados bd, Eu eu, Congregacao congregacao, Dictionary<string, string> tirados, DateTimeOffset agora)
    {
        var ids = tirados.Keys.ToArray();
        await bd.Antigos.Where(a => a.CongregacaoId == eu.Congregacao && a.Tipo == "pessoa" && ids.Contains(a.Id)).ExecuteDeleteAsync();
        foreach (var r in await bd.Registos.Where(r => r.CongregacaoId == eu.Congregacao && r.Dados != null && r.Tipo != "pessoa" && r.Tipo != "cargo").ToListAsync())
        {
            if (!ids.Any(i => r.Dados!.Contains(i, StringComparison.Ordinal))) continue;
            var dados = JsonNode.Parse(r.Dados!)!;
            var dela = DaPessoa.Contains(r.Tipo) && (((string?)dados["pessoa"] is { } p && tirados.ContainsKey(p)) || (r.Tipo == "limite" && (string?)dados["com"] is { } outra && tirados.ContainsKey(outra)));
            if (!dela && !PorNome(dados, tirados)) continue;
            r.Dados = dela ? null : dados.ToJsonString();
            r.Versao = ++congregacao.Relogio;
            r.Alterado = agora;
            r.AlteradoPor = eu.Conta.Id;
            if (dela) await bd.Antigos.Where(a => a.CongregacaoId == eu.Congregacao && a.Tipo == r.Tipo && a.Id == r.Id).ExecuteDeleteAsync();
        }
        await bd.SaveChangesAsync();
    }

    /// <summary>Troca {"d": id} por {"t": nome} em qualquer sítio do registo, e tira o id de onde só há o id.</summary>
    private static bool PorNome(JsonNode n, Dictionary<string, string> tirados)
    {
        var mudou = false;
        if (n is JsonArray l) { foreach (var x in l) if (x is not null) mudou |= PorNome(x, tirados); return mudou; }
        if (n is not JsonObject o) return false;
        foreach (var (k, v) in o.ToArray())
        {
            if (v is JsonValue j && j.TryGetValue<string>(out var t) && tirados.TryGetValue(t, out var nome))
            {
                if (k == "d") { o.Remove("d"); o.Remove("a"); o["t"] = nome; mudou = true; }
                else if (k is "responsavel" or "ajudante") { o.Remove(k); mudou = true; }
            }
            else if (v is not null) mudou |= PorNome(v, tirados);
        }
        return mudou;
    }

    /// <summary>O que não faz falta guardar do passado.</summary>
    private static async Task Arrumar(BaseDados bd, Eu eu, Mudanca[] mudancas)
    {
        var soltas = mudancas.Where(m => DaPessoa.Contains(m.Tipo) && m.Dados is not { ValueKind: not JsonValueKind.Null }).Select(m => m.Id!).ToArray();
        if (soltas.Length > 0) await bd.Antigos.Where(a => a.CongregacaoId == eu.Congregacao && DaPessoa.Contains(a.Tipo) && soltas.Contains(a.Id)).ExecuteDeleteAsync();

        foreach (var m in mudancas.Where(m => m.Base > 0))
        {
            var limite = await bd.Antigos.Where(a => a.CongregacaoId == eu.Congregacao && a.Tipo == m.Tipo && a.Id == m.Id).OrderByDescending(a => a.Numero).Skip(MaxVersoes).Select(a => (long?)a.Numero).FirstOrDefaultAsync();
            if (limite is not null) await bd.Antigos.Where(a => a.CongregacaoId == eu.Congregacao && a.Tipo == m.Tipo && a.Id == m.Id && a.Numero <= limite).ExecuteDeleteAsync();
        }
    }

    private static async Task<object> Antigos(string tipo, string id, HttpContext c, BaseDados bd)
    {
        var eu = c.Eu();
        if (!Acessos.PodeEscrever(tipo, eu.Pode)) throw new Recusa(403, "A tua conta não tem acesso a isto.");
        var lista = await bd.Antigos.AsNoTracking().Where(a => a.CongregacaoId == eu.Congregacao && a.Tipo == tipo && a.Id == id).OrderByDescending(a => a.Numero).ToListAsync();
        return lista.Select(a => new { numero = a.Numero, guardado = a.Guardado, dados = JsonNode.Parse(a.Dados) });
    }
}
