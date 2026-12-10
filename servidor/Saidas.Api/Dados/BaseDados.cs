using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Saidas.Api.Dados;

public class BaseDados(DbContextOptions<BaseDados> opcoes) : IdentityUserContext<Utilizador, Guid>(opcoes), IDataProtectionKeyContext
{
    public DbSet<Congregacao> Congregacoes => Set<Congregacao>();
    public DbSet<Registo> Registos => Set<Registo>();
    public DbSet<Antigo> Antigos => Set<Antigo>();
    public DbSet<Convite> Convites => Set<Convite>();
    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.Entity<Congregacao>(e => e.Property(x => x.Nome).HasMaxLength(120));
        builder.Entity<Registo>(e =>
        {
            e.HasKey(x => new { x.CongregacaoId, x.Tipo, x.Id });
            e.Property(x => x.Tipo).HasMaxLength(20);
            e.Property(x => x.Id).HasMaxLength(60);
            e.Property(x => x.Dados).HasColumnType("jsonb");
            e.HasIndex(x => new { x.CongregacaoId, x.Versao });
            e.HasOne<Congregacao>().WithMany().HasForeignKey(x => x.CongregacaoId).OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<Antigo>(e =>
        {
            e.HasKey(x => x.Numero);
            e.Property(x => x.Tipo).HasMaxLength(20);
            e.Property(x => x.Id).HasMaxLength(60);
            e.Property(x => x.Dados).HasColumnType("jsonb");
            e.HasIndex(x => new { x.CongregacaoId, x.Tipo, x.Id, x.Numero });
            e.HasOne<Congregacao>().WithMany().HasForeignKey(x => x.CongregacaoId).OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<Utilizador>(e =>
        {
            e.Property(x => x.PessoaId).HasMaxLength(60);
            e.HasIndex(x => new { x.CongregacaoId, x.PessoaId }).IsUnique();
            // Um email é uma conta. O Identity confirma antes, isto trava dois pedidos ao mesmo tempo.
            e.HasIndex(x => x.NormalizedEmail).HasDatabaseName("EmailIndex").IsUnique();
            e.HasOne<Congregacao>().WithMany().HasForeignKey(x => x.CongregacaoId).OnDelete(DeleteBehavior.Cascade);
        });
        builder.Entity<Convite>(e =>
        {
            e.HasKey(x => x.Resumo);
            e.Property(x => x.Resumo).HasMaxLength(64);
            e.HasIndex(x => x.UtilizadorId).IsUnique();
            e.HasOne<Utilizador>().WithMany().HasForeignKey(x => x.UtilizadorId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}
