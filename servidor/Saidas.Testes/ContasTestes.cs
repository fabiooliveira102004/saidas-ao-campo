using System.Net;
using System.Text.Json.Nodes;
using Xunit;

namespace Saidas.Testes;

public class ContasTestes(Servidor s)
{
    private static readonly HttpMethod Get = HttpMethod.Get, Post = HttpMethod.Post, Put = HttpMethod.Put, Delete = HttpMethod.Delete;

    [Fact]
    public async Task Criar_pede_o_codigo_e_uma_senha_a_serio()
    {
        var a = s.NovoAparelho();
        await a.Recusa(HttpStatusCode.Forbidden, Post, "/criar", new { codigo = "errado", congregacao = "X", pessoa = "p", email = "a@b.pt", senha = "uma senha boa" });
        await a.Recusa(HttpStatusCode.BadRequest, Post, "/criar", new { codigo = "codigo-de-teste", congregacao = "X", pessoa = "p", email = "a@b.pt", senha = "curta" });
        await a.Recusa(HttpStatusCode.BadRequest, Post, "/criar", new { codigo = "codigo-de-teste", congregacao = "X", pessoa = "p", email = "nao e email", senha = "uma senha boa" });
        Assert.False((bool)(await a.Bem(Get, "/sessao"))["ligado"]!);
        var email = await a.Criar();
        var sessao = await a.Bem(Get, "/sessao");
        Assert.True((bool)sessao["ligado"]!);
        // Quem cria a congregação administra-a, por isso tem tudo e ainda as indicações dos anciãos.
        Assert.Equal([.. Saidas.Api.Contas.Acessos.Todos.Append("anciao").Order()], sessao["eu"]!["pode"]!.AsArray().Select(x => (string)x!).Order());
        await s.NovoAparelho().Recusa(HttpStatusCode.Conflict, Post, "/criar", new { codigo = "codigo-de-teste", congregacao = "X", pessoa = "p", email, senha = "uma senha boa" });
    }

    [Fact]
    public async Task Entrar_nao_diz_se_o_email_existe_e_bloqueia_ao_fim_de_oito_erros()
    {
        var email = await s.NovoAparelho().Criar();
        var b = s.NovoAparelho();
        var (e1, r1) = await b.Pedir(Post, "/entrar", new { email, senha = "errada" });
        var (e2, r2) = await b.Pedir(Post, "/entrar", new { email = "ninguem@exemplo.pt", senha = "errada" });
        Assert.Equal((e1, (string?)r1!["erro"]), (e2, (string?)r2!["erro"]));
        await b.Bem(Post, "/entrar", new { email = email.ToUpperInvariant(), senha = "uma senha boa" });
        for (var i = 0; i < 8; i++) await b.Pedir(Post, "/entrar", new { email, senha = "errada" });
        // Nem com a palavra-passe certa, e sem dizer que a conta está em espera, senão sabia-se quem tem conta.
        await b.Recusa(HttpStatusCode.Unauthorized, Post, "/entrar", new { email, senha = "uma senha boa" });
        var (_, comConta) = await b.Pedir(Post, "/entrar", new { email, senha = "outra coisa" });
        var (_, semConta) = await b.Pedir(Post, "/entrar", new { email = Aparelho.NovoEmail(), senha = "outra coisa" });
        Assert.Equal(semConta!.ToJsonString(), comConta!.ToJsonString());
    }

    [Fact]
    public async Task Juntar_um_email_cria_a_conta_e_o_convite_so_vale_uma_vez()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        await pai.Recusa(HttpStatusCode.NotFound, Put, "/contas/nao-existe", new { email = "a@b.pt", pode = Array.Empty<string>() });
        await pai.Trocar(("pessoa", "ana", 0, new { nome = "Ana" }));
        var email = Aparelho.NovoEmail();
        var convite = (string)(await pai.Bem(Put, "/contas/ana", new { email, pode = Array.Empty<string>() }))["convite"]!;
        var conta = (await pai.Bem(Get, "/contas")).AsArray().Single(x => (string)x!["pessoa"]! == "ana")!;
        Assert.True((bool)conta["convite"]!);
        Assert.Null(conta["ultimaEntrada"]);

        var ana = s.NovoAparelho();
        Assert.Equal(email, (string)(await ana.Bem(Post, "/convite/ver", new { convite }))["email"]!);
        await ana.Bem(Post, "/convite/aceitar", new { convite, senha = "senha da ana" });
        Assert.Equal("ana", (string)(await ana.Bem(Get, "/sessao"))["eu"]!["pessoa"]!);
        await s.NovoAparelho().Recusa(HttpStatusCode.NotFound, Post, "/convite/aceitar", new { convite, senha = "senha de outro" });

