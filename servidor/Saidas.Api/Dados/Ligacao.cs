using Npgsql;

namespace Saidas.Api.Dados;

/// <summary>O Neon mostra a ligação como postgresql://… e o Npgsql quer Host=…. Aceitam-se as duas formas.</summary>
public static class Ligacao
{
    public static string Arrumar(string? texto)
    {
        texto = texto?.Trim();
        if (string.IsNullOrEmpty(texto)) throw new InvalidOperationException("Falta a ligação à base de dados em ConnectionStrings__Saidas.");
        if (!texto.StartsWith("postgres://", StringComparison.Ordinal) && !texto.StartsWith("postgresql://", StringComparison.Ordinal)) return texto;
        var u = new Uri(texto);
        var quem = u.UserInfo.Split(':', 2);
        var local = u.Host is "localhost" or "127.0.0.1";
        return new NpgsqlConnectionStringBuilder
        {
            Host = u.Host,
            Port = u.Port > 0 ? u.Port : 5432,
            Database = u.AbsolutePath.Trim('/'),
            Username = Uri.UnescapeDataString(quem[0]),
            Password = quem.Length > 1 ? Uri.UnescapeDataString(quem[1]) : null,
            SslMode = local ? SslMode.Prefer : SslMode.VerifyFull,
            MaxPoolSize = 10,
            Timeout = 20,
            // O Neon adormece passados cinco minutos e corta as ligações paradas. Assim nunca se pega numa já cortada.
            ConnectionIdleLifetime = 60,
        }.ConnectionString;
    }
}
