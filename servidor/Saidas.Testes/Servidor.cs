using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Saidas.Api.Contas;
using Testcontainers.PostgreSql;
using Xunit;

[assembly: AssemblyFixture(typeof(Saidas.Testes.Servidor))]

namespace Saidas.Testes;

/// <summary>O servidor verdadeiro com um Postgres verdadeiro. Só o Google é a fingir.</summary>
public sealed class Servidor : WebApplicationFactory<Saidas.Api.Dados.BaseDados>, IAsyncLifetime
{
    private readonly PostgreSqlContainer _postgres = new PostgreSqlBuilder("postgres:18.6-alpine").Build();

    public async ValueTask InitializeAsync()
    {
        await _postgres.StartAsync();
        // Arranca já. Se cada grupo de testes o fizesse ao mesmo tempo, dois preparavam a base de dados um por cima do outro.
        _ = Server;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Production");
        builder.UseSetting("ConnectionStrings:Saidas", _postgres.GetConnectionString());
        builder.UseSetting("ChaveCriacao", "codigo-de-teste");
        builder.UseSetting("Limites:Entrar", "100000");
        builder.UseSetting("Limites:Tudo", "100000");
        builder.ConfigureTestServices(s => s.AddSingleton<IGoogle, GoogleAFingir>());
    }

    public override async ValueTask DisposeAsync()
    {
        await base.DisposeAsync();
        await _postgres.DisposeAsync();
        GC.SuppressFinalize(this);
    }

    public Aparelho NovoAparelho()
    {
        var c = CreateClient(new() { BaseAddress = new Uri("https://localhost"), AllowAutoRedirect = false });
        c.DefaultRequestHeaders.Add("X-Saidas", "1");
        return new Aparelho(c);
    }

    private sealed class GoogleAFingir : IGoogle
    {
        public string? IdCliente => "cliente-de-teste";
        public Task<string?> EmailConfirmado(string credencial) => Task.FromResult(credencial.StartsWith("bom:", StringComparison.Ordinal) ? credencial[4..] : null);
    }
}

/// <summary>Um telemóvel ou computador, com a sua sessão.</summary>
public sealed class Aparelho(HttpClient c)
{
    public HttpClient Http => c;
    public long Ate { get; set; }
    public string Acessos { get; set; } = "";
    public static string NovoEmail() => $"p{Guid.NewGuid():N}@exemplo.pt";

    public async Task<(HttpStatusCode Estado, JsonNode? Corpo)> Pedir(HttpMethod m, string caminho, object? corpo = null)
    {
        using var p = new HttpRequestMessage(m, $"/api{caminho}") { Content = corpo is null ? null : JsonContent.Create(corpo) };
        using var r = await c.SendAsync(p, TestContext.Current.CancellationToken);
        var t = await r.Content.ReadAsStringAsync(TestContext.Current.CancellationToken);
        return (r.StatusCode, t.Length > 0 && t[0] is '{' or '[' ? JsonNode.Parse(t) : null);
    }

    public async Task<JsonNode> Bem(HttpMethod m, string caminho, object? corpo = null)
    {
        var (estado, r) = await Pedir(m, caminho, corpo);
        Assert.True(estado == HttpStatusCode.OK, $"{m} {caminho} deu {estado} {r}");
        return r!;
    }

    public async Task Recusa(HttpStatusCode esperado, HttpMethod m, string caminho, object? corpo = null)
    {
        var (estado, r) = await Pedir(m, caminho, corpo);
        Assert.True(estado == esperado, $"{m} {caminho} deu {estado} em vez de {esperado} {r}");
        Assert.False(string.IsNullOrWhiteSpace((string?)r!["erro"]));
    }

    public async Task<string> Criar(string pessoa = "pai")
    {
        var email = NovoEmail();
        await Bem(HttpMethod.Post, "/criar", new { codigo = "codigo-de-teste", congregacao = "Teste", pessoa, email, senha = "uma senha boa" });
        return email;
    }

    public async Task<JsonNode> Trocar(params (string Tipo, string Id, long Base, object? Dados)[] mudancas)
    {
        var r = await Bem(HttpMethod.Post, "/sincronizar", Pedido(mudancas));
        Ate = (long)r["ate"]!;
        Acessos = (string)r["acessos"]!;
        return r;
    }

    public object Pedido(params (string Tipo, string Id, long Base, object? Dados)[] mudancas) =>
        new { desde = Ate, acessos = Acessos, formato = 17, mudancas = mudancas.Select(m => new { tipo = m.Tipo, id = m.Id, @base = m.Base, dados = m.Dados }) };

    /// <summary>Junta um email a uma pessoa e entra com ela noutro aparelho.</summary>
    public async Task<Aparelho> ComConta(Servidor s, string pessoa, params string[] pode)
    {
        await Trocar(("pessoa", pessoa, 0, new { nome = $"Pessoa {pessoa}" }));
        var r = await Bem(HttpMethod.Put, $"/contas/{pessoa}", new { email = NovoEmail(), pode });
        var outro = s.NovoAparelho();
        await outro.Bem(HttpMethod.Post, "/convite/aceitar", new { convite = (string)r["convite"]!, senha = "outra senha boa" });
        return outro;
    }
}
