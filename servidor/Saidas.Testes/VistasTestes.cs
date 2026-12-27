using System.Globalization;
using System.Net;
using System.Text.Json.Nodes;
using Xunit;

namespace Saidas.Testes;

/// <summary>Quem administra escolhe o que cada cargo vê, e o que está fechado nem sai do servidor.</summary>
public class VistasTestes(Servidor s)
{
    private static readonly HttpMethod Get = HttpMethod.Get, Put = HttpMethod.Put;
    private static readonly string[] Costume = ["reunioes", "saidas", "eventos", "limpeza", "falar"];
    private static readonly string DeCostume = string.Join(' ', Costume);
    private static string Dia(int n) => DateTime.UtcNow.AddDays(n).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    private static string Ve(JsonNode r) => string.Join(' ', r["ve"]!.AsArray().Select(x => (string)x!));
    private static object N(string d) => new { d };
    private static async Task Cargos(Aparelho pai, string id, params string[] cargos)
    {
        pai.Ate = 0;
        var versao = (long)(await pai.Trocar())["novos"]!.AsArray().Single(x => (string)x!["tipo"]! == "pessoa" && (string)x["id"]! == id)!["versao"]!;
        await pai.Trocar(("pessoa", id, versao, new { nome = $"Pessoa {id}", grupo = "g1", cargos }));
    }

    /// <summary>A Ana está numa saída a dois sítios e numa parte com a Bia. O Caio tem outra saída e outra parte.</summary>
    private static async Task<(Aparelho Pai, Aparelho Ana)> Congregacao(Servidor s)
    {
        var pai = s.NovoAparelho();
        await pai.Criar();
        var ana = await pai.ComConta(s, "ana");
        await Cargos(pai, "ana");
        var mes = Dia(3)[..7];
        await pai.Trocar(
            ("cargo", "servo", 0, new { nome = "Servo ministerial", tipo = "nomeacao" }), ("cargo", "anciao", 0, new { nome = "Ancião", tipo = "nomeacao" }), ("cargo", "superintendente-servico", 0, new { nome = "Superintendente de serviço", tipo = "funcao" }),
            ("pessoa", "bia", 0, new { nome = "Bia", grupo = "g1" }), ("pessoa", "caio", 0, new { nome = "Caio", grupo = "g2", cargos = new[] { "superintendente-servico" } }),
            ("grupo", "g1", 0, new { nome = "Grupo Um" }), ("grupo", "g2", 0, new { nome = "Grupo Dois" }),
            ("local", "l1", 0, new { nome = "Sítio Um" }), ("local", "l2", 0, new { nome = "Sítio Dois" }), ("local", "l3", 0, new { nome = "Sítio Três" }),
            ("evento", "e1", 0, new { tipo = "assembleia", nome = "Assembleia", de = Dia(20), ate = Dia(20) }),
            ("limpeza", "salao", 0, new { como = "semana", semanas = new Dictionary<string, object[]> { [Dia(5)] = [N("g1")], [Dia(12)] = [N("g2")] }, gerais = Array.Empty<object>() }),
            ("mes", mes, 0, new { publicado = new { quando = Dia(0), dias = new object[] {
                new { id = "d1", data = Dia(3), locais = new[] { "Sítio Um", "Sítio Dois" }, saidas = new[] { new { id = "s1", hora = "09:30", nomes = new[] { N("ana"), N("caio") } } } },
                new { id = "d2", data = Dia(4), locais = new[] { "Sítio Três" }, saidas = new[] { new { id = "s2", hora = "15:00", nomes = new[] { N("caio") } } } } } } }),
            ("encontro", "x-meio", 0, new { semana = Dia(2), tipo = "meio", leitura = "Leitura da semana", canticos = new[] { "7" }, assistencia = 91, publicado = new { data = Dia(4), hora = "20:00", local = "Salão" }, partes = new object[] {
                new { id = "p1", papel = "conversa", titulo = "A parte dela", quem = N("ana"), com = N("bia") }, new { id = "p2", papel = "joia", titulo = "A parte dele", quem = N("caio") } } }));
        return (pai, ana);
    }

    [Fact]
    public async Task Enquanto_ninguem_mexe_cada_cargo_ve_o_costume()
    {
        var (pai, ana) = await Congregacao(s);
        foreach (var (cargos, mais) in new (string[], string[])[] { ([], []), (["nao-batizado"], []), (["inativo"], []), (["servo"], []), (["anciao"], ["grupos", "assistencia"]) })
        {
            await Cargos(pai, "ana", cargos);
            Assert.Equal(string.Join(' ', [.. Costume, .. mais]), Ve(await ana.Bem(Get, "/meu")));
        }
        Assert.Equal("reunioes saidas eventos limpeza falar grupo grupos assistencia", Ve(await pai.Bem(Get, "/meu")));
        Assert.Equal("reunioes saidas eventos limpeza falar grupos assistencia", Ve((await ana.Bem(Get, "/sessao"))["eu"]!));
    }

