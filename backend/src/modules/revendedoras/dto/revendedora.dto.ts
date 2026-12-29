import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoEmpresaRevendedora } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

/** Nivel de agrupación temporal de la serie de métricas de una empresa. */
export enum AgrupacionMetricas {
  dia = 'dia',
  semana = 'semana',
  mes = 'mes',
}

/**
 * Alta de Empresa Revendedora (docs/03_Reglas_de_Negocio.md, sección 14).
 *
 * Todos estos datos son de uso administrativo/legal y NO se envían al Proveedor.
 * El email de contacto además es la base para generar los correos de contacto de
 * cada Cuenta (regla 2.3) y el login del `reseller_admin` que se invita.
 */
export class CrearRevendedoraDto {
  @ApiProperty({ description: 'Razón social de la Empresa Revendedora.' })
  @IsString()
  @Length(2, 160)
  razon_social!: string;

  @ApiProperty({
    description:
      'CUIT de 11 dígitos, sin guiones ni espacios (mismo formato que usa el proveedor).',
    example: '30716009226',
  })
  @IsNumberString({ no_symbols: true }, { message: 'El CUIT debe contener sólo dígitos.' })
  @Length(11, 11, { message: 'El CUIT debe tener 11 dígitos, sin guiones ni espacios.' })
  cuit!: string;

  @ApiProperty()
  @IsString()
  @Length(3, 200)
  direccion!: string;

  @ApiProperty({ description: 'Nombre del contacto principal.' })
  @IsString()
  @Length(2, 80)
  nombre_contacto!: string;

  @ApiProperty({ description: 'Apellido del contacto principal.' })
  @IsString()
  @Length(2, 80)
  apellido_contacto!: string;

  @ApiProperty()
  @IsString()
  @Length(6, 30)
  telefono_contacto!: string;

  @ApiProperty({
    description:
      'Correo de contacto. Es el login del reseller_admin y la base de los correos de cada Cuenta.',
  })
  @IsEmail({}, { message: 'El correo de contacto no es válido.' })
  @MaxLength(160)
  email_contacto!: string;

  @ApiPropertyOptional({ description: 'Sitio web (opcional).' })
  @IsOptional()
  @IsUrl({ require_protocol: false }, { message: 'El sitio web no es una URL válida.' })
  @MaxLength(200)
  sitio_web?: string;

  @ApiPropertyOptional({
    description:
      'Modalidad comercial asignada. La define el Operador Principal; la Empresa Revendedora no ' +
      'puede autogestionarla. Omitir o `null` = sin modalidad (sin cobro).',
    nullable: true,
  })
  @IsOptional()
  @IsUUID()
  modalidad_comercial_id?: string | null;

  @ApiPropertyOptional({
    description:
      'Cuentas máximas a crear por mes. `null` = sin límite; omitir usa el default (10).',
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  cuentas_max_crear_mensual?: number | null;
}

export class ActualizarRevendedoraDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 160) razon_social?: string;
  @ApiPropertyOptional({
    description: 'CUIT de 11 dígitos, sin guiones ni espacios. Debe ser único.',
  })
  @IsOptional()
  @IsNumberString({ no_symbols: true }, { message: 'El CUIT debe contener sólo dígitos.' })
  @Length(11, 11, { message: 'El CUIT debe tener 11 dígitos, sin guiones ni espacios.' })
  cuit?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(3, 200) direccion?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 80) nombre_contacto?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 80) apellido_contacto?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(6, 30) telefono_contacto?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() @MaxLength(160) email_contacto?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ require_protocol: false }) sitio_web?: string;
  @ApiPropertyOptional({
    description: 'Cuentas máximas a crear mensualmente (default 10). `null` = sin límite.',
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  cuentas_max_crear_mensual?: number | null;

  @ApiPropertyOptional({
    description:
      'Control interno: antes de crear una Cuenta exige que el servicio básico del Proveedor ' +
      'tenga licencias disponibles. Sólo lo administra el Operador Principal (default false).',
  })
  @IsOptional()
  @IsBoolean()
  validar_licencias_disponibles?: boolean;

  @ApiPropertyOptional({ enum: EstadoEmpresaRevendedora })
  @IsOptional()
  @IsEnum(EstadoEmpresaRevendedora)
  estado?: EstadoEmpresaRevendedora;

  // --- Cuentas de prueba (HU-P01) — sólo Operador Principal ---
  @ApiPropertyOptional({ description: 'Habilita el módulo de cuentas de prueba para la empresa.' })
  @IsOptional()
  @IsBoolean()
  pruebas_habilitadas?: boolean;

  @ApiPropertyOptional({ description: 'Cupo mensual de cuentas de prueba.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  pruebas_cupo_mensual?: number;

  @ApiPropertyOptional({ description: 'Duración de las pruebas nuevas, en días.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  pruebas_duracion_dias?: number;

  @ApiPropertyOptional({ description: 'Cuentas de prueba extra del período actual.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  pruebas_extras_periodo?: number;

  @ApiPropertyOptional({
    type: [Number],
    description: 'Días de aviso previos al vencimiento (múltiples, ej. [7, 3, 1]).',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(3650, { each: true })
  pruebas_avisos_dias?: number[];
}

/**
 * Cambio de modalidad comercial o escala.
 *
 * Potestad exclusiva del Operador Principal, tanto para downgrade como para
 * upgrade (regla 1 y flujo 4.5). Depende del trato comercial pactado, no es una
 * elección libre de la Empresa Revendedora.
 */
export class CambiarModalidadDto {
  @ApiProperty({
    description: 'Modalidad comercial a aplicar. `null` = sin modalidad (sin cobro).',
    nullable: true,
  })
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  modalidad_comercial_id!: string | null;

  @ApiPropertyOptional({ description: 'Motivo del cambio, para el registro de auditoría.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  motivo?: string;
}

export class ListarRevendedorasQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: EstadoEmpresaRevendedora })
  @IsOptional()
  @IsEnum(EstadoEmpresaRevendedora)
  status?: EstadoEmpresaRevendedora;
}

/**
 * Parámetros de la serie histórica de Cuentas de una Empresa Revendedora.
 *
 * La ventana es opcional: si no se informa `desde`, la serie arranca en el alta
 * de la empresa (histórico). La agrupación por defecto se deduce del rango en el
 * servicio (día/semana/mes).
 */
export class MetricasRevendedoraQueryDto {
  @ApiPropertyOptional({
    description:
      'Inicio de la ventana en formato ISO (YYYY-MM-DD). Por defecto, alta de la empresa.',
  })
  @IsOptional()
  @IsDateString()
  desde?: string;

  @ApiPropertyOptional({
    description: 'Fin de la ventana en formato ISO (YYYY-MM-DD). Por defecto, hoy.',
  })
  @IsOptional()
  @IsDateString()
  hasta?: string;

  @ApiPropertyOptional({
    enum: AgrupacionMetricas,
    description: 'Agrupación temporal de la serie.',
  })
  @IsOptional()
  @IsEnum(AgrupacionMetricas)
  agrupacion?: AgrupacionMetricas;
}
