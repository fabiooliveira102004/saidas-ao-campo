using System.Net;
using System.Text.Json.Nodes;
using Saidas.Api.Dados;
using Xunit;

namespace Saidas.Testes;

public class RegistosTestes(Servidor s)
{
    private static readonly HttpMethod Get = HttpMethod.Get, Post = HttpMethod.Post, Put = HttpMethod.Put;
    /// <summary>O mês de hoje, porque quem só vê já não recebe os que passaram há muito.</summary>
    private static readonly string Este = DateTime.UtcNow.ToString("yyyy-MM", System.Globalization.CultureInfo.InvariantCulture);

    private static object Mes(string pessoa, bool publicado = true, string rascunho = "rascunho")
    {
        object Dias(string d) => new[] { new { id = "d1", data = Este + "-12", locais = new[] { "Casa" }, saidas = new[] { new { id = "s1", hora = "09:30", nomes = new[] { new { d } } } } } };
        return publicado ? new { chave = Este, dias = Dias(rascunho), publicado = new { quando = "2026-11-25", dias = Dias(pessoa) }, foram = new[] { new { id = "s1-0", saida = "s1", era = new { d = pessoa }, foi = false, quem = new { d = "segredo" } } } } : new { chave = Este, dias = Dias(rascunho) };
    }
    private static string[] Tipos(JsonNode r) => [.. r["novos"]!.AsArray().Select(x => $"{x!["tipo"]}/{x["id"]}").Order(StringComparer.Ordinal)];

    [Fact]
    public async Task O_que_muda_num_aparelho_chega_ao_outro_e_so_vem_a_novidade()
    {
        var a = s.NovoAparelho();
        var email = await a.Criar();
        await a.Trocar(("pessoa", "x", 0, new { nome = "Xavier" }), ("cargo", "c", 0, new { nome = "Ancião" }));
        var b = s.NovoAparelho();
        await b.Bem(Post, "/entrar", new { email, senha = "uma senha boa" });
        Assert.Equal(["cargo/c", "pessoa/x"], Tipos(await b.Trocar()));
        Assert.Empty(Tipos(await b.Trocar()));
        await a.Trocar(("cargo", "c", 2, null));
        var r = await b.Trocar();
        Assert.Equal(["cargo/c"], Tipos(r));
        Assert.Null(r["novos"]![0]!["dados"]);
        // Um aparelho novo nem sabe que aquele cargo existiu.
        b.Ate = 0;
        Assert.Equal(["pessoa/x"], Tipos(await b.Trocar()));
    }

    [Fact]
    public async Task Duas_mudancas_ao_mesmo_registo_nao_se_apagam_uma_a_outra()
    {
        var a = s.NovoAparelho();
        await a.Criar();
        await a.Trocar(("pessoa", "x", 0, new { nome = "Um" }));
        var v = a.Ate;
        await a.Trocar(("pessoa", "x", v, new { nome = "Dois" }));
        a.Ate = v;
        var r = await a.Trocar(("pessoa", "x", v, new { nome = "Três" }), ("pessoa", "y", 0, new { nome = "Entra na mesma" }));
        Assert.Equal("pessoa/x", (string)r["conflitos"]!.AsArray().Single()!);
        Assert.Equal("Dois", (string)r["novos"]!.AsArray().Single(x => (string)x!["id"]! == "x")!["dados"]!["nome"]!);
        Assert.Contains("pessoa/y", Tipos(r));
    }

    [Fact]
    public async Task Quem_mudou_o_que_outro_apagou_fica_a_saber_a_versao()
    {
        var a = s.NovoAparelho();
        await a.Criar();
        await a.Trocar(("pessoa", "x", 0, new { nome = "Um" }));
        await a.Trocar(("pessoa", "x", a.Ate, null));
        a.Ate = 0;
        var r = await a.Trocar(("pessoa", "x", 1, new { nome = "Mudado sem internet" }));
        var x = r["novos"]!.AsArray().Single()!;
        Assert.Null(x["dados"]);
        Assert.Empty((await a.Trocar(("pessoa", "x", (long)x["versao"]!, new { nome = "Volta" })))["conflitos"]!.AsArray());
    }