    [Fact]
    public async Task O_que_se_fecha_nem_chega_ao_telemovel_mas_o_que_e_da_pessoa_chega_sempre()
    {
        var (pai, ana) = await Congregacao(s);
        var antes = (await ana.Bem(Get, "/meu")).ToJsonString();
        foreach (var x in new[] { "Caio", "Três", "Grupo Dois", "Leitura da semana", "A parte dele", "Assembleia" }) Assert.Contains(JsonValue.Create(x).ToJsonString().Trim('"'), antes, StringComparison.Ordinal);
        await pai.Bem(Put, "/vistas/publicador", new { ve = Array.Empty<string>() });
        var r = await ana.Bem(Get, "/meu");
        Assert.Equal("", Ve(r));
        foreach (var x in new[] { "Caio", "caio", "Três", "Dois", "Leitura da semana", "A parte dele", "Assembleia" }) Assert.DoesNotContain(JsonValue.Create(x).ToJsonString().Trim('"'), r.ToJsonString(), StringComparison.Ordinal);
        // A saída dela, no lugar dela, e a parte dela com quem a faz.
        var dia = r["meses"]![0]!["dias"]!.AsArray().Single()!;
        Assert.Equal(["Sítio Um", ""], dia["locais"]!.AsArray().Select(x => (string)x!));
        Assert.Equal(["ana", null], dia["saidas"]![0]!["nomes"]!.AsArray().Select(x => (string?)x!["d"]));
        Assert.Equal("Sítio Um", (string)r["locais"]!.AsArray().Single()!["nome"]!);
        Assert.Equal(("ana", "bia"), ((string)r["encontros"]![0]!["partes"]!.AsArray().Single()!["quem"]!["d"]!, (string)r["encontros"]![0]!["partes"]![0]!["com"]!["d"]!));
        // A semana em que limpa o grupo dela, e mais nenhuma.
        Assert.Equal([Dia(5)], r["limpeza"]!["semanas"]!.AsObject().Select(x => x.Key));
        await ana.Bem(Put, "/meu/resposta", new { mes = Dia(3)[..7], saida = "s1", indice = 0, pode = true });
    }

    [Fact]
    public async Task Um_cargo_a_mais_junta_e_nunca_tira()
    {
        var (pai, ana) = await Congregacao(s);
        await pai.Bem(Put, "/vistas/publicador", new { ve = new[] { "saidas" } });
        await pai.Bem(Put, "/vistas/servo", new { ve = new[] { "assistencia", "grupo" } });
        Assert.Equal("saidas", Ve(await ana.Bem(Get, "/meu")));
        await Cargos(pai, "ana", "servo");
        var r = await ana.Bem(Get, "/meu");
        Assert.Equal("saidas grupo assistencia", Ve(r));
        Assert.Equal(["Bia", "Pessoa ana"], r["grupo"]!["pessoas"]!.AsArray().Select(x => (string)x!));
        Assert.Equal(91, (int)r["assistencia"]![0]!["quantos"]!);
        // Quem não é batizado tem a sua lista, e um cargo que só os batizados têm vale mais do que o resto que lá esteja.
        await Cargos(pai, "ana", "nao-batizado");
        Assert.Equal(DeCostume, Ve(await ana.Bem(Get, "/meu")));
        await Cargos(pai, "ana", "nao-batizado", "servo");
        Assert.Equal("saidas grupo assistencia", Ve(await ana.Bem(Get, "/meu")));
        // Um inativo não tem mais cargos nenhuns.
        await Cargos(pai, "ana", "inativo", "superintendente-servico");
        Assert.Equal(DeCostume, Ve(await ana.Bem(Get, "/meu")));
        // Sem lista, volta ao costume.
        await pai.Bem(Put, "/vistas/publicador", new { ve = (string[]?)null });
        await Cargos(pai, "ana");
        Assert.Equal(DeCostume, Ve(await ana.Bem(Get, "/meu")));
        // E ver como outra pessoa mostra o mesmo que ela vê, e não o que vê quem administra.
        await pai.Bem(Put, "/vistas/publicador", new { ve = new[] { "falar" } });
        Assert.Equal("falar", Ve(await pai.Bem(Get, "/meu/como/ana")));
    }

    [Fact]
    public async Task So_quem_administra_as_contas_escolhe_e_so_do_que_existe()
    {
        var (pai, ana) = await Congregacao(s);
        var trata = await pai.ComConta(s, "ze", "programa", "pessoas", "designacoes");
        foreach (var a in new[] { ana, trata })
        {
            await a.Recusa(HttpStatusCode.Forbidden, Get, "/vistas");
            await a.Recusa(HttpStatusCode.Forbidden, Put, "/vistas/publicador", new { ve = Array.Empty<string>() });
        }
        await pai.Recusa(HttpStatusCode.BadRequest, Put, "/vistas/publicador", new { ve = new[] { "telefones" } });
        await pai.Recusa(HttpStatusCode.NotFound, Put, "/vistas/nao-ha", new { ve = new[] { "saidas" } });
        await pai.Bem(Put, "/vistas/servo", new { ve = new[] { "grupo" } });
        var l = await pai.Bem(Get, "/vistas");
        Assert.Equal(["grupo"], l["mudadas"]!["servo"]!.AsArray().Select(x => (string)x!));
        Assert.Contains("Servo ministerial", l["cargos"]!.AsArray().Select(x => (string)x!["nome"]!));
        // Não anda na sincronização, nem se muda por lá.
        pai.Ate = 0;
        Assert.DoesNotContain((await pai.Trocar())["novos"]!.AsArray(), x => (string)x!["tipo"]! == "vista");
        await pai.Recusa(HttpStatusCode.BadRequest, HttpMethod.Post, "/sincronizar", pai.Pedido(("vista", "publicador", 0, new { ve = new[] { "grupos" } })));
    }
}
