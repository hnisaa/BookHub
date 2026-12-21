# BookHub – Render (veya herhangi bir Docker ortamı) için yayın paketi
# 1) Derleme aşaması: .NET 10 SDK ile sunucuyu derle
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY server/BookHub.csproj server/
RUN dotnet restore server/BookHub.csproj
COPY server/ server/
RUN dotnet publish server/BookHub.csproj -c Release -o /out --no-restore

# 2) Çalışma aşaması: yalnızca ASP.NET Core çalışma ortamı
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /out ./server/
COPY wwwroot/ ./wwwroot/
COPY database/schema.sql database/katalog.json ./database/

# Proje kökü /app; veritabanı ilk açılışta schema.sql + katalog.json ile oluşturulur.
# Render HTTPS'i kendi önünde çözer; ForwardedHeaders ile site bağlantının HTTPS olduğunu bilir.
ENV BOOKHUB_ROOT=/app \
    BOOKHUB_NO_BROWSER=1 \
    ASPNETCORE_FORWARDEDHEADERS_ENABLED=true \
    PORT=10000
EXPOSE 10000

# Ücretsiz planda disk kalıcı değildir: yeniden başlatmada veritabanı katalogdan yeniden kurulur.
WORKDIR /app/server
ENTRYPOINT ["dotnet", "BookHub.dll"]
