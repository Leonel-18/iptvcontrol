import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { CuentasService } from './cuentas.service';
import { ListarCuentasQueryDto } from './dto/listar-cuentas.query';
import { ResumenServiciosQueryDto } from './dto/resumen-servicios.query';
import { ActualizarCuentaDto } from './dto/actualizar-cuenta.dto';
import { AjustarSlotVentaDto } from './dto/ajustar-slot.dto';
import { CambiarPasswordCuentaDto } from './dto/cambiar-password-cuenta.dto';
import { CambiarPinCuentaDto } from './dto/cambiar-pin-cuenta.dto';
import { AbrirVentanaCuriosidadDto } from './dto/abrir-ventana.dto';
import { AislarCuentaDto } from './dto/aislar-cuenta.dto';
import { ConvertirPruebaAPermanenteDto } from './dto/convertir-prueba.dto';
import { generarCsv, responderCsv } from '../../common/csv/csv.util';
import { SoloRevendedor } from '../../common/auth/decorators';
import { InventarioProveedorService } from './inventario-proveedor.service';
import { VentanasCuriosidadService } from './ventanas-curiosidad.service';

/**
 * Cuentas — `/accounts` en el frontend.
 *
 * Una sola ruta sirve a los dos paneles: el scope de datos lo define el token y
 * los campos visibles el rol (multi-tenancy invisible en la URL).
 */
