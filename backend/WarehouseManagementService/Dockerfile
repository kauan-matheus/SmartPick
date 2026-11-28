# Contexto de build: ./backend (precisa enxergar Shared.Communication)
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

COPY Shared.Communication/*.csproj Shared.Communication/
COPY WarehouseManagementService/WarehouseManagementService.Api/*.csproj WarehouseManagementService/WarehouseManagementService.Api/
COPY WarehouseManagementService/WarehouseManagementService.Application/*.csproj WarehouseManagementService/WarehouseManagementService.Application/
COPY WarehouseManagementService/WarehouseManagementService.Communication/*.csproj WarehouseManagementService/WarehouseManagementService.Communication/
COPY WarehouseManagementService/WarehouseManagementService.Domain/*.csproj WarehouseManagementService/WarehouseManagementService.Domain/
COPY WarehouseManagementService/WarehouseManagementService.Infra.Data/*.csproj WarehouseManagementService/WarehouseManagementService.Infra.Data/
COPY WarehouseManagementService/WarehouseManagementService.Infra.IOC/*.csproj WarehouseManagementService/WarehouseManagementService.Infra.IOC/
COPY WarehouseManagementService/WarehouseManagementService.Seeder/*.csproj WarehouseManagementService/WarehouseManagementService.Seeder/
RUN dotnet restore WarehouseManagementService/WarehouseManagementService.Api \
 && dotnet restore WarehouseManagementService/WarehouseManagementService.Seeder

COPY Shared.Communication Shared.Communication
COPY WarehouseManagementService WarehouseManagementService
RUN dotnet publish WarehouseManagementService/WarehouseManagementService.Api -c Release -o /app/api --no-restore \
 && dotnet publish WarehouseManagementService/WarehouseManagementService.Seeder -c Release -o /app/migrator --no-restore

# Job one-shot: aplica migrations + seed (idempotente)
FROM mcr.microsoft.com/dotnet/aspnet:9.0-alpine AS migrator
WORKDIR /app
ENV DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1
COPY --from=build /app/migrator .
USER app
ENTRYPOINT ["dotnet", "WarehouseManagementService.Seeder.dll"]

# Imagem final da API (último estágio = padrão)
FROM mcr.microsoft.com/dotnet/aspnet:9.0-alpine
WORKDIR /app
ENV DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1
COPY --from=build /app/api .

USER app
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s \
  CMD wget -q --spider http://localhost:8080/health || exit 1

ENTRYPOINT ["dotnet", "WarehouseManagementService.Api.dll"]
