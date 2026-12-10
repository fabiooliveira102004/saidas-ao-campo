using Microsoft.AspNetCore.Diagnostics;

namespace Saidas.Api;

/// <summary>Um pedido que não se pode cumprir. A mensagem é para a pessoa ler, em português simples.</summary>
public class Recusa(int estado, string mensagem) : Exception(mensagem)
{
    public int Estado { get; } = estado;
}

internal sealed class TratarErros(ILogger<TratarErros> registo) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext contexto, Exception erro, CancellationToken parar)
    {
        var (estado, mensagem) = erro switch
        {
            Recusa r => (r.Estado, r.Message),
            BadHttpRequestException b => (b.StatusCode, b.StatusCode == 413 ? "Isto é demasiado grande para guardar." : "Pedido inválido."),
            _ => (500, "O servidor não conseguiu fazer isto. Tenta outra vez."),
        };
        if (estado == 500) registo.LogError(erro, "Falhou {Metodo} {Caminho}", contexto.Request.Method, contexto.Request.Path);
        contexto.Response.StatusCode = estado;
        await contexto.Response.WriteAsJsonAsync(new { erro = mensagem }, parar);
        return true;
    }
}
