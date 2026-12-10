using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Saidas.Api.Dados;

/// <summary>Só para o comando dotnet ef criar migrações sem precisar de uma base de dados a sério.</summary>
internal sealed class ParaDesenhar : IDesignTimeDbContextFactory<BaseDados>
{
    public BaseDados CreateDbContext(string[] args) => new(new DbContextOptionsBuilder<BaseDados>().UseNpgsql("Host=localhost").Options);
}
