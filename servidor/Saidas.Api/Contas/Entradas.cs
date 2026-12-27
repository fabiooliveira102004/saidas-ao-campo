using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Google.Apis.Auth;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Saidas.Api.Dados;

namespace Saidas.Api.Contas;

public sealed record PedidoCriar(string? Codigo, string? Congregacao, string? Pessoa, string? Email, string? Senha);
public sealed record PedidoEntrar(string? Email, string? Senha);
public sealed record PedidoGoogle(string? Credencial);
public sealed record PedidoConvite(string? Convite, string? Senha);
public sealed record PedidoSenha(string? Atual, string? Nova);
public sealed record PedidoConta(string? Email, string[]? Pode);

/// <summary>Confirma que a credencial vem mesmo do Google e foi pedida por esta app.</summary>
public interface IGoogle
{
    string? IdCliente { get; }
    Task<string?> EmailConfirmado(string credencial);
}

internal sealed class GoogleVerdadeiro(IConfiguration definicoes) : IGoogle
{
    public string? IdCliente { get; } = definicoes["Google:IdCliente"] is { Length: > 0 } id ? id : null;

    public async Task<string?> EmailConfirmado(string credencial)
    {
        if (IdCliente is null) return null;
        try
        {
            var dados = await GoogleJsonWebSignature.ValidateAsync(credencial, new() { Audience = [IdCliente] });
            return dados.EmailVerified ? dados.Email : null;
        }
        catch (InvalidJwtException)
        {
            return null;
        }
    }
}

internal static class Entradas
{
    private const int DiasDoConvite = 14;
    private const string Errado = "O email ou a palavra-passe não estão certos. Depois de oito enganos seguidos é preciso esperar 15 minutos.";
    private static readonly PasswordHasher<Utilizador> Cifra = new();
    private static readonly Utilizador Ninguem = new() { PessoaId = "" };
    // Gasta o mesmo tempo quando o email não existe, para não se descobrir quem tem conta.
    private static readonly string SenhaFalsa = Cifra.HashPassword(Ninguem, Guid.NewGuid().ToString());

    public static void Mapear(RouteGroupBuilder api)
    {
        var fora = api.MapGroup("").RequireRateLimiting("entrar");
        fora.MapPost("/criar", Criar);
        fora.MapPost("/entrar", Entrar);
        fora.MapPost("/entrar/google", EntrarComGoogle);
        fora.MapPost("/convite/ver", VerConvite);
        fora.MapPost("/convite/aceitar", AceitarConvite);
        api.MapGet("/sessao", Sessao);

        var dentro = api.MapGroup("").AddEndpointFilter<ComSessao>();
        dentro.MapPost("/sair", async (HttpContext c, SignInManager<Utilizador> entrada) =>
        {
            await entrada.SignOutAsync();
            // As fotografias dos locais ficavam guardadas no navegador de quem já saiu.
            c.Response.Headers["Clear-Site-Data"] = "\"cache\"";
            return Results.Ok(new { bem = true });
        });
        dentro.MapPost("/senha", MudarSenha).RequireRateLimiting("entrar");
        dentro.MapGet("/contas", Listar);
        dentro.MapPut("/contas/{pessoa}", Guardar);
        dentro.MapPost("/contas/{pessoa}/convite", NovoConvite);
        dentro.MapDelete("/contas/{pessoa}", Tirar);
        dentro.MapPost("/apagar-tudo", ApagarTudo).RequireRateLimiting("entrar");
    }