    [Fact]
    public async Task Escritas_ao_mesmo_tempo_ficam_todas_e_com_versoes_diferentes()
    {
        var a = s.NovoAparelho();
        await a.Criar();
        await Task.WhenAll(Enumerable.Range(0, 12).Select(i => a.Bem(Post, "/sincronizar", new { desde = 0, formato = 17, mudancas = new[] { new { tipo = "pessoa", id = $"p{i}", @base = 0, dados = new { nome = $"P{i}" } } } })));
        var novos = (await a.Trocar())["novos"]!.AsArray();
        Assert.Equal(12, novos.Count);
        Assert.Equal(12, novos.Select(x => (long)x!["versao"]!).Distinct().Count());
    }

    [Fact]
    public async Task Cada_acesso_ve_e_muda_so_o_seu()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        await pai.Trocar(("mes", Este, 0, Mes("x")), ("ausencia", "a", 0, new { pessoa = "x", de = "2026-12-01", ate = "2026-12-02" }), ("territorio", "t", 0, new { numero = "1" }), ("visita", "v", 0, new { grupo = "g" }));
        var terr = await pai.ComConta(s, "terr", "territorios");
        Assert.Equal(["pessoa/terr", "territorio/t"], Tipos(await terr.Trocar()));
        await terr.Recusa(HttpStatusCode.Forbidden, Post, "/sincronizar", terr.Pedido(("mes", Este, 1, new { })));
        await terr.Recusa(HttpStatusCode.Forbidden, Post, "/sincronizar", terr.Pedido(("pessoa", "terr", 5, new { nome = "Outro" })));
        await terr.Recusa(HttpStatusCode.Forbidden, Get, "/antigos/mes/2026-12");
        await terr.Trocar(("territorio", "t2", 0, new { numero = "2" }));

