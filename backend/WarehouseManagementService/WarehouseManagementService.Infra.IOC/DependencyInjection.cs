using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using WarehouseManagementService.Application.Services;
using WarehouseManagementService.Application.Services.Auth;
using WarehouseManagementService.Application.Services.Grpc;
using WarehouseManagementService.Application.Services.Historic;
using WarehouseManagementService.Application.Services.Order;
using WarehouseManagementService.Application.Services.Path;
using WarehouseManagementService.Application.Services.Product;
using WarehouseManagementService.Application.Services.Request;
using WarehouseManagementService.Application.Services.TaskHandle;
using WarehouseManagementService.Application.Services.User;
using WarehouseManagementService.Domain.Interfaces;
using WarehouseManagementService.Domain.Validators;
using WarehouseManagementService.Infra.Data.Data;
using WarehouseManagementService.Infra.Data.Repository;
using WarehouseManagementService.Infra.Data.UnitOfWork;

namespace WarehouseManagementService.Infra.IOC.DependencyInjection
{
    public static class DependencyInjection
    {
        public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
        {
            var connectionString = configuration.GetConnectionString("Default");
            services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connectionString, v => v.MigrationsAssembly(typeof(AppDbContext).Assembly.FullName)));

            services.AddScoped<AppDbSeeder>();

            services.AddScoped<IRepository, Repository>();
            services.AddScoped<IUserRepository, UserRepository>();
            services.AddScoped<IOrderRepository, OrderRepository>();
            services.AddScoped<IProductRepository, ProductRepository>();
            services.AddScoped<IHistoricRepository, HistoricRepository>();
            services.AddScoped<IRequestRepository, RequestRepository>();

            services.AddScoped<IProductService, ProductService>();
            services.AddScoped<IOrderService, OrderService>();
            services.AddScoped<IAuthService, AuthService>();
            services.AddScoped<IHistoricService, HistoricService>();
            services.AddScoped<IPathService, PathService>();
            services.AddScoped<IRequestService, RequestService>();
            services.AddScoped<ITaskService, TaskService>();
            services.AddScoped<IUserService, UserService>();

            services.AddScoped<TokenService>();

            services.AddScoped<IGrpcService, GrpcService>();

            services.AddScoped<IUnitOfWork, UnitOfWork>();

            services.AddValidatorsFromAssembly(typeof(AuthLoginValidator).Assembly);
            
            return services;
        }
    }
}