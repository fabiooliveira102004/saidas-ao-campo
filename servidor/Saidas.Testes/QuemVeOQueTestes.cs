using System.Globalization;
using System.Net;
using System.Text.Json.Nodes;
using Xunit;

namespace Saidas.Testes;

/// <summary>A congregação toda usa a app, e cada um vê só o que é para ele.</summary>
public class QuemVeOQueTestes(Servidor s)
{
    private static readonly HttpMethod Get = HttpMethod.Get, Post = HttpMethod.Post, Put = HttpMethod.Put;
    private static string Dia(int n) => DateTime.UtcNow.AddDays(n).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    private static async Task<JsonNode> Novo(Aparelho a) { a.Ate = 0; return await a.Trocar(); }
    private static async Task Ficha(Aparelho pai, string id, object dados) =>
        await pai.Trocar(("pessoa", id, (long)(await Novo(pai))["novos"]!.AsArray().Single(x => (string)x!["tipo"]! == "pessoa" && (string)x["id"]! == id)!["versao"]!, dados));

    /// <summary>Dois grupos. A Ana é publicadora, o Rui cuida do Grupo 1 e a Eva é a única do Grupo 2, que é do Zé.</summary>
    private static async Task<Aparelho> Congregacao(Servidor s)
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        await pai.Trocar(
            ("cargo", "superintendente-servico", 0, new { nome = "Superintendente de serviço" }), ("cargo", "designacoes", 0, new { nome = "Responsável" }), ("cargo", "vida-ministerio", 0, new { nome = "Vida e Ministério" }), ("cargo", "secretario", 0, new { nome = "Secretário" }),
            ("pessoa", "eva", 0, new { nome = "Eva Dois", grupo = "g2", telefone = "900 000 003", cargos = new[] { "nao-batizado" } }),
            ("pessoa", "ze", 0, new { nome = "Zé Dois", cargos = new[] { "anciao", "superintendente-servico", "vida-ministerio" }, telefone = "900 000 004" }),
            ("pessoa", "ivo", 0, new { nome = "Ivo Um", grupo = "g1", cargos = new[] { "secretario" } }),
            ("grupo", "g1", 0, new { nome = "Grupo 1", responsavel = "rui", ajudante = "ivo" }), ("grupo", "g2", 0, new { nome = "Grupo 2", responsavel = "ze" }),
            ("encontro", "2026-12-14-meio", 0, new { semana = "2026-12-14", tipo = "meio", partes = Array.Empty<object>(), assistencia = 87 }),
            ("encontro", "2026-12-14-fim", 0, new { semana = "2026-12-14", tipo = "fim", partes = Array.Empty<object>() }));
        return pai;
    }

    [Fact]
    public async Task Um_publicador_sabe_do_seu_grupo_quem_cuida_dele_e_um_servo_ve_o_mesmo()
    {
        var pai = await Congregacao(s);
        var ana = await pai.ComConta(s, "ana");
        foreach (var cargos in new[] { Array.Empty<string>(), ["pioneiro-regular"], ["servo"] })
        {
            await Ficha(pai, "ana", new { nome = "Ana Um", grupo = "g1", cargos });
            var r = await ana.Bem(Get, "/meu");
            Assert.Equal(("Grupo 1", "Pessoa rui", "Ivo Um"), ((string)r["grupo"]!["nome"]!, (string?)r["grupo"]!["superintendente"] ?? "Pessoa rui", (string)r["grupo"]!["ajudante"]!));
            Assert.Null(r["grupo"]!["pessoas"]); Assert.Null(r["grupos"]); Assert.Null(r["assistencia"]);
            var texto = r.ToJsonString();
            foreach (var x in new[] { "Eva", "Grupo 2", "900 000", "nao-batizado", "secretario", "87" }) Assert.DoesNotContain(x, texto, StringComparison.Ordinal);
            await ana.Recusa(HttpStatusCode.Forbidden, Post, "/sincronizar", ana.Pedido());
        }
    }

    [Fact]
    public async Task Quem_cuida_de_um_grupo_ve_quem_la_esta_e_so_desse()
    {
        var pai = await Congregacao(s);
        var rui = await pai.ComConta(s, "rui");
        await pai.Trocar(("pessoa", "bia", 0, new { nome = "Bia Um", grupo = "g1", telefone = "900 000 005" }));
        var r = await rui.Bem(Get, "/meu");
        Assert.Equal(["Bia Um", "Ivo Um", "Pessoa rui"], r["grupo"]!["pessoas"]!.AsArray().Select(x => (string)x!));
        Assert.True((bool)r["grupo"]!["sou"]!);
        Assert.Null(r["grupos"]); Assert.Null(r["assistencia"]);
        foreach (var x in new[] { "Eva", "900 000" }) Assert.DoesNotContain(x, r.ToJsonString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Um_anciao_ve_os_grupos_todos_e_a_assistencia_mesmo_sem_tratar_de_nada()
    {
        var pai = await Congregacao(s);
        var rui = await pai.ComConta(s, "rui");
        await Ficha(pai, "rui", new { nome = "Rui Um", cargos = new[] { "anciao" } });
        var r = await rui.Bem(Get, "/meu");
        Assert.Equal(["Grupo 1 Ivo Um,Rui Um", "Grupo 2 Eva Dois,Zé Dois"], r["grupos"]!.AsArray().Select(g => $"{g!["nome"]} {string.Join(',', g["pessoas"]!.AsArray().Select(x => (string)x!))}"));
        Assert.Equal(("meio", 87), r["assistencia"]!.AsArray().Select(x => ((string)x!["tipo"]!, (int)x["quantos"]!)).Single());
        Assert.DoesNotContain("900 000", r.ToJsonString(), StringComparison.Ordinal);
        Assert.DoesNotContain("nao-batizado", r.ToJsonString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Toda_a_gente_sabe_com_quem_falar_sobre_cada_coisa()
    {
        var pai = await Congregacao(s);
        var ana = await pai.ComConta(s, "ana");
        async Task<string[]> Falar() => [.. (await ana.Bem(Get, "/meu"))["falar"]!.AsArray().Select(x => $"{x!["sobre"]} {string.Join(',', x["nomes"]!.AsArray().Select(n => (string)n!))}")];
        // Ainda não há responsável pelas designações, por isso fala-se com quem cuida da reunião.
        Assert.Equal(["saidas Zé Dois", "reunioes Zé Dois"], await Falar());
        await pai.Trocar(("pessoa", "bia", 0, new { nome = "Bia Um", cargos = new[] { "designacoes" } }));
        Assert.Equal(["saidas Zé Dois", "reunioes Bia Um"], await Falar());
    }

    [Fact]
    public async Task So_quem_ja_ve_tudo_pode_ver_a_app_como_outra_pessoa()
    {
        var pai = await Congregacao(s);
        var ana = await pai.ComConta(s, "ana");
        await Ficha(pai, "ana", new { nome = "Ana Um", grupo = "g1" });
        Assert.Equal((await ana.Bem(Get, "/meu")).ToJsonString(), (await pai.Bem(Get, "/meu/como/ana")).ToJsonString());
        await pai.Recusa(HttpStatusCode.NotFound, Get, "/meu/como/ninguem");
        await ana.Recusa(HttpStatusCode.Forbidden, Get, "/meu/como/eva");
        foreach (var pode in new[] { "contas", "programa" }) await (await pai.ComConta(s, $"so-{pode}", pode)).Recusa(HttpStatusCode.Forbidden, Get, "/meu/como/eva");
        // Noutra congregação não existe.
        var fora = s.NovoAparelho();
        await fora.Criar("outro");
        await fora.Recusa(HttpStatusCode.NotFound, Get, "/meu/como/ana");
    }

    [Fact]
    public async Task Numa_escala_dos_grupos_cada_um_ve_a_vez_do_seu()
    {
        var pai = await Congregacao(s);
        await pai.Trocar(("escala", "limpeza", 0, new { nome = "Limpeza do salão", lugares = new[] { "" }, grupos = true, dias = new[] { 6 }, feita = new Dictionary<string, object[]> { [Dia(4)] = [new { d = "g1" }], [Dia(11)] = [new { d = "g2" }] } }));
        var ana = await pai.ComConta(s, "ana");
        Assert.Empty((await ana.Bem(Get, "/meu"))["tambem"]!.AsArray());
        await Ficha(pai, "ana", new { nome = "Ana Um", grupo = "g1" });
        var x = (await ana.Bem(Get, "/meu"))["tambem"]!.AsArray().Single()!;
        Assert.Equal((Dia(4), "Limpeza do salão", "com o teu grupo"), ((string)x["data"]!, (string)x["nome"]!, (string)x["onde"]!));
    }

    [Fact]
    public async Task As_etiquetas_do_territorio_e_a_nota_do_evento_chegam_a_quem_so_ve()
    {
        var pai = await Congregacao(s);
        await pai.Trocar(("territorio", "t", 0, new { numero = "C.7", nome = "Fonte Nova", etiquetas = new[] { "Fácil" }, entregas = new[] { new { id = "x", quem = new { d = "ana" }, saiu = Dia(-3) } } }), ("evento", "v", 0, new { tipo = "visita", nome = "Visita", nota = "Com o irmão de fora", de = Dia(9), ate = Dia(14) }));
        var r = await (await pai.ComConta(s, "ana")).Bem(Get, "/meu");
        Assert.Equal("Fácil", (string)r["territorios"]![0]!["etiquetas"]![0]!);
        Assert.Equal("Com o irmão de fora", (string)r["eventos"]![0]!["nota"]!);
    }

    [Fact]
    public async Task Onde_ficam_os_indicadores_muda_quem_faz_as_designacoes_e_mais_ninguem()
    {
        var pai = await Congregacao(s);
        var faz = await pai.ComConta(s, "faz", "designacoes");
        await faz.Trocar(("indicador", "i1", 0, new { nome = "Entrada", ordem = 0 }));
        Assert.Contains((await Novo(pai))["novos"]!.AsArray(), x => (string)x!["tipo"]! == "indicador");
        var outro = await pai.ComConta(s, "outro", "programa", "pessoas", "servico", "escalas", "territorios", "contas");
        Assert.DoesNotContain((await outro.Trocar())["novos"]!.AsArray(), x => (string)x!["tipo"]! == "indicador");
        await outro.Recusa(HttpStatusCode.Forbidden, Post, "/sincronizar", outro.Pedido(("indicador", "i2", 0, new { nome = "Porta" })));
    }

    [Fact]
    public async Task Quando_um_indicador_nao_pode_nao_entra_quem_ja_esta_noutro_sitio()
    {
        var pai = await Congregacao(s);
        var ana = await pai.ComConta(s, "ana");
        await pai.Trocar(("encontro", "2026-12-28-meio", 0, new
        {
            semana = "2026-12-28", tipo = "meio", publicado = new { quando = "x", data = Dia(5), hora = "20:00", local = "Salão" },
            partes = new object[]
            {
                new { id = "porta", papel = "indicador", onde = "Entrada", quem = new { d = "ana" }, suplentes = new[] { new[] { "ivo", "eva" } } },
                new { id = "dentro", papel = "indicador", onde = "Auditório", quem = new { d = "ivo" } },
                new { id = "le", papel = "leitura", quem = new { d = "eva" } },
            },
        }));
        await ana.Bem(Put, "/meu/designacao", new { encontro = "2026-12-28-meio", parte = "porta", lado = 0, pode = false });
        var x = (await Novo(pai))["novos"]!.AsArray().Single(r => (string)r!["id"]! == "2026-12-28-meio")!;
        // O Ivo está no auditório. A Eva lê, e isso junta-se com estar à porta.
        Assert.Equal("eva", (string)x["dados"]!["partes"]![0]!["quem"]!["d"]!);
    }

    [Fact]
    public async Task Os_telefones_e_o_que_cada_um_nao_faz_so_chegam_a_quem_precisa()
    {
        var pai = await Congregacao(s);
        await pai.Trocar(("pessoa", "gil", 0, new { nome = "Gil", grupo = "g", telefone = "um número", faz = new { leitura = false } }));
        async Task<string> Campos(string acesso)
        {
            var a = await pai.ComConta(s, $"so-{acesso}", acesso);
            var gil = (await a.Trocar())["novos"]!.AsArray().Single(x => (string)x!["id"]! == "gil")!["dados"]!.AsObject();
            return string.Join(' ', gil.Select(c => c.Key).Order());
        }
        Assert.Equal("grupo nome", await Campos("territorios"));
        Assert.Equal("grupo nome", await Campos("servico"));
        Assert.Equal("grupo nome", await Campos("escalas"));
        Assert.Equal("grupo nome telefone", await Campos("programa"));
        Assert.Equal("faz grupo nome telefone", await Campos("designacoes"));
        Assert.Equal("faz grupo nome telefone", await Campos("pessoas"));
        Assert.Equal("nome", await Campos("contas"));
    }
}
