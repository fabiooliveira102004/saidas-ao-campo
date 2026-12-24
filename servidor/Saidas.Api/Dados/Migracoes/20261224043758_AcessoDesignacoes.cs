using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Saidas.Api.Dados.Migracoes
{
    /// <summary>
    /// Há um acesso novo, o de fazer as designações. Quem já podia fazer tudo continua a poder tudo. Aos outros não se dá
    /// nada, quem administra as contas é que escolhe.
    /// </summary>
    public partial class AcessoDesignacoes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
            insert into "AspNetUserClaims" ("UserId", "ClaimType", "ClaimValue")
            select "UserId", 'pode', 'designacoes' from "AspNetUserClaims"
            where "ClaimType" = 'pode' and "ClaimValue" in ('programa', 'pessoas', 'territorios', 'servico', 'escalas', 'contas')
            group by "UserId" having count(distinct "ClaimValue") = 6
            """);

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""delete from "AspNetUserClaims" where "ClaimType" = 'pode' and "ClaimValue" = 'designacoes'""");
    }
}
