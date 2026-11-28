# Contexto de build: ./backend (precisa enxergar Shared.Communication)
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

COPY Shared.Communication Shared.Communication
COPY PathFinderService/PathFinderService.Grpc/*.csproj PathFinderService/PathFinderService.Grpc/
COPY PathFinderService/PathFinderService.Domain/*.csproj PathFinderService/PathFinderService.Domain/
COPY PathFinderService/PathFinderService.Communication/*.csproj PathFinderService/PathFinderService.Communication/
COPY PathFinderService/PathFinderService.Domain.Tests/*.csproj PathFinderService/PathFinderService.Domain.Tests/
RUN dotnet restore PathFinderService/PathFinderService.Grpc \
 && dotnet restore PathFinderService/PathFinderService.Domain.Tests

COPY PathFinderService PathFinderService

FROM build AS test
RUN dotnet test PathFinderService/PathFinderService.Domain.Tests --no-restore

FROM build AS publish
RUN dotnet publish PathFinderService/PathFinderService.Grpc -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:9.0-alpine
WORKDIR /app
ENV DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1
COPY --from=publish /app .

USER app
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s \
  CMD nc -z localhost 8080 || exit 1

ENTRYPOINT ["dotnet", "PathFinderService.Grpc.dll"]
