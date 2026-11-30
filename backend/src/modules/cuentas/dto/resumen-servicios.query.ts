import { ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoCuenta } from '@prisma/client';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';

/**
 * Filtros del resumen de Cuentas por pack.
 *
 * Son los mismos que acompañan a la tabla de Cuentas (empresa y estado) para que
 * los contadores de arriba siempre coincidan con lo que se ve abajo.
 */
export class ResumenServiciosQueryDto {
  @ApiPropertyOptional({
    description:
      'Empresa Revendedora. Sólo lo usa el Operador Principal; ' +
      'para una Empresa Revendedora el scope ya lo impone su token.',
  })
  @IsOptional()
  @IsUUID()
  reseller_id?: string;

  @ApiPropertyOptional({ enum: EstadoCuenta })
  @IsOptional()
  @IsEnum(EstadoCuenta)
  status?: EstadoCuenta;
}
