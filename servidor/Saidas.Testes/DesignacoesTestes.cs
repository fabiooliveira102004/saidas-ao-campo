using System.Globalization;
using System.Net;
using System.Text.Json.Nodes;
using Xunit;

namespace Saidas.Testes;

public class DesignacoesTestes(Servidor s)
{
    private static readonly HttpMethod Get = HttpMethod.Get, Post = HttpMethod.Post, Put = HttpMethod.Put;
    private static string Dia(int n) => DateTime.UtcNow.AddDays(n).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    private static readonly string Data = Dia(5);
    private const string E1 = "2026-12-28-meio";

    /// <summary>Uma reunião em que a ana faz a leitura e o rui e o zé fazem uma demonstração. Há quatro suplentes.</summary>
    private static object Encontro(bool publicado = true, string? data = null, object? leitura = null, string[]? suplentes = null) => new
    {
        semana = "2026-12-28", tipo = "meio", leitura = "Génesis 1", canticos = new[] { "11" }, evitar = new[] { "segredo-evitar" },
        partes = new object[]
        {
            new { id = "p1", papel = "leitura", titulo = "Leitura", minutos = 4, quem = leitura ?? new { d = "ana", a = 1 }, suplentes = new[] { suplentes ?? ["um", "dois", "tres", "quatro"] } },
            new { id = "p2", papel = "demonstracao", quem = new { d = "rui" }, com = new { d = "ze" }, suplentes = new[] { ["dois"], new[] { "dois", "tres" } } },
            new { id = "p3", papel = "oracao-final", quem = new { t = "Visitante" } },
        },
        publicado = publicado ? new { quando = "2026-12-24", data = data ?? Data, hora = "20:00", local = "Salão" } : null,
    };
    private static async Task<(Aparelho Pai, Aparelho Ana)> Comecar(Servidor s, object? encontro = null)
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        var ana = await pai.ComConta(s, "ana");
        await pai.Trocar([.. new[] { "um", "dois", "tres", "quatro", "rui", "ze" }.Select(p => ("pessoa", p, 0L, (object?)new { nome = $"Pessoa {p}", ativo = true, telefone = "912345678" })), ("encontro", E1, 0, encontro ?? Encontro())]);
        return (pai, ana);
    }
    private static async Task<JsonNode> Reuniao(Aparelho a) { a.Ate = 0; return (await a.Trocar())["novos"]!.AsArray().Single(x => (string)x!["tipo"]! == "encontro")!["dados"]!; }
    private static object Resposta(bool pode, string parte = "p1", int lado = 0, string encontro = E1) => new { encontro, parte, lado, pode };

    [Fact]
    public async Task Quem_so_ve_recebe_o_programa_da_reuniao_e_nao_o_que_esta_por_tras()
    {
        var (pai, ana) = await Comecar(s);
        var r = await ana.Bem(Get, "/meu");
        var x = r["encontros"]!.AsArray().Single()!;
        Assert.Equal((Data, "20:00", "Salão", "Génesis 1"), ((string)x["data"]!, (string)x["hora"]!, (string)x["local"]!, (string)x["leitura"]!));
        Assert.Equal("ana", (string)x["partes"]![0]!["quem"]!["d"]!);
        Assert.Equal("Visitante", (string)x["partes"]![2]!["quem"]!["t"]!);
        // Os nomes que lá estão, e mais ninguém.
        Assert.Equal(["ana", "rui", "ze"], r["pessoas"]!.AsArray().Select(p => (string)p!["id"]!).Order(StringComparer.Ordinal));
        var texto = r.ToJsonString();
        foreach (var segredo in new[] { "suplentes", "segredo-evitar", "quatro", "912345678" }) Assert.DoesNotContain(segredo, texto, StringComparison.Ordinal);
        // Por publicar ou já antiga, não se vê.
        await pai.Trocar(("encontro", E1, pai.Ate, Encontro(publicado: false)));
        Assert.Empty((await ana.Bem(Get, "/meu"))["encontros"]!.AsArray());
        await ana.Recusa(HttpStatusCode.NotFound, Put, "/meu/designacao", Resposta(true));
    }

    [Fact]
    public async Task Aceitar_fica_escrito_e_nao_muda_o_programa()
    {
        var (pai, ana) = await Comecar(s);
        await ana.Bem(Put, "/meu/designacao", Resposta(true));
        var minha = (await ana.Bem(Get, "/meu"))["aceites"]!.AsArray().Single()!;
        Assert.Equal((E1, "p1", 0, true, Data), ((string)minha["encontro"]!, (string)minha["parte"]!, (int)minha["lado"]!, (bool)minha["pode"]!, (string)minha["data"]!));
        Assert.Equal("ana", (string)(await Reuniao(pai))["partes"]![0]!["quem"]!["d"]!);
        // As partes dos outros não são dela.
        await ana.Recusa(HttpStatusCode.NotFound, Put, "/meu/designacao", Resposta(true, "p2"));
        await ana.Recusa(HttpStatusCode.NotFound, Put, "/meu/designacao", Resposta(false, "p2", 1));
        await ana.Recusa(HttpStatusCode.NotFound, Put, "/meu/designacao", Resposta(false, "nada"));
        await ana.Recusa(HttpStatusCode.BadRequest, Put, "/meu/designacao", Resposta(false, "p1", 2));
    }

    [Fact]
    public async Task O_que_o_responsavel_marca_por_alguem_aparece_a_essa_pessoa()
    {
        var (pai, ana) = await Comecar(s);
        await pai.Trocar(("aceite", $"{E1}-p1-0-ana", 0, new { encontro = E1, parte = "p1", lado = 0, pessoa = "ana", pode = true, data = Data }));
        Assert.True((bool)(await ana.Bem(Get, "/meu"))["aceites"]!.AsArray().Single()!["pode"]!);
        // Se ela responder depois, é a mesma resposta que muda, e não uma segunda.
        await ana.Bem(Put, "/meu/designacao", Resposta(false));
        Assert.False((bool)(await ana.Bem(Get, "/meu"))["aceites"]!.AsArray().Single()!["pode"]!);
    }

    [Fact]
    public async Task Quem_recusa_da_o_lugar_ao_primeiro_que_ainda_serve()
    {
        var (pai, ana) = await Comecar(s);
        // Um está ausente, o dois tem uma indicação dos anciãos, o três entrou entretanto noutra parte.
        await pai.Trocar(("pessoa", "pai", 0, new { nome = "Pai", cargos = new[] { "anciao" } }));
        await pai.Trocar(("ausencia", "a1", 0, new { pessoa = "um", de = Dia(4), ate = Dia(6) }), ("limite", "l1", 0, new { pessoa = "dois", tipo = "papeis", papeis = new[] { "leitura" } }), ("limite", "l2", 0, new { pessoa = "quatro", tipo = "nada", ate = Dia(-3) }));
        var agora = (await Reuniao(pai)).DeepClone();
        agora["partes"]![1]!["com"] = new JsonObject { ["d"] = "tres" };
        await pai.Trocar(("encontro", E1, pai.Ate, agora));
        pai.Ate = 0;
        var versao = (await pai.Trocar())["novos"]!.AsArray().Single(x => (string)x!["tipo"]! == "encontro")!;
        Assert.Equal("ana", (string)versao["dados"]!["partes"]![0]!["quem"]!["d"]!);
        if ((string?)versao["dados"]!["partes"]![1]!["com"]!["d"] != "tres") await pai.Trocar(("encontro", E1, (long)versao["versao"]!, agora));

        Assert.True((bool)(await ana.Bem(Put, "/meu/designacao", Resposta(false)))["entrou"]!);
        var parte = (await Reuniao(pai))["partes"]![0]!;
        Assert.Equal("quatro", (string)parte["quem"]!["d"]!);
        // Quem trata disto sabe quem recusou. Os outros só veem o programa como ficou.
        pai.Ate = 0;
        Assert.Contains((await pai.Trocar())["novos"]!.AsArray(), x => (string)x!["tipo"]! == "aceite" && (string)x["dados"]!["pessoa"]! == "ana" && !(bool)x["dados"]!["pode"]!);
        // Já entrou outra pessoa, por isso voltar atrás tem de ser combinado.
        await ana.Recusa(HttpStatusCode.Conflict, Put, "/meu/designacao", Resposta(true));
        await ana.Recusa(HttpStatusCode.NotFound, Put, "/meu/designacao", Resposta(false));
    }

    [Fact]
    public async Task Se_nao_ha_mais_ninguem_o_lugar_fica_vazio_e_a_pessoa_pode_voltar()
    {
        var (pai, ana) = await Comecar(s, Encontro(suplentes: ["rui", "nao-existe"]));
        Assert.False((bool)(await ana.Bem(Put, "/meu/designacao", Resposta(false)))["entrou"]!);
        Assert.Null((await Reuniao(pai))["partes"]![0]!["quem"]!["d"]);
        await ana.Bem(Put, "/meu/designacao", Resposta(true));
        Assert.Equal("ana", (string)(await Reuniao(pai))["partes"]![0]!["quem"]!["d"]!);
    }

    [Fact]
    public async Task Quem_ficou_inativo_depois_de_publicar_ja_nao_entra_no_lugar_de_ninguem()
    {
        var (pai, ana) = await Comecar(s, Encontro(suplentes: ["um", "dois", "tres"]));
        pai.Ate = 0;
        var fichas = (await pai.Trocar())["novos"]!.AsArray().Where(x => (string)x!["tipo"]! == "pessoa").ToDictionary(x => (string)x!["id"]!, x => (long)x!["versao"]!);
        await pai.Trocar(("pessoa", "um", fichas["um"], new { nome = "Um", ativo = true, cargos = new[] { "inativo" } }), ("pessoa", "dois", fichas["dois"], new { nome = "Dois", ativo = true, cargos = new[] { "nao-batizado", "inativo" } }));
        Assert.True((bool)(await ana.Bem(Put, "/meu/designacao", Resposta(false)))["entrou"]!);
        Assert.Equal("tres", (string)(await Reuniao(pai))["partes"]![0]!["quem"]!["d"]!);
        // Estar inativo não se conta a quem só vê o programa.
        Assert.DoesNotContain("inativo", (await ana.Bem(Get, "/meu")).ToJsonString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Duas_pessoas_que_nao_podem_ficar_juntas_nunca_sao_chamadas_uma_para_a_outra()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        var ze = await pai.ComConta(s, "ze");
        await pai.Trocar(("pessoa", "pai", 0, new { nome = "Pai", cargos = new[] { "anciao" } }), ("pessoa", "dois", 0, new { nome = "D" }), ("pessoa", "tres", 0, new { nome = "T" }), ("pessoa", "rui", 0, new { nome = "R" }), ("encontro", E1, 0, Encontro()));
        await pai.Trocar(("limite", "l1", 0, new { pessoa = "rui", tipo = "par", com = "dois" }));
        await ze.Bem(Put, "/meu/designacao", Resposta(false, "p2", 1));
        Assert.Equal("tres", (string)(await Reuniao(pai))["partes"]![1]!["com"]!["d"]!);
    }

    [Fact]
    public async Task Uma_reuniao_que_ja_passou_nao_se_muda()
    {
        var (_, ana) = await Comecar(s, Encontro(data: Dia(-3)));
        await ana.Recusa(HttpStatusCode.Conflict, Put, "/meu/designacao", Resposta(false));
    }

    [Fact]
    public async Task As_indicacoes_so_chegam_a_anciaos_e_a_quem_administra()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        var limite = new { pessoa = "x", tipo = "nota", nota = "so para anciaos" };
        // Administra as contas, por isso vê tudo mesmo sem ser ancião.
        await pai.Trocar(("pessoa", "pai", 0, new { nome = "Pai" }), ("pessoa", "x", 0, new { nome = "X" }));
        Assert.Contains("anciao", (await pai.Bem(Get, "/sessao"))["eu"]!["pode"]!.AsArray().Select(x => (string)x!));
        // Não há ainda nenhum, por isso o primeiro pode pôr-se a si.
        await pai.Trocar(("pessoa", "pai", 1, new { nome = "Pai", cargos = new[] { "anciao" } }));
        await pai.Trocar(("limite", "l1", 0, limite));

        var secretario = await pai.ComConta(s, "sec", "pessoas", "designacoes", "programa");
        async Task NaoVe(Aparelho a)
        {
            a.Ate = 0;
            Assert.DoesNotContain("so para anciaos", (await a.Trocar()).ToJsonString(), StringComparison.Ordinal);
            Assert.DoesNotContain("so para anciaos", (await a.Bem(Get, "/meu")).ToJsonString(), StringComparison.Ordinal);
            await a.Recusa(HttpStatusCode.Forbidden, Post, "/sincronizar", a.Pedido(("limite", "l9", 0, limite)));
            await a.Recusa(HttpStatusCode.Forbidden, Get, "/antigos/limite/l1");
        }
        await NaoVe(secretario);
        // Não se pode fazer ancião a si próprio, nem dar esse poder a uma conta. O resto do pedido entra.
        var ficha = (await secretario.Trocar())["novos"]!.AsArray();
        secretario.Ate = 0;
        var minha = (await secretario.Trocar())["novos"]!.AsArray().Single(x => (string)x!["id"]! == "sec")!;
        var r = await secretario.Trocar(("pessoa", "sec", (long)minha["versao"]!, new { nome = "Sec", cargos = new[] { "anciao" } }), ("pessoa", "y", 0, new { nome = "Y" }));
        Assert.Equal(["pessoa/sec"], r["recusados"]!.AsArray().Select(x => (string)x!));
        await NaoVe(secretario);
        await pai.Recusa(HttpStatusCode.BadRequest, Put, "/contas/sec", new { email = Aparelho.NovoEmail(), pode = new[] { "pessoas", "anciao" } });
        // Só com as contas vê os nomes. Com as contas e as pessoas vê tudo, sem ser ancião.
        await NaoVe(await pai.ComConta(s, "so", "contas"));
        Assert.Contains("so para anciaos", (await (await pai.ComConta(s, "adm", "pessoas", "contas")).Trocar()).ToJsonString(), StringComparison.Ordinal);

        // Um ancião pode dizer que ele também é, e então recebe tudo de novo.
        await pai.Trocar(("pessoa", "sec", (long)minha["versao"]!, new { nome = "Sec", cargos = new[] { "anciao" } }));
        Assert.Contains("so para anciaos", (await secretario.Trocar()).ToJsonString(), StringComparison.Ordinal);
        // Um ancião sem acesso às pessoas nem às designações não as recebe.
        var outro = await pai.ComConta(s, "outro", "territorios");
        pai.Ate = 0;
        var o = (await pai.Trocar())["novos"]!.AsArray().Single(x => (string)x!["id"]! == "outro")!;
        await pai.Trocar(("pessoa", "outro", (long)o["versao"]!, new { nome = "O", cargos = new[] { "anciao" } }));
        await NaoVe(outro);
    }

    [Fact]
    public async Task O_responsavel_que_nao_e_anciao_so_sabe_que_nomes_saltar()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        await pai.Trocar([("pessoa", "pai", 0, new { nome = "Pai", cargos = new[] { "anciao" } }), .. new[] { "x", "y", "z" }.Select(p => ("pessoa", p, 0L, (object?)new { nome = p }))]);
        await pai.Trocar(("limite", "l1", 0, new { pessoa = "x", tipo = "papeis", papeis = new[] { "leitura" }, nota = "so para anciaos" }), ("limite", "l2", 0, new { pessoa = "y", tipo = "par", com = "z" }), ("limite", "l3", 0, new { pessoa = "z", tipo = "nada", ate = Dia(2) }));
        var servo = await pai.ComConta(s, "servo", "designacoes");
        object[] nomes = [new { papel = "leitura", pessoa = "x" }, new { papel = "indicador", pessoa = "x" }, new { papel = "ajudante", pessoa = "z", com = "y" }, new { papel = "ajudante", pessoa = "z", com = "x" }];
        async Task<string> Saltar(string data) => (await servo.Bem(Post, "/designacoes/saltar", new { data, nomes })).ToJsonString();
        Assert.Equal("{\"saltar\":[0,2]}", await Saltar(Data));
        Assert.Equal("{\"saltar\":[0,2,3]}", await Saltar(Dia(1)));

        await servo.Recusa(HttpStatusCode.BadRequest, Post, "/designacoes/saltar", new { data = Data });
        var publicador = await pai.ComConta(s, "pub");
        await publicador.Recusa(HttpStatusCode.Forbidden, Post, "/designacoes/saltar", new { data = Data, nomes });
    }

    [Fact]
    public async Task Tirar_uma_pessoa_tira_as_indicacoes_e_as_respostas_dela()
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        await pai.Trocar(("pessoa", "pai", 0, new { nome = "Pai", cargos = new[] { "anciao" } }), ("pessoa", "x", 0, new { nome = "X" }), ("pessoa", "y", 0, new { nome = "Y" }));
        await pai.Trocar(("limite", "l1", 0, new { pessoa = "x", tipo = "nada" }), ("limite", "l2", 0, new { pessoa = "y", tipo = "par", com = "x" }), ("limite", "l3", 0, new { pessoa = "y", tipo = "nada" }), ("aceite", "a1", 0, new { encontro = E1, parte = "p1", lado = 0, pessoa = "x", pode = true }));
        pai.Ate = 0;
        var x = (await pai.Trocar())["novos"]!.AsArray().Single(r => (string)r!["id"]! == "x")!;
        await pai.Trocar(("pessoa", "x", (long)x["versao"]!, null));
        pai.Ate = 0;
        Assert.Equal(["limite/l3", "pessoa/pai", "pessoa/y"], (await pai.Trocar())["novos"]!.AsArray().Select(r => $"{r!["tipo"]}/{r["id"]}").Order(StringComparer.Ordinal));
    }
}
