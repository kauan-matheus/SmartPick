using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace WarehouseManagementService.Domain.Services
{
    public static class DistanceToTime
    {
        // Constante que representa o tempo de um humano andando 1 metro carregando uma paleteira
        public const double variant = 0.07;
        
        public static string ConvertDistanceInTime(int distance)
        {
            var distanceInTime = distance * variant;

            TimeSpan time = TimeSpan.FromMinutes(distanceInTime);

            return $"{(int)time.TotalMinutes}:{time.Seconds}";
        }
    }
}
