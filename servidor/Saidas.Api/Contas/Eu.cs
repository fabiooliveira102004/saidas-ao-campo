using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Saidas.Api.Dados;

namespace Saidas.Api.Contas;

/// <summary>Quem fez o pedido. Os acessos leem-se da base de dados em cada pedido, para uma mudança valer logo.</summary>
public sealed class Eu
{
    public required Utilizador Conta { get; init; }
    public required string[] Pode { get; init; }
    public Guid Congregacao => Conta.CongregacaoId;

    public void Exigir(string acesso)
    {
        if (!Pode.Contains(acesso)) throw new Recusa(403, "A tua conta não tem acesso a isto.");
    }

    private static async Task<bool> EAnciao(BaseDados bd, Guid congregacao, string pessoa) =>
        await bd.Registos.AsNoTracking().Where(r => r.CongregacaoId == congregacao && r.Tipo == "pessoa" && r.Id == pessoa && r.Dados != null).Select(r => r.Dados).SingleOrDefaultAsync() is { } dados && Anciao(dados);
    /// <summary>A ficha diz que é ancião.</summary>
    public static bool Anciao(string? ficha) => ficha is not null && JsonNode.Parse(ficha) is JsonObject o && o["cargos"] is JsonArray l && l.Any(c => c is JsonValue v && v.TryGetValue<string>(out var t) && t == Acessos.Anciao);

    public static async Task<Eu?> Ler(HttpContext contexto, BaseDados bd, UserManager<Utilizador> contas)
    {
        if (contexto.User.Identity?.IsAuthenticated != true) return null;
        var conta = await contas.GetUserAsync(contexto.User);
        if (conta is null) return null;
        var pode = await bd.UserClaims.Where(c => c.UserId == conta.Id && c.ClaimType == Acessos.Claim).Select(c => c.ClaimValue!).ToArrayAsync();
        // As indicações sobre pessoas pedem um acesso que lide com elas e ainda uma de duas coisas, ser ancião na ficha ou administrar as contas.
        // Quem administra pode dar a si próprio qualquer acesso, por isso esconder-lhe isto era só fingir que não o via.
        if ((pode.Contains(Acessos.Pessoas) || pode.Contains(Acessos.Designacoes)) && (pode.Contains(Acessos.Contas) || await EAnciao(bd, conta.CongregacaoId, conta.PessoaId))) pode = [.. pode, Acessos.Anciao];
        return new Eu { Conta = conta, Pode = pode };
    }
}

/// <summary>Fecha todas as rotas de um grupo a quem não entrou e deixa o <see cref="Eu"/> pronto a usar.</summary>
internal sealed class ComSessao(UserManager<Utilizador> contas, BaseDados bd) : IEndpointFilter
{
    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext pedido, EndpointFilterDelegate seguinte)
    {
        pedido.HttpContext.Items[typeof(Eu)] = await Eu.Ler(pedido.HttpContext, bd, contas) ?? throw new Recusa(401, "A sessão acabou. Entra outra vez.");
        return await seguinte(pedido);
    }
}

internal static class ContextoExtensoes
{
    public static Eu Eu(this HttpContext c) => (Eu)c.Items[typeof(Eu)]!;
}
