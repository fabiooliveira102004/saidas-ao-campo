using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Saidas.Api.Contas;
using Saidas.Api.Dados;

namespace Saidas.Api.Registos;

public sealed record PedidoVista(string[]? Ve);

/// <summary>
/// O que cada cargo vê na app. É quem administra as contas que o escolhe, e guarda-se à parte dos outros registos, por isso
/// nunca segue na sincronização nem pode ser mudado por ela. Só fica guardado o cargo que alguém mexeu.
/// </summary>
internal static class Vistas
{
    public const string Tipo = "vista";
    private const string Publicador = "publicador", NaoBatizado = "nao-batizado", Inativo = "inativo";
    private static readonly string[] DeSempre = [Publicador, NaoBatizado, Inativo], SoBatizados = [Acessos.Anciao, "servo", "pioneiro-auxiliar", "pioneiro-regular", "pioneiro-especial"];

    public static void Mapear(RouteGroupBuilder api)
    {
        var dentro = api.MapGroup("/vistas").AddEndpointFilter<ComSessao>();
        dentro.MapGet("", Listar);
        dentro.MapPut("/{cargo}", Guardar).RequireRateLimiting("designar");
    }

    /// <summary>
    /// Os cargos que contam para o que esta pessoa vê. Toda a gente é publicador, publicador não batizado ou inativo, e quem é
    /// ancião, servo ou pioneiro é sempre publicador. É a mesma regra de cargos.ts, na app.
    /// </summary>
    public static HashSet<string> QueContam(IReadOnlySet<string> cargos)
    {
        var batizado = cargos.Any(SoBatizados.Contains);
        if (!batizado && cargos.Contains(Inativo)) return [Inativo];
        return [.. cargos.Except(DeSempre), !batizado && cargos.Contains(NaoBatizado) ? NaoBatizado : Publicador];
    }

    /// <summary>Junta-se o que cada um dos cargos vê. Um cargo a mais nunca tira nada a ninguém.</summary>
    public static HashSet<string> De(IReadOnlySet<string> cargos, IReadOnlyDictionary<string, string[]> mudadas) =>
        [.. QueContam(cargos).SelectMany(c => mudadas.TryGetValue(c, out var v) ? v : Acessos.VistasDeCostume(c))];

    /// <summary>O que cada cargo vê, dos que alguém mudou. Uma vista que já não exista é como se lá não estivesse.</summary>
    public static async Task<Dictionary<string, string[]>> Mudadas(BaseDados bd, Guid congregacao) =>
        (await bd.Registos.AsNoTracking().Where(r => r.CongregacaoId == congregacao && r.Tipo == Tipo && r.Dados != null).Select(r => new { r.Id, r.Dados }).ToListAsync())
            .ToDictionary(r => r.Id, r => ((JsonNode.Parse(r.Dados!) as JsonObject)?["ve"] as JsonArray ?? []).Select(x => x is JsonValue v && v.TryGetValue<string>(out var t) ? t : "").Where(Acessos.Vistas.Contains).ToArray());

    private static async Task<object> Listar(HttpContext c, BaseDados bd)
    {
        var eu = c.Eu();
        eu.Exigir(Acessos.Contas);
        // Quem só administra as contas não recebe os cargos. Aqui vão os nomes deles, sem dizer quem os tem.
        var cargos = (await bd.Registos.AsNoTracking().Where(r => r.CongregacaoId == eu.Congregacao && r.Tipo == "cargo" && r.Dados != null).Select(r => new { r.Id, r.Dados }).ToListAsync())
            .Select(r => { var d = JsonNode.Parse(r.Dados!)!.AsObject(); d["id"] = r.Id; return d; });
        return new { mudadas = await Mudadas(bd, eu.Congregacao), cargos };
    }

    private static async Task<object> Guardar(string cargo, PedidoVista p, HttpContext c, BaseDados bd, TimeProvider relogio)
    {
        var eu = c.Eu();
        eu.Exigir(Acessos.Contas);
        if (!Sincronizar.IdValido(cargo) || p.Ve?.Any(v => !Acessos.Vistas.Contains(v)) is true) throw new Recusa(400, "Pedido inválido.");
        if (!DeSempre.Contains(cargo) && !await bd.Registos.AnyAsync(r => r.CongregacaoId == eu.Congregacao && r.Tipo == "cargo" && r.Id == cargo && r.Dados != null)) throw new Recusa(404, "Esse cargo já não existe.");
        await Meu.Escrever(bd, eu, relogio, async (por) =>
        {
            var r = await bd.Registos.SingleOrDefaultAsync(x => x.CongregacaoId == eu.Congregacao && x.Tipo == Tipo && x.Id == cargo);
            // Sem lista volta ao costume.
            if (r is null) { if (p.Ve is null) return; r = new Registo { CongregacaoId = eu.Congregacao, Tipo = Tipo, Id = cargo }; bd.Add(r); }
            por(r, p.Ve is null ? null : new JsonObject { ["ve"] = new JsonArray([.. Acessos.Vistas.Where(p.Ve.Contains).Select(v => (JsonNode)v)]) });
        });
        return new { bem = true };
    }
}