    private static string Resumo(string t) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(t)));
    private static bool Iguais(string a, string b) => CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(a)), SHA256.HashData(Encoding.UTF8.GetBytes(b)));

    private static string LerEmail(string? t)
    {
        var e = t?.Trim() ?? "";
        if (e.Length > 120 || !System.Net.Mail.MailAddress.TryCreate(e, out var m) || m.Address != e || !m.Host.Contains('.')) throw new Recusa(400, "Esse email não parece estar certo.");
        return e.ToLowerInvariant();
    }

    private static string LerSenha(string? s) => s switch
    {
        null or { Length: < 8 } => throw new Recusa(400, "A palavra-passe tem de ter pelo menos 8 caracteres."),
        { Length: > 128 } => throw new Recusa(400, "A palavra-passe é demasiado comprida."),
        _ => s,
    };

    private static void Confirmar(IdentityResult r)
    {
        if (r.Succeeded) return;
        var repetido = r.Errors.Any(e => e.Code is "DuplicateEmail" or "DuplicateUserName");
        throw new Recusa(repetido ? 409 : 400, repetido ? "Esse email já tem conta. Usa outro." : "Essa palavra-passe é demasiado fácil. Escolhe outra.");
    }

    private static async Task<object> Sessao(HttpContext c, BaseDados bd, UserManager<Utilizador> contas, IGoogle google, IConfiguration definicoes)
    {
        var eu = await Eu.Ler(c, bd, contas);
        var pedeCodigo = !string.IsNullOrEmpty(definicoes["ChaveCriacao"]);
        if (eu is null) return new { ligado = false, google = google.IdCliente, pedeCodigo };
        var nome = await bd.Congregacoes.Where(x => x.Id == eu.Congregacao).Select(x => x.Nome).SingleAsync();
        return new { ligado = true, google = google.IdCliente, pedeCodigo, eu = new { pessoa = eu.Conta.PessoaId, email = eu.Conta.Email, pode = eu.Pode, ve = await Registos.Meu.QueVe(bd, eu.Congregacao, eu.Conta.PessoaId, eu.Pode.Contains(Acessos.Contas)), temSenha = eu.Conta.PasswordHash is not null }, congregacao = nome };
    }

    private static async Task Abrir(SignInManager<Utilizador> entrada, UserManager<Utilizador> contas, Utilizador conta, TimeProvider relogio)
    {
        conta.UltimaEntrada = relogio.GetUtcNow();
        await contas.UpdateAsync(conta);
        await entrada.SignInAsync(conta, isPersistent: true);
    }

    private static async Task<object> Criar(PedidoCriar p, BaseDados bd, UserManager<Utilizador> contas, SignInManager<Utilizador> entrada, IConfiguration definicoes, TimeProvider relogio)
    {
        var codigo = definicoes["ChaveCriacao"];
        if (!string.IsNullOrEmpty(codigo) && !Iguais(p.Codigo?.Trim() ?? "", codigo)) throw new Recusa(403, "O código de criação não está certo.");
        var nome = p.Congregacao?.Trim() ?? "";
        if (nome.Length is 0 or > 120) throw new Recusa(400, "Falta o nome da congregação.");
        if (!Registos.Sincronizar.IdValido(p.Pessoa)) throw new Recusa(400, "Pedido inválido.");
        var (email, senha) = (LerEmail(p.Email), LerSenha(p.Senha));

        await using var tudo = await bd.Database.BeginTransactionAsync();
        var agora = relogio.GetUtcNow();
        var congregacao = new Congregacao { Nome = nome, Criada = agora };
        bd.Add(congregacao);
        await bd.SaveChangesAsync();
        var conta = new Utilizador { CongregacaoId = congregacao.Id, PessoaId = p.Pessoa!, UserName = email, Email = email, Criado = agora };
        Confirmar(await contas.CreateAsync(conta, senha));
        Confirmar(await contas.AddClaimsAsync(conta, Acessos.Todos.Select(a => new Claim(Acessos.Claim, a))));
        await tudo.CommitAsync();
        await Abrir(entrada, contas, conta, relogio);
        return new { bem = true };
    }

    private static async Task<object> Entrar(PedidoEntrar p, UserManager<Utilizador> contas, SignInManager<Utilizador> entrada, TimeProvider relogio)
    {
        var conta = string.IsNullOrWhiteSpace(p.Email) || p.Email.Length > 120 ? null : await contas.FindByEmailAsync(p.Email.Trim());
        var senha = p.Senha is { Length: <= 128 } s ? s : "";
        if (conta?.PasswordHash is null)
        {
            Cifra.VerifyHashedPassword(Ninguem, SenhaFalsa, senha);
            throw new Recusa(401, Errado);
        }
        var r = await entrada.CheckPasswordSignInAsync(conta, senha, lockoutOnFailure: true);
        // A resposta é a mesma quando a conta está em espera. Se fosse outra, dizia a quem perguntasse que o email tem conta.
        if (!r.Succeeded) throw new Recusa(401, Errado);
        await Abrir(entrada, contas, conta, relogio);
        return new { bem = true };
    }

    private static async Task<object> EntrarComGoogle(PedidoGoogle p, IGoogle google, UserManager<Utilizador> contas, SignInManager<Utilizador> entrada, TimeProvider relogio)
    {
        var email = await google.EmailConfirmado(p.Credencial ?? "") ?? throw new Recusa(401, "O Google não confirmou a entrada. Tenta outra vez.");
        var conta = await contas.FindByEmailAsync(email) ?? throw new Recusa(403, "Esse email ainda não está na lista. Pede a quem faz o programa para o juntar.");
        await Abrir(entrada, contas, conta, relogio);
        return new { bem = true };
    }

    private static async Task<(Convite, Utilizador)> LerConvite(BaseDados bd, string? t, TimeProvider relogio)
    {
        var resumo = Resumo(t ?? "");
        var agora = relogio.GetUtcNow();
        var convite = await bd.Convites.SingleOrDefaultAsync(c => c.Resumo == resumo && c.Expira > agora)
            ?? throw new Recusa(404, "Este convite já foi usado ou passou do prazo. Pede outro a quem to enviou.");
        return (convite, await bd.Users.SingleAsync(u => u.Id == convite.UtilizadorId));
    }

    private static async Task<object> VerConvite(PedidoConvite p, BaseDados bd, TimeProvider relogio)
    {
        var (_, conta) = await LerConvite(bd, p.Convite, relogio);
        var congregacao = await bd.Congregacoes.Where(x => x.Id == conta.CongregacaoId).Select(x => x.Nome).SingleAsync();
        return new { email = conta.Email, congregacao, novo = conta.PasswordHash is null };
    }

    private static async Task<object> AceitarConvite(PedidoConvite p, BaseDados bd, UserManager<Utilizador> contas, SignInManager<Utilizador> entrada, TimeProvider relogio)
    {
        var senha = LerSenha(p.Senha);
        await using var tudo = await bd.Database.BeginTransactionAsync();
        var (convite, conta) = await LerConvite(bd, p.Convite, relogio);
        // Quem apaga o convite é quem o usa. Dois toques ao mesmo tempo só valem uma vez.
        if (await bd.Convites.Where(c => c.Resumo == convite.Resumo).ExecuteDeleteAsync() != 1) throw new Recusa(404, "Este convite já foi usado.");
        bd.Entry(convite).State = EntityState.Detached;
        if (conta.PasswordHash is not null) Confirmar(await contas.RemovePasswordAsync(conta));
        // Juntar a palavra-passe muda o selo de segurança e fecha as sessões abertas noutros aparelhos.
        Confirmar(await contas.AddPasswordAsync(conta, senha));
        await contas.SetLockoutEndDateAsync(conta, null);
        await contas.ResetAccessFailedCountAsync(conta);
        await tudo.CommitAsync();
        await Abrir(entrada, contas, conta, relogio);
        return new { bem = true };
    }

    private static async Task<object> MudarSenha(PedidoSenha p, HttpContext c, UserManager<Utilizador> contas, SignInManager<Utilizador> entrada)
    {
        var conta = c.Eu().Conta;
        var nova = LerSenha(p.Nova);
        if (conta.PasswordHash is null) Confirmar(await contas.AddPasswordAsync(conta, nova));
        else
        {
            await ExigirSenha(entrada, conta, p.Atual, "A palavra-passe atual não está certa.");
            Confirmar(await contas.ChangePasswordAsync(conta, p.Atual!, nova));
        }
        await entrada.RefreshSignInAsync(conta);
        return new { bem = true };
    }

    private static async Task ExigirSenha(SignInManager<Utilizador> entrada, Utilizador conta, string? senha, string mensagem)
    {
        var r = await entrada.CheckPasswordSignInAsync(conta, senha is { Length: <= 128 } s ? s : "", lockoutOnFailure: true);
        if (r.IsLockedOut) throw new Recusa(429, "Foram muitas tentativas. Espera 15 minutos e tenta outra vez.");
        if (!r.Succeeded) throw new Recusa(403, mensagem);
    }

    private static async Task<object> Listar(HttpContext c, BaseDados bd, TimeProvider relogio)
    {
        var eu = c.Eu();
        eu.Exigir(Acessos.Contas);
        var agora = relogio.GetUtcNow();
        var lista = await bd.Users.Where(u => u.CongregacaoId == eu.Congregacao)
            .Select(u => new
            {
                pessoa = u.PessoaId, email = u.Email, ultimaEntrada = u.UltimaEntrada,
                convite = bd.Convites.Any(x => x.UtilizadorId == u.Id && x.Expira > agora),
                pode = bd.UserClaims.Where(x => x.UserId == u.Id && x.ClaimType == Acessos.Claim).Select(x => x.ClaimValue!).ToList(),
            }).ToListAsync();
        return lista;
    }

    /// <summary>Tranca as contas que gerem, para dois pedidos ao mesmo tempo não deixarem a congregação sem ninguém.</summary>
    private static async Task FicaAlguem(BaseDados bd, Guid congregacao, Guid menos)
    {
        await bd.Database.ExecuteSqlAsync($"""select 1 from "Congregacoes" where "Id" = {congregacao} for update""");
        var ha = await bd.UserClaims.AnyAsync(x => x.ClaimType == Acessos.Claim && x.ClaimValue == Acessos.Contas && x.UserId != menos && bd.Users.Any(u => u.Id == x.UserId && u.CongregacaoId == congregacao && u.UltimaEntrada != null));
        if (!ha) throw new Recusa(409, "Tem de ficar pelo menos uma pessoa a gerir as contas.");
    }

    private static async Task<Utilizador?> ContaDe(BaseDados bd, Eu eu, string pessoa) =>
        await bd.Users.SingleOrDefaultAsync(u => u.CongregacaoId == eu.Congregacao && u.PessoaId == pessoa);

    private static async Task<object> Guardar(string pessoa, PedidoConta p, HttpContext c, BaseDados bd, UserManager<Utilizador> contas, TimeProvider relogio)
    {
        var eu = c.Eu();
        eu.Exigir(Acessos.Contas);
        var email = LerEmail(p.Email);
        var pode = (p.Pode ?? []).Distinct().ToArray();
        if (pode.Except(Acessos.Todos).Any()) throw new Recusa(400, "Pedido inválido.");
        if (!await bd.Registos.AnyAsync(r => r.CongregacaoId == eu.Congregacao && r.Tipo == "pessoa" && r.Id == pessoa && r.Dados != null))
            throw new Recusa(404, "Esta pessoa ainda não chegou ao servidor. Espera um momento e tenta outra vez.");

        await using var tudo = await bd.Database.BeginTransactionAsync();
        var conta = await ContaDe(bd, eu, pessoa);
        string? convite = null;
        if (conta is null)
        {
            conta = new Utilizador { CongregacaoId = eu.Congregacao, PessoaId = pessoa, UserName = email, Email = email, Criado = relogio.GetUtcNow() };
            Confirmar(await contas.CreateAsync(conta));
            convite = await FazerConvite(bd, conta, relogio);
        }
        else
        {
            if (!pode.Contains(Acessos.Contas)) await FicaAlguem(bd, eu.Congregacao, conta.Id);
            if (conta.Email != email)
            {
                conta.Email = conta.UserName = email;
                Confirmar(await contas.UpdateAsync(conta));
                // Com outro email, quem entrava com o antigo deixa de ter a sessão aberta.
                await contas.UpdateSecurityStampAsync(conta);
            }
        }
        var tinha = await bd.UserClaims.Where(x => x.UserId == conta.Id && x.ClaimType == Acessos.Claim).ToListAsync();
        bd.UserClaims.RemoveRange(tinha.Where(x => !pode.Contains(x.ClaimValue)));
        bd.UserClaims.AddRange(pode.Where(a => tinha.All(x => x.ClaimValue != a)).Select(a => new IdentityUserClaim<Guid> { UserId = conta.Id, ClaimType = Acessos.Claim, ClaimValue = a }));
        await bd.SaveChangesAsync();
        await tudo.CommitAsync();
        return new { convite };
    }

    private static async Task<string> FazerConvite(BaseDados bd, Utilizador conta, TimeProvider relogio)
    {
        var t = Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(16));
        await bd.Convites.Where(x => x.UtilizadorId == conta.Id).ExecuteDeleteAsync();
        bd.Add(new Convite { Resumo = Resumo(t), UtilizadorId = conta.Id, Expira = relogio.GetUtcNow().AddDays(DiasDoConvite) });
        await bd.SaveChangesAsync();
        return t;
    }

    private static async Task<object> NovoConvite(string pessoa, HttpContext c, BaseDados bd, TimeProvider relogio)
    {
        var eu = c.Eu();
        eu.Exigir(Acessos.Contas);
        var conta = await ContaDe(bd, eu, pessoa) ?? throw new Recusa(404, "Esta pessoa não tem conta.");
        await using var tudo = await bd.Database.BeginTransactionAsync();
        var convite = await FazerConvite(bd, conta, relogio);
        await tudo.CommitAsync();
        return new { convite };
    }

    private static async Task<object> Tirar(string pessoa, HttpContext c, BaseDados bd)
    {
        var eu = c.Eu();
        eu.Exigir(Acessos.Contas);
        await using var tudo = await bd.Database.BeginTransactionAsync();
        var conta = await ContaDe(bd, eu, pessoa) ?? throw new Recusa(404, "Esta pessoa não tem conta.");
        await FicaAlguem(bd, eu.Congregacao, conta.Id);
        bd.Remove(conta);
        await bd.SaveChangesAsync();
        await tudo.CommitAsync();
        return new { bem = true };
    }

    private static async Task<object> ApagarTudo(PedidoSenha p, HttpContext c, BaseDados bd, SignInManager<Utilizador> entrada)
    {
        var eu = c.Eu();
        // Quem só administra as contas não pode guardar uma cópia, e por isso também não apaga o trabalho dos outros.
        foreach (var a in Acessos.Todos) eu.Exigir(a);
        if (eu.Conta.PasswordHash is null) throw new Recusa(400, "Escolhe primeiro uma palavra-passe, para confirmar que és tu.");
        await ExigirSenha(entrada, eu.Conta, p.Atual, "A palavra-passe não está certa.");
        await bd.Congregacoes.Where(x => x.Id == eu.Congregacao).ExecuteDeleteAsync();
        await entrada.SignOutAsync();
        return new { bem = true };
    }
}