        // Quando o acesso muda, o aparelho recebe tudo de novo e só com o que pode ver.
        await pai.Bem(Put, "/contas/terr", new { email = Aparelho.NovoEmail(), pode = new[] { "servico" } });
        var r = await terr.Trocar();
        Assert.True((bool)r["tudo"]!);
        Assert.Equal(["pessoa/terr", "visita/v"], Tipos(r));
    }

    [Fact]
    public async Task Quem_administra_as_contas_so_recebe_os_nomes()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        await pai.Trocar(
            ("pessoa", "rui", 0, new { nome = "Rui Dias", cargos = new[] { "anciao" }, maxMes = 2 }), ("mes", Este, 0, Mes("rui")), ("cargo", "c", 0, new { nome = "Cargo" }),
            ("grupo", "g", 0, new { nome = "Grupo", responsavel = "rui" }), ("geral", "regras", 0, new[] { new { locais = new[] { "Casa do Rui" } } }), ("local", "l", 0, new { nome = "Casa do Rui", mapa = "https://maps.example/x" }),
            ("reuniao", "m", 0, new { hora = "20:00" }), ("feriado", "f", 0, new { local = "Salão" }), ("pausa", "q", 0, new { dia = 6 }), ("ausencia", "a", 0, new { pessoa = "rui", de = "2026-12-01", ate = "2026-12-02" }));
        var adm = await pai.ComConta(s, "adm", "contas");
        var r = await adm.Trocar();
        Assert.Equal(["pessoa/adm", "pessoa/rui"], Tipos(r));
        foreach (var x in r["novos"]!.AsArray()) Assert.Equal(["nome"], x!["dados"]!.AsObject().Select(k => k.Key));
        Assert.Contains("Rui Dias", r.ToJsonString(), StringComparison.Ordinal);

        // Nem mexe no que não vê, nem apaga o trabalho dos outros.
        await adm.Recusa(HttpStatusCode.Forbidden, Post, "/sincronizar", adm.Pedido(("pessoa", "rui", 1, new { nome = "Outro" })));
        await adm.Recusa(HttpStatusCode.Forbidden, Get, "/antigos/pessoa/rui");
        await adm.Recusa(HttpStatusCode.Forbidden, Post, "/apagar-tudo", new { atual = "outra senha boa" });

        // Continua a dar e a tirar acessos, e quem tem outro acesso continua a receber a ficha inteira.
        await adm.Bem(Put, "/contas/rui", new { email = Aparelho.NovoEmail(), pode = new[] { "programa" } });
        Assert.Contains("anciao", (await Novo(pai)).ToJsonString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_fotografia_de_um_sitio_so_se_ve_se_ele_estiver_num_programa_publicado()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        const string Foto = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
        object Publicado(string local) => new { chave = Este, dias = Array.Empty<object>(), publicado = new { quando = "2026-11-28", dias = new[] { new { id = "d1", data = Este + "-05", locais = new[] { local }, saidas = Array.Empty<object>() } } } };
        await pai.Trocar(("mes", Este, 0, Publicado("Salão")), ("local", "s", 0, new { nome = "salão ", fotos = new[] { Foto, "data:text/html;base64,PGI+" } }), ("local", "casa", 0, new { nome = "Casa 9", mapa = "https://maps.example/x", fotos = new[] { Foto } }));
        var ana = await pai.ComConta(s, "ana");
        var l = (await ana.Bem(Get, "/meu"))["locais"]!.AsArray().Single()!;
        Assert.Equal(("s", 2), ((string)l["id"]!, (int)l["fotos"]!));
        Assert.DoesNotContain("base64", l.ToJsonString(), StringComparison.Ordinal);

        using var r = await ana.Http.GetAsync(new Uri("/api/meu/foto/s/0", UriKind.Relative), TestContext.Current.CancellationToken);
        Assert.Equal(("image/jpeg", "private, max-age=31536000, immutable"), (r.Content.Headers.ContentType!.MediaType, $"{r.Headers.CacheControl}".Replace("max-age=31536000, private, immutable", "private, max-age=31536000, immutable", StringComparison.Ordinal)));
        Assert.Equal(Convert.FromBase64String(Foto[23..]), await r.Content.ReadAsByteArrayAsync(TestContext.Current.CancellationToken));
        // O que não é imagem, o que não existe e o que não está publicado dão todos a mesma resposta.
        foreach (var c in new[] { "s/1", "s/2", "casa/0", "nada/0" }) await ana.Recusa(HttpStatusCode.NotFound, Get, $"/meu/foto/{c}");
        var fora = s.NovoAparelho();
        await fora.Recusa(HttpStatusCode.Unauthorized, Get, "/meu/foto/s/0");
        await fora.Criar("outro");
        await fora.Recusa(HttpStatusCode.NotFound, Get, "/meu/foto/s/0");
    }

    [Fact]
    public async Task Cada_um_sabe_o_seu_grupo_e_quem_o_superintende_e_nada_dos_outros_grupos()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        var ana = await pai.ComConta(s, "ana");
        Assert.Null((await ana.Bem(Get, "/meu"))["grupo"]);
        await pai.Trocar(("pessoa", "rui", 0, new { nome = "Rui Dias" }), ("pessoa", "eva", 0, new { nome = "Eva do outro grupo" }),
            ("grupo", "a", 0, new { nome = "Grupo 10", responsavel = "eva" }), ("grupo", "b", 0, new { nome = "Grupo 9", responsavel = "rui" }), ("grupo", "c", 0, new { nome = "Grupo 2" }));
        var ficha = (await Novo(pai))["novos"]!.AsArray().Single(x => (string)x!["id"]! == "ana")!;
        await pai.Trocar(("pessoa", "ana", (long)ficha["versao"]!, new { nome = "Ana da Prova", grupo = "b" }));
        var r = await ana.Bem(Get, "/meu");
        var g = r["grupo"]!;
        // Pela ordem dos números é o segundo, e é isso que lhe dá a cor.
        Assert.Equal(("Grupo 9", 1, "Rui Dias", false), ((string)g["nome"]!, (int)g["ordem"]!, (string)g["superintendente"]!, (bool)g["sou"]!));
        Assert.DoesNotContain("Grupo 10", r.ToJsonString(), StringComparison.Ordinal);
        Assert.DoesNotContain("Eva", r.ToJsonString(), StringComparison.Ordinal);

        // Passa a cuidar do Grupo 2. É esse o grupo dela, mesmo que a ficha ainda diga outro.
        var c2 = (await Novo(pai))["novos"]!.AsArray().Single(x => (string)x!["tipo"]! == "grupo" && (string)x["id"]! == "c")!;
        await pai.Trocar(("grupo", "c", (long)c2["versao"]!, new { nome = "Grupo 2", responsavel = "ana" }));
        g = (await ana.Bem(Get, "/meu"))["grupo"]!;
        Assert.Equal(("Grupo 2", 0, true), ((string)g["nome"]!, (int)g["ordem"]!, (bool)g["sou"]!));
    }

    [Fact]
    public async Task Quem_so_ve_recebe_o_publicado_e_nada_dos_outros()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        await pai.Trocar(
            ("pessoa", "segredo", 0, new { nome = "Nome fora do programa", cargos = new[] { "anciao" } }),
            ("mes", Este, 0, Mes("ana")), ("mes", "2099-01", 0, Mes("ana", publicado: false)), ("mes", "2025-03", 0, Mes("segredo")),
            ("territorio", "meu", 0, new { numero = "7", nome = "Rua de cima", entregas = new object[] { new { id = "a", quem = new { d = "segredo" }, saiu = "2026-01-01", voltou = "2026-02-01" }, new { id = "b", quem = new { d = "ana" }, saiu = "2026-03-01" } } }),
            ("territorio", "doutro", 0, new { numero = "8", nome = "Zona do segredo", entregas = new object[] { new { id = "c", quem = new { d = "segredo" }, saiu = "2026-01-01" } } }),
            ("territorio", "jafoi", 0, new { numero = "9", nome = "Outra do segredo", entregas = new object[] { new { id = "d", quem = new { d = "ana" }, saiu = "2026-01-01", voltou = "2026-02-01" } } }),
            ("ausencia", "deoutro", 0, new { pessoa = "segredo", de = "2026-12-01", ate = "2026-12-02" }));
        var ana = await pai.ComConta(s, "ana");
        await ana.Recusa(HttpStatusCode.Forbidden, Post, "/sincronizar", ana.Pedido());
        var r = await ana.Bem(Get, "/meu");
        var t = r.ToJsonString();
        Assert.DoesNotContain("segredo", t, StringComparison.Ordinal);
        Assert.DoesNotContain("rascunho", t, StringComparison.Ordinal);
        // Quem faltou a uma saída, e quem foi no lugar, é só para quem faz o programa.
        Assert.DoesNotContain("foram", t, StringComparison.Ordinal);
        Assert.DoesNotContain("Nome fora", t, StringComparison.Ordinal);
        Assert.Equal(Este, (string)r["meses"]!.AsArray().Single()!["chave"]!);
        Assert.Equal(("7", "Rua de cima", "2026-03-01"), r["territorios"]!.AsArray().Select(x => ((string)x!["numero"]!, (string)x["nome"]!, (string)x["saiu"]!)).Single());

        await ana.Recusa(HttpStatusCode.Conflict, Put, "/meu/ausencias", new { ausencias = new[] { new { id = "deoutro", de = "2026-12-20", ate = "2026-12-24" } } });
        await ana.Recusa(HttpStatusCode.BadRequest, Put, "/meu/ausencias", new { ausencias = new[] { new { id = "m", de = "2026-12-24", ate = "2026-12-20" } } });
        await ana.Bem(Put, "/meu/ausencias", new { ausencias = new[] { new { id = "minha", de = "2026-12-20", ate = "2026-12-24" } } });
        await ana.Bem(Put, "/meu/resposta", new { mes = Este, saida = "s1", indice = 0, pode = false });
        await ana.Recusa(HttpStatusCode.NotFound, Put, "/meu/resposta", new { mes = Este, saida = "s1", indice = 1, pode = false });
        var novo = await pai.Trocar();
        Assert.Contains("ausencia/minha", Tipos(novo));
        Assert.Contains("resposta/s1-0-ana", Tipos(novo));
        // Outra pessoa junta-lhe uma ausência enquanto ela tem a lista antiga à frente. Só sai a que ela conhecia.
        await pai.Trocar(("ausencia", "portelefone", 0, new { pessoa = "ana", de = "2026-12-28", ate = "2026-12-29" }));
        await ana.Bem(Put, "/meu/ausencias", new { ausencias = Array.Empty<object>(), conhecidas = new[] { "minha" } });
        Assert.Equal("portelefone", (string)(await ana.Bem(Get, "/meu"))["ausencias"]!.AsArray().Single()!["id"]!);
        await ana.Bem(Put, "/meu/ausencias", new { ausencias = Array.Empty<object>(), conhecidas = new[] { "portelefone", "deoutro" } });
        Assert.Empty((await ana.Bem(Get, "/meu"))["ausencias"]!.AsArray());
        // Muda as datas de uma ausência que entretanto lhe apagaram. Volta, em vez de a deixar presa num erro.
        await ana.Bem(Put, "/meu/ausencias", new { ausencias = new[] { new { id = "minha", de = "2026-12-21", ate = "2026-12-22" } } });
        Assert.Equal("2026-12-21", (string)(await ana.Bem(Get, "/meu"))["ausencias"]!.AsArray().Single()!["de"]!);
        Assert.Contains("ausencia/deoutro", Tipos(await Novo(pai)));
    }

    [Fact]
    public async Task Quem_esta_numa_escala_ve_so_o_que_e_seu()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        static string Dia(int n) => DateTime.UtcNow.AddDays(n).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        await pai.Trocar(
            ("pessoa", "segredo", 0, new { nome = "Nome fora do programa" }),
            ("escala", "som", 0, new { nome = "Som", lugares = new[] { "Mesa", "Microfone" }, dias = new[] { 0 }, feita = new Dictionary<string, object[]>
            {
                [Dia(9)] = [new { d = "segredo" }, new { d = "ana", a = 1 }], [Dia(2)] = [new { d = "segredo" }, new { }], [Dia(-9)] = [new { d = "ana" }, new { }],
            } }),
            ("turno", "t", 0, new { data = Dia(3), de = "10:00", ate = "12:00", local = "Praça", nomes = new[] { new { d = "ana" }, new { d = "segredo" } } }),
            ("turno", "torto", 0, new { nomes = "nada" }));
        var ana = await pai.ComConta(s, "ana");
        var r = await ana.Bem(Get, "/meu");
        Assert.DoesNotContain("segredo", r.ToJsonString(), StringComparison.Ordinal);
        Assert.Equal([$"{Dia(3)} Testemunho público das 10:00 às 12:00, Praça", $"{Dia(9)} Som Microfone"], r["tambem"]!.AsArray().Select(x => $"{x!["data"]} {x["nome"]} {x["onde"]}"));
    }

    [Fact]
    public async Task Cada_um_ve_os_lembretes_de_que_trata_e_so_mexe_nesses()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        static object Lembrete(string titulo, object? quem = null, string? cargo = null) => new { titulo, dia = 10, meses = Array.Empty<int>(), feitas = new[] { "2026-11" }, quem, cargo };
        await pai.Trocar(
            ("tarefa", "mapas", 0, Lembrete("Ver os mapas", cargo: "territorios")),
            ("tarefa", "dela", 0, Lembrete("Pedir os convites", quem: new { d = "ana" })),
            ("tarefa", "doutro", 0, Lembrete("Segredo do Rui", quem: new { d = "rui" })),
            ("tarefa", "ninguem", 0, Lembrete("Segredo de ninguém")));
        var ana = await pai.ComConta(s, "ana");
        async Task<string[]> Ve() => [.. (await ana.Bem(Get, "/meu"))["lembretes"]!.AsArray().Select(x => (string)x!["id"]!).Order(StringComparer.Ordinal)];
        Assert.Equal(["dela"], await Ve());
        var ficha = (await Novo(pai))["novos"]!.AsArray().Single(x => (string)x!["id"]! == "ana")!;
        await pai.Trocar(("pessoa", "ana", (long)ficha["versao"]!, new { nome = "Pessoa ana", cargos = new[] { "territorios" } }));
        Assert.Equal(["dela", "mapas"], await Ve());
        await ana.Bem(Put, "/meu/lembrete", new { id = "mapas", mes = "2026-12" });
        await ana.Bem(Put, "/meu/lembrete", new { id = "mapas", mes = "2026-12" });
        var mapas = (await Novo(pai))["novos"]!.AsArray().Single(x => (string)x!["id"]! == "mapas")!["dados"]!;
        Assert.Equal(["2026-11", "2026-12"], mapas["feitas"]!.AsArray().Select(x => (string)x!));
        Assert.Equal("Ver os mapas", (string)mapas["titulo"]!);
        foreach (var id in new[] { "doutro", "ninguem", "naoha" }) await ana.Recusa(HttpStatusCode.NotFound, Put, "/meu/lembrete", new { id, mes = "2026-12" });
        await ana.Recusa(HttpStatusCode.BadRequest, Put, "/meu/lembrete", new { id = "dela", mes = "ontem" });
    }

    [Fact]
    public async Task Os_eventos_sao_de_todos_mas_so_quem_organiza_ve_o_que_falta_preparar()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        static string Dia(int n) => DateTime.UtcNow.AddDays(n).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        await pai.Trocar(
            ("evento", "longe", 0, new { tipo = "assembleia", nome = "Assembleia", de = Dia(60), ate = Dia(60), semSaida = true, reunioes = new { meio = "nao" }, avisar = 14, pronto = true }),
            ("evento", "perto", 0, new { tipo = "visita", nome = "Visita", de = Dia(-2), ate = Dia(3), hora = "20:00", local = "Salão", semSaida = false }),
            ("evento", "antigo", 0, new { tipo = "outro", nome = "Há muito tempo", de = Dia(-90), ate = Dia(-90), semSaida = false }));
        var ana = await pai.ComConta(s, "ana");
        var vistos = (await ana.Bem(Get, "/meu"))["eventos"]!.AsArray();
        Assert.Equal(["Visita 20:00 Salão", "Assembleia  "], vistos.Select(v => $"{v!["nome"]} {v["hora"]} {v["local"]}"));
        Assert.Equal("nao", (string)vistos[1]!["reunioes"]!["meio"]!);
        Assert.DoesNotContain("pronto", vistos.ToJsonString(), StringComparison.Ordinal);
        Assert.DoesNotContain("avisar", vistos.ToJsonString(), StringComparison.Ordinal);

        // Mudam meses, por isso só quem faz o programa lhes mexe. Os outros acessos só leem.
        await ana.Recusa(HttpStatusCode.Forbidden, Post, "/sincronizar", ana.Pedido(("evento", "longe", 1, new { nome = "Outro" })));
        var das = await pai.ComConta(s, "bia", "escalas");
        Assert.Contains("evento/longe", Tipos(await Novo(das)));
        await das.Recusa(HttpStatusCode.Forbidden, Post, "/sincronizar", das.Pedido(("evento", "novo", 0, new { nome = "Outro" })));
    }

    private static async Task<JsonNode> Novo(Aparelho a) { a.Ate = 0; return await a.Trocar(); }

    [Fact]
    public async Task Quem_tem_conta_so_sai_da_lista_depois_de_lhe_tirarem_a_conta()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        var rui = await pai.ComConta(s, "rui", "programa");
        var v = pai.Ate;
        await pai.Trocar(("pessoa", "rui", v, new { nome = "Rui Mudado" }));
        Assert.Single((await pai.Bem(Get, "/antigos/pessoa/rui")).AsArray());
        await rui.Bem(Put, "/meu/ausencias", new { ausencias = new[] { new { id = "dorui", de = "2026-12-20", ate = "2026-12-24" } } });
        await pai.Trocar();
        var r = await pai.Trocar(("pessoa", "rui", v + 1, null), ("ausencia", "dorui", pai.Ate, null), ("pessoa", "nova", 0, new { nome = "Entra na mesma" }));
        Assert.Equal(["ausencia/dorui", "pessoa/rui"], r["recusados"]!.AsArray().Select(x => (string)x!).Order(StringComparer.Ordinal));
        // O registo vem outra vez, para o aparelho o voltar a pôr no sítio.
        Assert.Equal(["ausencia/dorui", "pessoa/nova", "pessoa/rui"], Tipos(r));
        Assert.Equal(["pai", "rui"], r["comConta"]!.AsArray().Select(x => (string)x!).Order(StringComparer.Ordinal));
        await rui.Trocar();

        await pai.Bem(HttpMethod.Delete, "/contas/rui");
        await rui.Recusa(HttpStatusCode.Unauthorized, Post, "/sincronizar", rui.Pedido());
        Assert.Empty((await pai.Trocar(("pessoa", "rui", v + 1, null)))["recusados"]!.AsArray());
        Assert.Empty((await pai.Bem(Get, "/antigos/pessoa/rui")).AsArray());
        Assert.DoesNotContain("ausencia/dorui", Tipos(await Novo(pai)));
    }

    [Fact]
    public async Task Tirar_uma_pessoa_sem_ver_os_meses_deixa_la_o_nome_escrito()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        await pai.Trocar(("pessoa", "rui", 0, new { nome = "Rui Dias" }), ("mes", Este, 0, Mes("rui", rascunho: "rui")),
            ("territorio", "t", 0, new { entregas = new[] { new { id = "e", quem = new { d = "rui" }, saiu = "2026-12-01" } } }), ("grupo", "g", 0, new { nome = "Grupo 1", responsavel = "rui", ajudante = "ana" }),
            ("ausencia", "a", 0, new { pessoa = "rui", de = "2026-12-01", ate = "2026-12-02" }));
        var ajuda = await pai.ComConta(s, "ana", "pessoas");
        var v = (long)(await ajuda.Trocar())["novos"]!.AsArray().Single(x => (string)x!["id"]! == "rui")!["versao"]!;
        await ajuda.Trocar(("pessoa", "rui", v, null));
        var t = (await Novo(pai)).ToJsonString();
        Assert.DoesNotContain("\"rui\"", t, StringComparison.Ordinal);
        // No rascunho, no publicado, no território e em quem estava marcado e não foi.
        Assert.Equal(4, t.Split("\"t\":\"Rui Dias\"").Length - 1);
        Assert.Contains("\"ajudante\":\"ana\"", t, StringComparison.Ordinal);
    }

    [Fact]
    public async Task O_mes_guarda_como_estava_antes()
    {
        var a = s.NovoAparelho();
        await a.Criar();
        await a.Trocar(("mes", Este, 0, Mes("x")));
        await a.Trocar(("mes", Este, a.Ate, Mes("y")));
        await a.Trocar(("mes", Este, a.Ate, Mes("z")));
        var antigos = (await a.Bem(Get, "/antigos/mes/2026-12")).AsArray();
        Assert.Equal("x", (string)antigos.Single()!["dados"]!["publicado"]!["dias"]![0]!["saidas"]![0]!["nomes"]![0]!["d"]!);
        await a.Trocar(("mes", Este, a.Ate, null));
        Assert.Equal(2, (await a.Bem(Get, "/antigos/mes/2026-12")).AsArray().Count);
        // Voltar a criar um mês apagado continua a partir da versão em que ficou.
        Assert.Empty((await a.Trocar(("mes", Este, a.Ate, Mes("w"))))["conflitos"]!.AsArray());
    }

    [Fact]
    public async Task Lixo_nao_entra()
    {
        var a = s.NovoAparelho();
        await a.Criar();
        foreach (var (tipo, id, dados) in new (string, string, object?)[] { ("nada", "x", new { }), ("pessoa", "../x", new { }), ("pessoa", "x\n", new { }), ("pessoa", "x", "texto"), ("pessoa", "x", 3), ("pessoa", "x", new { nome = "a\0b" }) })
            await a.Recusa(HttpStatusCode.BadRequest, Post, "/sincronizar", a.Pedido((tipo, id, 0, dados)));
        await a.Recusa(HttpStatusCode.RequestEntityTooLarge, Post, "/sincronizar", a.Pedido(("pessoa", "x", 0, new { nome = new string('a', 210_000) })));
    }

    [Theory]
    [InlineData("postgresql://u:p%40s@ep-x.eu-central-1.aws.neon.tech/bd?sslmode=require&channel_binding=require", "Host=ep-x.eu-central-1.aws.neon.tech", "SSL Mode=VerifyFull", "Password=p@s")]
    [InlineData("Host=x;Username=y", "Host=x;Username=y")]
    public void A_ligacao_do_Neon_le_se_como_o_site_a_mostra(string dada, params string[] tem)
    {
        var r = Ligacao.Arrumar(dada);
        foreach (var t in tem) Assert.Contains(t, r, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Uma_app_de_antes_nao_escreve()
    {
        var a = s.NovoAparelho();
        await a.Criar();
        // As primeiras não diziam o formato. Gravavam sem os campos que não conheciam e os outros perdiam-nos.
        await a.Recusa(HttpStatusCode.UpgradeRequired, Post, "/sincronizar", new { desde = 0, mudancas = new[] { new { tipo = "pessoa", id = "x", @base = 0, dados = new { nome = "X" } } } });
        Assert.DoesNotContain((await a.Trocar())["novos"]!.AsArray(), r => (string?)r!["id"] == "x");
    }

    [Fact]
    public async Task O_telefone_nunca_chega_a_quem_so_ve_o_programa()
    {
        var a = s.NovoAparelho();
        await a.Criar();
        await a.Trocar(("pessoa", "dir", 0, new { nome = "Quem Dirige", telefone = "900 000 001" }), ("mes", Este, 0, Mes("dir")));
        var ver = await a.ComConta(s, "ver");
        var r = (await ver.Bem(Get, "/meu")).ToJsonString();
        Assert.Contains("Quem Dirige", r);
        Assert.DoesNotContain("900 000 001", r);
        Assert.DoesNotContain("telefone", r);
        var contas = await a.ComConta(s, "adm", "contas");
        Assert.DoesNotContain("900 000 001", (await contas.Trocar()).ToJsonString());
    }

    [Fact]
    public async Task Os_oradores_e_os_temas_sao_so_de_quem_faz_as_designacoes()
    {
        var a = s.NovoAparelho();
        await a.Criar();
        (string, string, long, object?) orador = ("orador", "or1", 0, new { nome = "Quem Vem", telefone = "900 000 002", congregacao = "Monte Verde", nota = "segredo-nota" }), discurso = ("discurso", "2026-12-28", 0, new { orador = "or1", tema = "7. Tema segredo", confirmado = true }), tema = ("tema", "7", 0, new { titulo = "Tema segredo" });
        await a.Trocar(orador, discurso, tema);
        foreach (var (quem, cargo) in new[] { ("ver", (string?)null), ("adm", "contas") })
        {
            var ele = cargo is null ? await a.ComConta(s, quem) : await a.ComConta(s, quem, cargo);
            var texto = (await ele.Bem(Get, "/meu")).ToJsonString() + (cargo is null ? "" : (await ele.Trocar()).ToJsonString());
            foreach (var segredo in new[] { "Quem Vem", "900 000 002", "segredo-nota", "Tema segredo" }) Assert.DoesNotContain(segredo, texto, StringComparison.Ordinal);
        }
        var faz = await a.ComConta(s, "faz", "designacoes");
        var tudo = (await faz.Trocar()).ToJsonString();
        Assert.Contains("900 000 002", tudo); Assert.Contains("Tema segredo", tudo);
        await faz.Trocar(("tema", "8", 0, new { titulo = "Outro" }));
        a.Ate = 0;
        Assert.Contains((await a.Trocar())["novos"]!.AsArray(), r => (string?)r!["tipo"] == "tema" && (string?)r["id"] == "8");
    }
}
