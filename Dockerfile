# A API em ASP.NET Core serve também a app, na mesma origem.

# 1. A app, com as dependências exatamente como estão no lockfile.
FROM node:24-alpine AS app
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html tsconfig.json vite.config.ts acessos.json ./
COPY public ./public
COPY src ./src
# A app fica a saber que este endereço tem sempre servidor, mesmo quando ele demora a acordar.
RUN VITE_COM_SERVIDOR=1 npx vite build

# 2. A API em Release.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api
WORKDIR /src/servidor
COPY acessos.json /src/
COPY servidor/ ./
RUN dotnet publish Saidas.Api/Saidas.Api.csproj -c Release -o /publicar

# 3. Só o necessário para correr, com o utilizador sem privilégios da imagem da Microsoft.
FROM mcr.microsoft.com/dotnet/aspnet:10.0
# O Npgsql procura a biblioteca do Kerberos ao arrancar.
RUN apt-get update && apt-get install -y --no-install-recommends libgssapi-krb5-2 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=api /publicar ./
COPY --from=app /app/dist ./wwwroot
# O Render manda o tráfego para a porta 10000 e trata do HTTPS à frente, por isso se confia no X-Forwarded-*.
ENV ASPNETCORE_HTTP_PORTS=10000 ASPNETCORE_ENVIRONMENT=Production Proxy__Confiar=true DOTNET_gcServer=0 DOTNET_GCHeapHardLimit=0x14000000
EXPOSE 10000
USER $APP_UID
ENTRYPOINT ["dotnet", "Saidas.Api.dll"]