@ApiTags('accounts')
@Controller('accounts')
export class CuentasController {
  constructor(
    private readonly cuentas: CuentasService,
    private readonly inventario: InventarioProveedorService,
    private readonly ventanasCuriosidad: VentanasCuriosidadService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Lista Cuentas.',
    description:
      'El Operador Principal ve todas las de sus Empresas Revendedoras (sin usuario/contraseña/PIN); ' +
      'una Empresa Revendedora ve sólo las propias. Con `format=csv` se descarga el listado.',
  })
  async listar(@Query() query: ListarCuentasQueryDto, @Res({ passthrough: true }) res: Response) {
    const resultado = await this.cuentas.listar(query);

    if (query.esCsv) {
      const csv = generarCsv(resultado.data, [
        { encabezado: 'ID Cuenta', valor: (fila) => fila.id },
        { encabezado: 'ID en proveedor', valor: (fila) => fila.proveedor_cuenta_id },
        { encabezado: 'Estado', valor: (fila) => fila.estado },
        { encabezado: 'Exclusiva', valor: (fila) => (fila.es_exclusiva ? 'Sí' : 'No') },
        { encabezado: 'Contenido', valor: (fila) => fila.servicios_nombres.join(' | ') },
        { encabezado: 'Dispositivos fijos', valor: (fila) => fila.fijos.resumen },
        { encabezado: 'Dispositivos móviles', valor: (fila) => fila.moviles.resumen },
        {
          encabezado: 'Alta',
          valor: (fila) => new Date(fila.creado_en).toLocaleDateString('es-AR'),
        },
      ]);
      responderCsv(res, 'cuentas', csv);
      return undefined;
    }

    return resultado;
  }

  @Get('capacity-alerts')
  @ApiOperation({
    summary: 'Cuentas cerca del tope de capacidad.',
    description:
      'Aviso visual del panel (regla de negocio 12): anticipa que el próximo alta va a ' +
      'requerir buscar otra Cuenta con lugar o crear una nueva.',
  })
  async alertas(@Query('reseller_id') resellerId?: string) {
    return this.cuentas.alertasCapacidad(resellerId);
  }

  @Get('service-summary')
  @ApiOperation({
    summary: 'Cantidad de Cuentas por pack de contenido.',
    description:
      'Devuelve cuántas Cuentas tienen habilitado cada pack. Los contadores no son ' +
      'excluyentes: una Cuenta puede sumar en varios packs. Respeta los mismos filtros ' +
      'de empresa y estado que el listado.',
  })
  async resumenServicios(@Query() query: ResumenServiciosQueryDto) {
    return this.cuentas.resumenServicios(query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Vista por Cuenta.',
    description:
      'Incluye parametrización de contenido y los Clientes Finales y Dispositivos relacionados. ' +
      'Las credenciales se piden aparte, en `/accounts/:id/credentials`.',
  })
  async obtener(@Param('id', ParseUUIDPipe) id: string) {
    return this.cuentas.obtener(id);
  }

  @Patch(':id')
  @SoloRevendedor()
  @ApiOperation({
    summary: 'Edita el tipo de Cuenta y/o sus servicios.',
    description:
      'El tipo de Cuenta se fija al crearla: una exclusiva no puede pasar a compartida; una ' +
      'compartida puede pasar a exclusiva sólo con a lo sumo un Cliente Final activo. Los ' +
      'servicios se validan siempre contra lo contratado.',
  })
  async actualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ActualizarCuentaDto) {
    return this.cuentas.actualizarPropiedades(id, dto);
  }

  @Patch(':id/sales/:customerId/slots')
  @SoloRevendedor()
  @ApiOperation({
    summary: 'Ajusta la reserva (1+1/2+2) de una venta compartida.',
    description:
      'Sube o baja los cupos por categoría de la venta de un Cliente Final en la Cuenta y ' +
      'sincroniza los contadores del proveedor. Bajar se rechaza si el cliente ya cargó más de un ' +
      'Dispositivo de alguna categoría.',
  })
  async ajustarSlot(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Body() dto: AjustarSlotVentaDto,
  ) {
    return this.cuentas.ajustarSlotVentaCompartida(id, customerId, dto);
  }

  @Get(':id/credentials')
  @SoloRevendedor()
  @ApiOperation({
    summary: 'Usuario, contraseña y PIN de la Cuenta.',
    description:
      'Exclusivo del panel de la Empresa Revendedora dueña. El Operador Principal no accede a ' +
      'estos campos (regla de negocio 4.2).',
  })
  async credenciales(@Param('id', ParseUUIDPipe) id: string) {
    return this.cuentas.obtenerCredenciales(id);
  }

  @Patch(':id/password')
  @SoloRevendedor()
  @ApiOperation({
    summary: 'Cambia manualmente la contraseña de la Cuenta.',
    description:
      'La contraseña de una Cuenta nueva se genera automáticamente al darla de alta; este ' +
      'endpoint permite reemplazarla a mano (numérica, 8 a 20 dígitos) cuando la Empresa ' +
      'Revendedora lo necesite. Exclusivo del panel de la Empresa Revendedora dueña.',
  })
  async cambiarPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CambiarPasswordCuentaDto,
  ) {
    return this.cuentas.cambiarPassword(id, dto.password);
  }

  @Patch(':id/pin')
  @SoloRevendedor()
  @ApiOperation({
    summary: 'Cambia manualmente el PIN de control parental de la Cuenta.',
    description:
      'El PIN se genera automáticamente al crear la Cuenta; este endpoint permite reemplazarlo ' +
      'a mano (numérico, 6 dígitos). Exclusivo del panel de la Empresa Revendedora dueña.',
  })
  async cambiarPin(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CambiarPinCuentaDto) {
    return this.cuentas.cambiarPin(id, dto.pin);
  }

  @Post(':id/isolation')
  @SoloRevendedor()
  @ApiOperation({
    summary: 'Aísla una Cuenta compartida existente.',
    description:
      'Requiere exactamente un Cliente Final activo. Revoca la Ventana de Alta vigente (si la ' +
      'hay) y bloquea el ingreso de Clientes Finales nuevos durante los días indicados.',
  })
  async aislarCuenta(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AislarCuentaDto) {
    return this.cuentas.aislarCuenta(id, dto.dias);
  }

  @Post(':id/test-to-permanent')
  @SoloRevendedor()
  @ApiOperation({
    summary: 'Convierte una cuenta de prueba en permanente.',
    description:
      'Conserva la misma Cuenta, Cliente Final, credenciales y Dispositivos; quita la condición ' +
      'de prueba y su vencimiento (deja de cerrarse sola). En una Cuenta compartida se puede ' +
      'pedir opcionalmente una Ventana de Alta; en una exclusiva no aplica.',
  })
  convertirPrueba(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertirPruebaAPermanenteDto,
  ) {
    return this.cuentas.convertirPruebaAPermanente(id, dto);
  }

  @Post(':id/isolation/revoke')
  @SoloRevendedor()
  @ApiOperation({
    summary: 'Quita manualmente el aislamiento de una Cuenta compartida.',
    description:
      'Devuelve la Cuenta a la operatoria compartida normal de inmediato, sin crear ni ' +
      'restaurar una Ventana de Alta. Queda registrado en auditoría como acción del usuario.',
  })
  async revocarAislamiento(@Param('id', ParseUUIDPipe) id: string) {
    return this.cuentas.revocarAislamiento(id);
  }

  @Post(':id/curiosity-window')
  @SoloRevendedor()
  @ApiOperation({
    summary: 'Abre manualmente una Ventana de Alta en una Cuenta compartida.',
    description:
      'Para volver a proteger una Cuenta que quedó sin ventana vigente. Requiere que la Cuenta ' +
      'tenga al menos un Cliente Final. La duración debe ser mayor a 0; si no se envía, se usa la ' +
      'predeterminada de la Empresa Revendedora.',
  })
  abrirVentanaCuriosidad(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AbrirVentanaCuriosidadDto,
  ) {
    return this.ventanasCuriosidad.abrirManualmente(id, dto.duracion_minutos);
  }

  @Post(':id/curiosity-window/release')
  @SoloRevendedor()
  @ApiOperation({
    summary: 'Levanta manualmente la Ventana de Alta activa de una Cuenta compartida.',
  })
  levantarVentanaCuriosidad(@Param('id', ParseUUIDPipe) id: string) {
    return this.ventanasCuriosidad.levantarManualmente(id);
  }

  @Post(':id/sync-services')
  @ApiOperation({
    summary: 'Sincroniza la parametrización de contenido con el proveedor.',
    description: 'La API del proveedor no tiene webhooks: la actualización es por consulta activa.',
  })
  async sincronizar(@Param('id', ParseUUIDPipe) id: string) {
    return this.cuentas.sincronizarServicios(id);
  }

  @Post(':id/sync-devices')
  @ApiOperation({
    summary: 'Consulta el inventario real de Dispositivos de la Cuenta en el proveedor.',
    description:
      'SENSA no tiene webhooks: es la única forma de ver qué equipo se auto-provisionó al ' +
      'iniciar sesión por el reproductor web. Los Dispositivos que no son ni una venta ni una ' +
      'reserva técnica quedan registrados como incidencia pendiente de revisión manual; nunca ' +
      'se eliminan automáticamente desde acá.',
  })
  async sincronizarDispositivos(@Param('id', ParseUUIDPipe) id: string) {
    return this.inventario.sincronizar(id);
  }

  @Post(':id/close')
  @SoloRevendedor()
  @ApiOperation({
    summary: 'Cierra una Cuenta sin uso (creada por error o abandonada).',
    description:
      'No se puede cerrar una Cuenta con Dispositivos activos o bloqueados por suspensión: ' +
      'primero hay que dar de baja a esos Clientes Finales.',
  })
  async cerrar(@Param('id', ParseUUIDPipe) id: string) {
    return this.cuentas.cerrar(id);
  }
}
