using System.Net;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Saidas.Api;
using Saidas.Api.Contas;
using Saidas.Api.Dados;
using Saidas.Api.Registos;

var construtor = WebApplication.CreateBuilder(args);
var definicoes = construtor.Configuration;
var producao = construtor.Environment.IsProduction();
if (producao && string.IsNullOrEmpty(definicoes["ChaveCriacao"])) throw new InvalidOperationException("Falta ChaveCriacao. Sem ela, qualquer pessoa criava uma congregação neste servidor.");

construtor.WebHost.ConfigureKestrel(k => { k.AddServerHeader = false; k.Limits.MaxRequestBodySize = 8 * 1024 * 1024; });
var servicos = construtor.Services;
servicos.AddDbContext<BaseDados>((s, o) => o.UseNpgsql(Ligacao.Arrumar(s.GetRequiredService<IConfiguration>().GetConnectionString("Saidas"))));
servicos.AddSingleton(TimeProvider.System);
servicos.AddSingleton<IGoogle, GoogleVerdadeiro>();
servicos.AddExceptionHandler<TratarErros>();
servicos.AddProblemDetails();
servicos.AddResponseCompression(o => o.EnableForHttps = false);

servicos.AddAuthentication(IdentityConstants.ApplicationScheme).AddIdentityCookies();
servicos.AddAuthorization();
servicos.ConfigureApplicationCookie(o =>
{
    // No próprio computador não há HTTPS, e o Safari deita fora os cookies seguros que venham de http://localhost.
    o.Cookie.Name = producao ? "__Host-saidas" : "saidas-local";
    o.Cookie.HttpOnly = true;
    o.Cookie.SecurePolicy = producao ? CookieSecurePolicy.Always : CookieSecurePolicy.SameAsRequest;
    o.Cookie.SameSite = SameSiteMode.Strict;
    o.Cookie.Path = "/";
    o.ExpireTimeSpan = TimeSpan.FromDays(120);
    o.SlidingExpiration = true;
});
servicos.AddIdentityCore<Utilizador>(o =>
{
    // O comprimento protege mais do que obrigar a símbolos, e quem usa isto não quer decorar símbolos.
    o.Password.RequiredLength = 8;
    o.Password.RequireDigit = o.Password.RequireLowercase = o.Password.RequireUppercase = o.Password.RequireNonAlphanumeric = false;
    o.Password.RequiredUniqueChars = 4;
    o.User.RequireUniqueEmail = true;
    o.User.AllowedUserNameCharacters = "";
    o.Lockout.MaxFailedAccessAttempts = 8;
    o.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
}).AddEntityFrameworkStores<BaseDados>().AddSignInManager();
servicos.Configure<SecurityStampValidatorOptions>(o => o.ValidationInterval = TimeSpan.FromMinutes(2));
// As chaves dos cookies ficam na base de dados. Sem isto, cada vez que o servidor acordasse toda a gente tinha de entrar outra vez.
servicos.AddDataProtection().SetApplicationName("saidas-ao-campo").PersistKeysToDbContext<BaseDados>();

