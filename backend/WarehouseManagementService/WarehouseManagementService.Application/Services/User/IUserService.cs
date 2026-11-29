using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using WarehouseManagementService.Communication.Dto.Responses;

namespace WarehouseManagementService.Application.Services.User
{
    public interface IUserService
    {
        Task<ServiceResponse<List<ResponseUserDto>>> Consultar();
        Task<ServiceResponse<ResponseUserDto>> ConsultarPorId(Guid id);
    }
}