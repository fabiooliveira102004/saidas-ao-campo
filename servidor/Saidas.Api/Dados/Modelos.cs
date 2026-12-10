using Microsoft.AspNetCore.Identity;

namespace Saidas.Api.Dados;

/// <summary>Tudo pertence a uma congregação e nunca sai dela.</summary>
public class Congregacao
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string Nome { get; set; }

    /// <summary>Sobe um de cada vez que algo muda. É o que permite pedir só as novidades.</summary>
    public long Relogio { get; set; }
    public DateTimeOffset Criada { get; set; }
}

/// <summary>
/// Uma pessoa, um mês, um território. O conteúdo é JSON porque a app trabalha sem internet e junta as mudanças
/// registo a registo. O servidor trata de quem pode ler e escrever cada tipo, das versões e do histórico.
/// </summary>
public class Registo
{
    public Guid CongregacaoId { get; set; }
    public required string Tipo { get; set; }
    public required string Id { get; set; }

    /// <summary>Vazio quando foi apagado. A linha fica, para os outros aparelhos saberem.</summary>
    public string? Dados { get; set; }
    public long Versao { get; set; }
    public DateTimeOffset Alterado { get; set; }
    public Guid? AlteradoPor { get; set; }
}

/// <summary>Como um registo estava antes de ser mudado.</summary>
public class Antigo
{
    public long Numero { get; set; }
    public Guid CongregacaoId { get; set; }
    public required string Tipo { get; set; }
    public required string Id { get; set; }
    public required string Dados { get; set; }
    public DateTimeOffset Guardado { get; set; }
}

/// <summary>A conta de uma pessoa da lista. Nasce quando se junta um email a essa pessoa.</summary>
public class Utilizador : IdentityUser<Guid>
{
    public Guid CongregacaoId { get; set; }

    /// <summary>O registo do tipo pessoa a que a conta pertence.</summary>
    public required string PessoaId { get; set; }
    public DateTimeOffset Criado { get; set; }
    public DateTimeOffset? UltimaEntrada { get; set; }
}

/// <summary>O link para entrar a primeira vez ou escolher outra palavra-passe. Só se guarda o resumo.</summary>
public class Convite
{
    public required string Resumo { get; set; }
    public Guid UtilizadorId { get; set; }
    public DateTimeOffset Expira { get; set; }
}