var atrasDeProxy = definicoes.GetValue<bool>("Proxy:Confiar");
servicos.AddRateLimiter(o =>
{
    o.RejectionStatusCode = 429;
    o.OnRejected = async (c, parar) => await c.HttpContext.Response.WriteAsJsonAsync(new { erro = "Foram muitos pedidos seguidos. Espera um minuto." }, parar);
    // À frente do Render está a Cloudflare, que escreve sempre este cabeçalho por cima do que o cliente mandar. O
    // X-Forwarded-For traz lá pelo meio o endereço de máquinas do Render, e contar por esse castigava toda a gente.
    string Quem(HttpContext c) => atrasDeProxy && c.Request.Headers["CF-Connecting-IP"].ToString() is { Length: > 0 and < 60 } ip ? ip : c.Connection.RemoteIpAddress?.ToString() ?? "";
    var limite = definicoes.GetValue("Limites:Entrar", 20);
    o.AddPolicy("entrar", c => RateLimitPartition.GetFixedWindowLimiter(Quem(c), _ => new() { PermitLimit = limite, Window = TimeSpan.FromMinutes(1) }));
    o.AddPolicy("meu", c => RateLimitPartition.GetFixedWindowLimiter(c.User.Identity?.Name ?? Quem(c), _ => new() { PermitLimit = 30, Window = TimeSpan.FromMinutes(1) }));
    o.AddPolicy("designar", c => RateLimitPartition.GetFixedWindowLimiter(c.User.Identity?.Name ?? Quem(c), _ => new() { PermitLimit = 120, Window = TimeSpan.FromMinutes(1) }));
    // No salão toda a gente sai pela mesma ligação, e por isso conta como um só.
    var tudo = definicoes.GetValue("Limites:Tudo", 1500);
    o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(c => RateLimitPartition.GetFixedWindowLimiter(Quem(c), _ => new() { PermitLimit = tudo, Window = TimeSpan.FromMinutes(1) }));
});
if (atrasDeProxy)
    servicos.Configure<ForwardedHeadersOptions>(o =>
    {
        o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        o.ForwardLimit = 1;
        o.KnownIPNetworks.Clear();
        o.KnownProxies.Clear();
    });

var app = construtor.Build();
if (definicoes.GetValue("MigrarAoArrancar", true))
{
    await using var ambito = app.Services.CreateAsyncScope();
    await ambito.ServiceProvider.GetRequiredService<BaseDados>().Database.MigrateAsync();
}

if (atrasDeProxy) app.UseForwardedHeaders();
app.UseExceptionHandler();
app.Use(async (c, seguinte) =>
{
    var h = c.Response.Headers;
    h.XContentTypeOptions = "nosniff";
    h.XFrameOptions = "DENY";
    h["Referrer-Policy"] = "no-referrer";
    h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
    // O botão do Google precisa do seu próprio guião, moldura e estilos. Só se abre a porta quando está ligado.
    var google = c.RequestServices.GetRequiredService<IGoogle>().IdCliente is null ? "" : " https://accounts.google.com/gsi/";
    h.ContentSecurityPolicy = $"default-src 'self'; script-src 'self'{google}{(google == "" ? "" : "client")}; style-src 'self' 'unsafe-inline'{google}{(google == "" ? "" : "style")}; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'{google}; frame-src {(google == "" ? "'none'" : google)}; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
    if (google != "") h["Cross-Origin-Opener-Policy"] = "same-origin-allow-popups";
    if (producao) h.StrictTransportSecurity = "max-age=31536000";
    await seguinte();
});
app.UseResponseCompression();
app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = f => f.Context.Response.Headers.CacheControl = f.Context.Request.Path.StartsWithSegments("/assets") ? "public, max-age=31536000, immutable" : "no-cache",
});
app.UseAuthentication();
app.UseRateLimiter();
app.UseAuthorization();

var api = app.MapGroup("/api").AddEndpointFilter(async (p, seguinte) =>
{
    p.HttpContext.Response.Headers.CacheControl = "no-store";
    return await seguinte(p);
});
// Outro site não consegue pôr este cabeçalho, por isso não consegue agir em nome de quem está dentro.
app.Use(async (c, seguinte) =>
{
    if (c.Request.Path.StartsWithSegments("/api") && !HttpMethods.IsGet(c.Request.Method) && c.Request.Headers["X-Saidas"] != "1") throw new Recusa(403, "Pedido recusado.");
    await seguinte();
});
Entradas.Mapear(api);
Sincronizar.Mapear(api);
Meu.Mapear(api);
Vistas.Mapear(api);
api.MapFallback(() => Results.Json(new { erro = "Não existe." }, statusCode: (int)HttpStatusCode.NotFound));
// O Render pergunta aqui se a app está viva. Não toca na base de dados, para o Neon poder adormecer.
app.MapGet("/saude", () => "bem");
app.Run();