        // Um convite novo serve para quem se esqueceu da palavra-passe. O anterior deixa de valer.
        var um = (string)(await pai.Bem(Post, "/contas/ana/convite"))["convite"]!;
        var dois = (string)(await pai.Bem(Post, "/contas/ana/convite"))["convite"]!;
        await ana.Recusa(HttpStatusCode.NotFound, Post, "/convite/ver", new { convite = um });
        await ana.Bem(Post, "/convite/aceitar", new { convite = dois, senha = "senha nova da ana" });
        await s.NovoAparelho().Recusa(HttpStatusCode.Unauthorized, Post, "/entrar", new { email, senha = "senha da ana" });
        await s.NovoAparelho().Bem(Post, "/entrar", new { email, senha = "senha nova da ana" });
    }

    [Fact]
    public async Task O_Google_so_deixa_entrar_quem_esta_na_lista()
    {
        var pai = s.NovoAparelho();
        var email = await pai.Criar();
        var b = s.NovoAparelho();
        await b.Recusa(HttpStatusCode.Unauthorized, Post, "/entrar/google", new { credencial = "ma" });
        await b.Recusa(HttpStatusCode.Forbidden, Post, "/entrar/google", new { credencial = "bom:estranho@exemplo.pt" });
        await b.Bem(Post, "/entrar/google", new { credencial = $"bom:{email}" });
        Assert.Equal("pai", (string)(await b.Bem(Get, "/sessao"))["eu"]!["pessoa"]!);
    }

    [Fact]
    public async Task Ninguem_mexe_em_contas_sem_acesso_nem_noutra_congregacao()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        var ajudante = await pai.ComConta(s, "ajudante", "programa", "pessoas");
        await ajudante.Recusa(HttpStatusCode.Forbidden, Get, "/contas");
        await ajudante.Recusa(HttpStatusCode.Forbidden, Put, "/contas/ajudante", new { email = "a@b.pt", pode = new[] { "contas" } });
        await ajudante.Recusa(HttpStatusCode.Forbidden, Post, "/apagar-tudo", new { atual = "outra senha boa" });
        // Quem mexe em pessoas não pode, por essa via, apagar quem tem conta.
        await ajudante.Trocar();
        Assert.Equal("pessoa/ajudante", (string)(await ajudante.Trocar(("pessoa", "ajudante", 1, null)))["recusados"]!.AsArray().Single()!);

        var outra = s.NovoAparelho();
        await outra.Criar("outro");
        await outra.Recusa(HttpStatusCode.NotFound, Delete, "/contas/ajudante");
        await outra.Recusa(HttpStatusCode.NotFound, Post, "/contas/ajudante/convite");
        Assert.Single((await outra.Bem(Get, "/contas")).AsArray());
        Assert.Empty((await outra.Trocar())["novos"]!.AsArray());
    }

    [Fact]
    public async Task Fica_sempre_alguem_a_gerir_e_tirar_o_acesso_vale_logo()
    {
        var pai = s.NovoAparelho();
        var email = await pai.Criar();
        await pai.Trocar(("pessoa", "pai", 0, new { nome = "Pai" }));
        await pai.Recusa(HttpStatusCode.Conflict, Put, "/contas/pai", new { email, pode = new[] { "programa" } });
        await pai.Recusa(HttpStatusCode.Conflict, Delete, "/contas/pai");
        var filho = await pai.ComConta(s, "filho", "contas", "programa");
        Assert.NotEmpty((await filho.Bem(Get, "/contas")).AsArray());
        await pai.Bem(Delete, "/contas/filho");
        await filho.Recusa(HttpStatusCode.Unauthorized, Get, "/contas");
        // Dar o acesso a quem ainda não aceitou o convite não chega para o dono poder sair.
        await pai.Trocar(("pessoa", "novo", 0, new { nome = "Novo" }));
        await pai.Bem(Put, "/contas/novo", new { email = Aparelho.NovoEmail(), pode = new[] { "contas" } });
        await pai.Recusa(HttpStatusCode.Conflict, Delete, "/contas/pai");
    }

    [Fact]
    public async Task Mudar_a_senha_pede_a_atual_e_apagar_tudo_apaga_mesmo()
    {
        var pai = s.NovoAparelho();
        var email = await pai.Criar();
        await pai.Recusa(HttpStatusCode.Forbidden, Post, "/senha", new { atual = "errada", nova = "senha muito nova" });
        await pai.Bem(Post, "/senha", new { atual = "uma senha boa", nova = "senha muito nova" });
        Assert.True((bool)(await pai.Bem(Get, "/sessao"))["ligado"]!);
        await pai.Recusa(HttpStatusCode.Forbidden, Post, "/apagar-tudo", new { atual = "uma senha boa" });
        await pai.Bem(Post, "/apagar-tudo", new { atual = "senha muito nova" });
        await s.NovoAparelho().Recusa(HttpStatusCode.Unauthorized, Post, "/entrar", new { email, senha = "senha muito nova" });
    }

    [Fact]
    public async Task Pedidos_de_outros_sites_e_sem_sessao_ficam_a_porta()
    {
        var a = s.NovoAparelho();
        foreach (var (m, c) in new[] { (Post, "/sincronizar"), (Get, "/meu"), (Get, "/contas"), (Put, "/meu/ausencias"), (Put, "/meu/lembrete"), (Get, "/antigos/mes/2026-12"), (Post, "/apagar-tudo"), (Post, "/senha"), (Post, "/sair") })
            await a.Recusa(HttpStatusCode.Unauthorized, m, c, m == Get ? null : new { });
        await a.Criar();
        a.Http.DefaultRequestHeaders.Remove("X-Saidas");
        await a.Recusa(HttpStatusCode.Forbidden, Post, "/sair");
        await a.Recusa(HttpStatusCode.NotFound, Get, "/nao-existe");
        using var r = await a.Http.GetAsync("/api/sessao", TestContext.Current.CancellationToken);
        Assert.Contains("frame-ancestors 'none'", r.Headers.GetValues("Content-Security-Policy").Single(), StringComparison.Ordinal);
        Assert.Equal("no-store", r.Headers.CacheControl!.ToString());
    }
}
