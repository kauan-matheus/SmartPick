using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using WarehouseManagementService.Communication.Dto.Responses;
using WarehouseManagementService.Domain.Entities;
using WarehouseManagementService.Domain.Interfaces;

namespace WarehouseManagementService.Application.Services.User
{
    public class UserService : IUserService
    {
        private readonly IUserRepository _repository;

        public UserService(IUserRepository repository)
        {
            _repository = repository;
        }
        public async Task<ServiceResponse<List<ResponseUserDto>>> Consultar()
        {
            try
            {
                var query = _repository.Consultar<UserModel>();

                var users = await query.ToListAsync();

                return ServiceResponse<List<ResponseUserDto>>.Ok([.. users.Select(p => p.ToDto())]);
            }
            catch (Exception ex)
            {
                return ServiceResponse<List<ResponseUserDto>>.Error(ex.Message);
            }
        }

        public async Task<ServiceResponse<ResponseUserDto>> ConsultarPorId(Guid id)
        {
            try
            {
                var result =  await _repository.ConsultarPorId<UserModel>(id);

                if (result == null)
                {
                    return ServiceResponse<ResponseUserDto>.BadRequest("Produto nao existe");
                }

                return ServiceResponse<ResponseUserDto>.Ok(result.ToDto());
            }
            catch (Exception ex)
            {
                return ServiceResponse<ResponseUserDto>.Error(ex.Message);
            }
        }
    }
}