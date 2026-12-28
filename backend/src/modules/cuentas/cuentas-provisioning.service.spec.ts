import { EstadoCuenta } from '@prisma/client';
import {
  CuentasProvisioningService,
  SincronizacionContadoresPendienteError,
} from './cuentas-provisioning.service';
import { DniRepetidoError } from '../../common/errors/proveedor.errors';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CryptoService } from '../../common/crypto/crypto.service';
import { AuditService } from '../../common/audit/audit.service';
import { ProveedorService } from '../../proveedor/proveedor.service';
import { ConfiguracionProveedorService } from '../../proveedor/configuracion-proveedor.service';
import { IdentificadoresService } from './identificadores.service';
import { IdentidadCuentasService } from './identidad-cuentas.service';
import { VentanasCuriosidadService } from './ventanas-curiosidad.service';
import { PruebasService } from '../pruebas/pruebas.service';

/**
 * =============================================================================
 * Regresión: `external_customer_id` debe coincidir con el DNI generado
 * =============================================================================
 * Confirmado con la respuesta real de SENSA: el DNI que IPTVControl genera
 * (ej. "30000026") tiene que viajar también como `external_customer_id`, no un
 * identificador propio (como el UUID interno de la Cuenta, que fue el bug
 * detectado). Es el valor que Bruno usa para cruzar la Cuenta de SENSA con
 * IPTVControl a simple vista.
 * =============================================================================
 */
describe('CuentasProvisioningService — crearCuenta', () => {
  const empresaRevendedora = {
    id: 'empresa-1',
    razonSocial: 'ISP de prueba',
    nombreContacto: 'Bruno',
    apellidoContacto: 'Contacto',
    cuentasMaxCrearMensual: 10,
    validarLicenciasDisponibles: false,
    direccion: 'Echeverría 1776',
    telefonoContacto: '2615550000',
  } as any;

  const cuentaReservada = {
    id: 'cuenta-1',
    empresaRevendedoraId: empresaRevendedora.id,
    dniAltaSensa: '30000026',
    usuario: '30000026',
    emailContacto: 'contacto1@isp.com',
    esExclusiva: false,
    servicios: '1',
    limiteDispositivos: 3,
    dispositivosFijosHabilitados: 3,
    dispositivosMovilesHabilitados: 3,
    estado: EstadoCuenta.activa,
  };

  const crearServicio = () => {
    const crearCuentaProveedor = jest.fn().mockResolvedValue({
      proveedorCuentaId: '30000026',
      dni: '30000026',
      email: 'contacto1@isp.com',
      servicios: '1',
      dispositivosFijos: 3,
      dispositivosMoviles: 3,
      activa: true,
    });
    const consultarLicencias = jest.fn().mockResolvedValue({
      compradas: { '1': 210 },
      usadas: { '1': 209 },
    });

    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      cuenta: {
        create: jest.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => ({
          ...cuentaReservada,
          ...data,
          id: cuentaReservada.id,
        })),
        update: jest.fn().mockResolvedValue(cuentaReservada),
        count: jest.fn().mockResolvedValue(0),
      },
    };

    const prisma = {
      transaction: jest.fn().mockImplementation((fn: (tx: unknown) => unknown) => fn(tx)),
      operadorPrincipal: {
        findUnique: jest.fn().mockResolvedValue({ maxReintentosDni: 25 }),
      },
    } as unknown as PrismaService;

    const crypto = {
      generarPasswordNumerica: jest.fn().mockReturnValue('12345678'),
      generarPinNumerico: jest.fn().mockReturnValue('123456'),
      encrypt: jest.fn().mockReturnValue('v1:cifrado'),
    } as unknown as CryptoService;

    const proveedor = {
      crearCuenta: crearCuentaProveedor,
      consultarLicencias,
    } as unknown as ProveedorService;

    const configuracion = {
      obtener: jest.fn().mockResolvedValue({
        proveedorId: 'proveedor-1',
        ciudadPorDefecto: 'Mendoza',
        serviciosPorDefecto: '1',
      }),
    } as unknown as ConfiguracionProveedorService;

    const identificadores = {
      siguienteDni: jest.fn().mockResolvedValue('30000026'),
      siguienteEmailCuenta: jest.fn().mockResolvedValue({ email: 'contacto1@isp.com' }),
    } as unknown as IdentificadoresService;

    const identidad = {
      elegirIdentidad: jest.fn().mockResolvedValue({ nombre: 'Agustín', apellido: 'Acosta' }),
      dniAleatorio: jest.fn().mockReturnValue('30000026'),
    } as unknown as IdentidadCuentasService;

    const audit = { registrarEnTx: jest.fn() } as unknown as AuditService;

    const pruebas = {
      consumirCupoDelPeriodo: jest.fn().mockResolvedValue(undefined),
    } as unknown as PruebasService;

    const servicio = new CuentasProvisioningService(
      prisma,
      crypto,
      proveedor,
      configuracion,
      identificadores,
      identidad,
      audit,
      {} as VentanasCuriosidadService,
      pruebas,
    );

    return {
      servicio,
      crearCuentaProveedor,
      consultarLicencias,
      identidad,
      pruebas,
      audit,
      cuentaCreate: tx.cuenta.create,
      cuentaCount: tx.cuenta.count,
      executeRaw: tx.$executeRaw,
    };
  };

  it('marca la Cuenta como prueba, congela el vencimiento y consume un cupo (HU-P03)', async () => {
    const { servicio, pruebas, cuentaCreate } = crearServicio();
    const vence = new Date('2026-10-29T12:00:00Z');

    await servicio.crearCuenta({
      empresaRevendedora,
      operadorPrincipalId: 'operador-1',
      esExclusiva: false,
      esPrueba: true,
      pruebaVenceEn: vence,
    });

    expect(cuentaCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          esPrueba: true,
          pruebaVenceEn: vence,
          pruebaCreadaEn: expect.any(Date),
        }),
      }),
    );
    expect(pruebas.consumirCupoDelPeriodo).toHaveBeenCalledWith(
      { empresaRevendedoraId: empresaRevendedora.id, cuentaId: 'cuenta-1' },
      expect.anything(),
    );
  });

  it('una Cuenta normal no consume cupo de prueba (HU-P03)', async () => {
    const { servicio, pruebas } = crearServicio();

    await servicio.crearCuenta({
      empresaRevendedora,
      operadorPrincipalId: 'operador-1',
      esExclusiva: false,
    });

    expect(pruebas.consumirCupoDelPeriodo).not.toHaveBeenCalled();
  });

  it('no consulta licencias si el control interno de la Empresa está desactivado', async () => {
    const { servicio, consultarLicencias } = crearServicio();

    await servicio.crearCuenta({
      empresaRevendedora,
      operadorPrincipalId: 'operador-1',
      esExclusiva: false,
    });

    expect(consultarLicencias).not.toHaveBeenCalled();
  });

  it('permite crear si la Empresa controla licencias y el servicio básico tiene disponibilidad', async () => {
    const { servicio, consultarLicencias, crearCuentaProveedor } = crearServicio();

    await servicio.crearCuenta({
      empresaRevendedora: { ...empresaRevendedora, validarLicenciasDisponibles: true },
      operadorPrincipalId: 'operador-1',
      esExclusiva: false,
    });

    expect(consultarLicencias).toHaveBeenCalledWith('operador-1');
    expect(crearCuentaProveedor).toHaveBeenCalledTimes(1);
  });

  it('bloquea antes de reservar datos si el servicio básico no tiene licencias disponibles', async () => {
    const { servicio, consultarLicencias, crearCuentaProveedor, cuentaCreate } = crearServicio();
    consultarLicencias.mockResolvedValue({
      compradas: { '1': 210 },
      usadas: { '1': 211 },
    });

    await expect(
      servicio.crearCuenta({
        empresaRevendedora: { ...empresaRevendedora, validarLicenciasDisponibles: true },
        operadorPrincipalId: 'operador-1',
        esExclusiva: false,
      }),
    ).rejects.toThrow(
      'No hay licencias/cuentas disponibles para crear. Consulte con el proveedor.',
    );
    expect(cuentaCreate).not.toHaveBeenCalled();
    expect(crearCuentaProveedor).not.toHaveBeenCalled();
  });

  it('permite crear sin límite mensual aunque haya Cuentas creadas de más en el mes', async () => {
    const { servicio, crearCuentaProveedor, cuentaCount, executeRaw } = crearServicio();
    cuentaCount.mockResolvedValue(999);

    await servicio.crearCuenta({
      empresaRevendedora: { ...empresaRevendedora, cuentasMaxCrearMensual: null },
      operadorPrincipalId: 'operador-1',
      esExclusiva: false,
    });

    expect(crearCuentaProveedor).toHaveBeenCalledTimes(1);
    expect(cuentaCount).not.toHaveBeenCalled();
    expect(executeRaw).not.toHaveBeenCalled();
  });

  it('bloquea la creación al alcanzar el máximo mensual cuando la Empresa sí tiene límite', async () => {
    const { servicio, crearCuentaProveedor, cuentaCount } = crearServicio();
    cuentaCount.mockResolvedValue(10);

    await expect(
      servicio.crearCuenta({
        empresaRevendedora: { ...empresaRevendedora, cuentasMaxCrearMensual: 10 },
        operadorPrincipalId: 'operador-1',
        esExclusiva: false,
      }),
    ).rejects.toThrow('alcanzó su máximo de 10');
    expect(crearCuentaProveedor).not.toHaveBeenCalled();
  });

  it('envía referenciaExterna igual al DNI generado, no al UUID de la Cuenta', async () => {
    const { servicio, crearCuentaProveedor } = crearServicio();

    await servicio.crearCuenta({
      empresaRevendedora,
      operadorPrincipalId: 'operador-1',
      esExclusiva: false,
    });

    expect(crearCuentaProveedor).toHaveBeenCalledTimes(1);
    const [, params] = crearCuentaProveedor.mock.calls[0];
    expect(params.referenciaExterna).toBe('30000026');
    expect(params.referenciaExterna).toBe(params.dni);
    // El UUID interno de la Cuenta nunca debe viajar como referencia externa.
    expect(params.referenciaExterna).not.toBe(cuentaReservada.id);
  });

  /**
   * =============================================================================
   * Regresión: los tres contadores de SENSA avanzan siempre en lockstep
   * =============================================================================
   * `auto_provision_count` (genérico, STB) no tiene uso de negocio propio, pero
   * si no viaja con el mismo valor que `auto_provision_count_mobile`/
   * `_stationary`, queda desincronizado apenas se crea o se suma una venta a
   * una Cuenta compartida. Los tres deben ser siempre el mismo número.
   * =============================================================================
   */
  it('una Cuenta compartida nueva arranca con los tres contadores en 1 (no en 3)', async () => {
    const { servicio, crearCuentaProveedor } = crearServicio();

    await servicio.crearCuenta({
      empresaRevendedora,
      operadorPrincipalId: 'operador-1',
      esExclusiva: false,
    });

    const [, params] = crearCuentaProveedor.mock.calls[0];
    expect(params.dispositivosFijos).toBe(1);
    expect(params.dispositivosMoviles).toBe(1);
    expect(params.limiteDispositivos).toBe(1);
  });

  it('una Cuenta exclusiva arranca con los tres contadores en 3', async () => {
    const { servicio, crearCuentaProveedor } = crearServicio();

    await servicio.crearCuenta({
      empresaRevendedora,
      operadorPrincipalId: 'operador-1',
      esExclusiva: true,
      // Exclusiva: la identidad sale del formulario del cliente (DNI + correo).
      clienteFinal: {
        id: 'cliente-1',
        nombre: 'Juan',
        apellido: 'Pérez',
        telefono: null,
        direccion: null,
        dni: '30000026',
        email: 'juan@correo.com',
      },
    });

    const [, params] = crearCuentaProveedor.mock.calls[0];
    expect(params.dispositivosFijos).toBe(3);
    expect(params.dispositivosMoviles).toBe(3);
    expect(params.limiteDispositivos).toBe(3);
  });

  it('una Cuenta compartida envía al Proveedor la identidad aleatoria del Excel y el DNI aleatorio', async () => {
    const { servicio, crearCuentaProveedor, identidad } = crearServicio();

    await servicio.crearCuenta({
      empresaRevendedora,
      operadorPrincipalId: 'operador-1',
      esExclusiva: false,
    });

    expect(identidad.elegirIdentidad).toHaveBeenCalled();
    const [, params] = crearCuentaProveedor.mock.calls[0];
    expect(params.nombre).toBe('Agustín');
    expect(params.apellido).toBe('Acosta');
    expect(params.dni).toBe('30000026');
  });

  it('una Cuenta exclusiva envía el DNI, el correo y el nombre del formulario del cliente', async () => {
    const { servicio, crearCuentaProveedor, identidad } = crearServicio();

    await servicio.crearCuenta({
      empresaRevendedora,
      operadorPrincipalId: 'operador-1',
      esExclusiva: true,
      clienteFinal: {
        id: 'cliente-1',
        nombre: 'Juan',
        apellido: 'Pérez',
        telefono: null,
        direccion: null,
        dni: '30111222',
        email: 'juan@correo.com',
      },
    });

    // Exclusiva no usa la identidad aleatoria.
    expect(identidad.elegirIdentidad).not.toHaveBeenCalled();
    const [, params] = crearCuentaProveedor.mock.calls[0];
    expect(params.dni).toBe('30111222');
    expect(params.email).toBe('juan@correo.com');
    expect(params.nombre).toBe('Juan');
    expect(params.apellido).toBe('Pérez');
  });

  it('una Cuenta exclusiva corta el alta si su DNI ya está registrado en el Proveedor', async () => {
    const { servicio, crearCuentaProveedor } = crearServicio();
    crearCuentaProveedor.mockRejectedValueOnce(new DniRepetidoError('30111222'));

    await expect(
      servicio.crearCuenta({
        empresaRevendedora,
        operadorPrincipalId: 'operador-1',
        esExclusiva: true,
        clienteFinal: {
          id: 'cliente-1',
          nombre: 'Juan',
          apellido: 'Pérez',
          telefono: null,
          direccion: null,
          dni: '30111222',
          email: 'juan@correo.com',
        },
      }),
    ).rejects.toThrow('ya está registrado en el proveedor');
    expect(crearCuentaProveedor).toHaveBeenCalledTimes(1);
  });

  it('una Cuenta exclusiva sin correo del cliente usa el correo autoincremental de la empresa', async () => {
    const { servicio, crearCuentaProveedor } = crearServicio();

    await servicio.crearCuenta({
      empresaRevendedora,
      operadorPrincipalId: 'operador-1',
      esExclusiva: true,
      clienteFinal: {
        id: 'cliente-1',
        nombre: 'Juan',
        apellido: 'Pérez',
        telefono: null,
        direccion: null,
        dni: '30111222',
        email: null,
      },
    });

    const [, params] = crearCuentaProveedor.mock.calls[0];
    expect(params.dni).toBe('30111222');
    // Mismo criterio que una Cuenta compartida: correo derivado de la empresa.
    expect(params.email).toBe('contacto1@isp.com');
  });
});

describe('CuentasProvisioningService — contadores de venta', () => {
  const cuentaCompartida = {
    id: 'cuenta-1',
    empresaRevendedoraId: 'empresa-1',
    proveedorCuentaId: '30000026',
    esExclusiva: false,
    dispositivosFijosHabilitados: 1,
    dispositivosMovilesHabilitados: 1,
  };

  const crearServicio = (
    ventasCompartidas: { clienteFinalId: string; cuposPorCategoria: number }[],
    overrides?: Partial<typeof cuentaCompartida>,
  ) => {
    const actualizarCapacidadDispositivos = jest.fn().mockResolvedValue(undefined);
    const proveedor = {
      actualizarCapacidadDispositivos,
    } as unknown as ProveedorService;

    const cuentaUpdate = jest.fn().mockResolvedValue(cuentaCompartida);
    const ventaDeleteMany = jest.fn().mockResolvedValue({ count: 1 });
    const cuenta = { ...cuentaCompartida, ...overrides, ventasCompartidas };
    const ventaCreate = jest.fn().mockImplementation(({ data }) => {
      cuenta.ventasCompartidas.push({
        clienteFinalId: data.clienteFinalId,
        cuposPorCategoria: data.cuposPorCategoria,
      });
      return { id: 'venta-nueva' };
    });
    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      cuenta: { findUniqueOrThrow: jest.fn().mockResolvedValue(cuenta) },
      ventaCompartida: { create: ventaCreate },
    };
    const operadorTx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      cuenta: {
        findUniqueOrThrow: jest.fn().mockResolvedValue(cuenta),
        update: cuentaUpdate,
      },
      dispositivo: { count: jest.fn().mockResolvedValue(0) },
      ventaCompartida: { deleteMany: ventaDeleteMany },
    };
    const prisma = {
      transaction: jest.fn().mockImplementation((fn: (client: unknown) => unknown) => fn(tx)),
      transactionComoOperador: jest
        .fn()
        .mockImplementation((_operador: string, fn: (client: unknown) => unknown) =>
          fn(operadorTx),
        ),
      db: {
        cuenta: {
          findUniqueOrThrow: jest.fn().mockResolvedValue(cuenta),
          update: cuentaUpdate,
        },
        ventaCompartida: { deleteMany: ventaDeleteMany },
      },
    } as unknown as PrismaService;

    const servicio = new CuentasProvisioningService(
      prisma,
      {} as CryptoService,
      proveedor,
      {} as ConfiguracionProveedorService,
      {} as IdentificadoresService,
      {} as IdentidadCuentasService,
      {} as AuditService,
      {
        abrirPorNuevaVentaEnTx: jest.fn().mockResolvedValue(undefined),
        cerrarPorCancelacionEnTx: jest.fn().mockResolvedValue(undefined),
      } as unknown as VentanasCuriosidadService,
      {} as PruebasService,
    );

    return {
      servicio,
      actualizarCapacidadDispositivos,
      cuentaUpdate,
      ventaCreate,
      ventaDeleteMany,
      operadorTx,
    };
  };

  it('reserva una venta 2+2 junto a una 1+1 y sube los tres contadores a 3', async () => {
    const { servicio, actualizarCapacidadDispositivos, ventaCreate } = crearServicio([
      { clienteFinalId: 'cliente-1', cuposPorCategoria: 1 },
    ]);

    await servicio.reservarCapacidadPorNuevaVenta({
      cuentaId: 'cuenta-1',
      clienteFinalId: 'cliente-2',
      empresaRevendedoraId: 'empresa-1',
      cuposPorCategoria: 2,
      operadorPrincipalId: 'operador-1',
      actualizarProveedor: true,
    });

    expect(ventaCreate).toHaveBeenCalledWith({
      data: {
        cuentaId: 'cuenta-1',
        clienteFinalId: 'cliente-2',
        empresaRevendedoraId: 'empresa-1',
        cuposPorCategoria: 2,
      },
    });

    expect(actualizarCapacidadDispositivos).toHaveBeenCalledWith('operador-1', {
      proveedorCuentaId: '30000026',
      limiteDispositivos: 3,
      dispositivosFijos: 3,
      dispositivosMoviles: 3,
    });
  });

  it('rechaza una venta 2+2 cuando sólo queda un cupo por categoría', async () => {
    const { servicio, actualizarCapacidadDispositivos, ventaCreate } = crearServicio([
      { clienteFinalId: 'cliente-1', cuposPorCategoria: 2 },
    ]);

    await expect(
      servicio.reservarCapacidadPorNuevaVenta({
        cuentaId: 'cuenta-1',
        clienteFinalId: 'cliente-2',
        empresaRevendedoraId: 'empresa-1',
        cuposPorCategoria: 2,
        operadorPrincipalId: 'operador-1',
        actualizarProveedor: true,
      }),
    ).rejects.toThrow('límite comercial');

    expect(ventaCreate).not.toHaveBeenCalled();
    expect(actualizarCapacidadDispositivos).not.toHaveBeenCalled();
  });

  it('no elimina una venta preexistente si SENSA falla al resincronizarla', async () => {
    const { servicio, actualizarCapacidadDispositivos, ventaDeleteMany } = crearServicio([
      { clienteFinalId: 'cliente-1', cuposPorCategoria: 1 },
    ]);
    actualizarCapacidadDispositivos.mockRejectedValueOnce(new Error('SENSA caído'));

    await expect(
      servicio.reservarCapacidadPorNuevaVenta({
        cuentaId: 'cuenta-1',
        clienteFinalId: 'cliente-1',
        empresaRevendedoraId: 'empresa-1',
        cuposPorCategoria: 1,
        operadorPrincipalId: 'operador-1',
        actualizarProveedor: true,
      }),
    ).rejects.toThrow('SENSA caído');

    expect(ventaDeleteMany).not.toHaveBeenCalled();
  });

  it('señala un reintento durable si SENSA confirmó pero falla la proyección local', async () => {
    const { servicio, operadorTx, ventaDeleteMany } = crearServicio([]);
    operadorTx.cuenta.update.mockRejectedValueOnce(new Error('PostgreSQL no disponible'));

    const operacion = servicio.reservarCapacidadPorNuevaVenta({
      cuentaId: 'cuenta-1',
      clienteFinalId: 'cliente-1',
      empresaRevendedoraId: 'empresa-1',
      cuposPorCategoria: 1,
      operadorPrincipalId: 'operador-1',
      actualizarProveedor: true,
    });

    await expect(operacion).rejects.toMatchObject({
      constructor: SincronizacionContadoresPendienteError,
      cuentaId: 'cuenta-1',
      ventaCreada: true,
    });
    expect(ventaDeleteMany).not.toHaveBeenCalled();
  });

  it('no compensa la reserva si otra operación ya creó un Dispositivo para esa venta', async () => {
    const { servicio, operadorTx, ventaDeleteMany, actualizarCapacidadDispositivos } =
      crearServicio([{ clienteFinalId: 'cliente-1', cuposPorCategoria: 1 }]);
    operadorTx.dispositivo.count.mockResolvedValueOnce(1);

    const eliminada = await servicio.liberarCapacidadDeVenta('cuenta-1', 'cliente-1', 'operador-1');

    expect(eliminada).toBe(false);
    expect(ventaDeleteMany).not.toHaveBeenCalled();
    expect(actualizarCapacidadDispositivos).not.toHaveBeenCalled();
  });

  it('al quedarse sin ventas activas, resincroniza los tres contadores hacia abajo (mínimo 1)', async () => {
    // Antes tenía 2 ventas (contadores en 2); la última se dio de baja.
    const { servicio, actualizarCapacidadDispositivos } = crearServicio([], {
      dispositivosFijosHabilitados: 2,
      dispositivosMovilesHabilitados: 2,
    });

    await servicio.sincronizarContadoresVenta('cuenta-1', 'operador-1');

    expect(actualizarCapacidadDispositivos).toHaveBeenCalledWith('operador-1', {
      proveedorCuentaId: '30000026',
      limiteDispositivos: 1,
      dispositivosFijos: 1,
      dispositivosMoviles: 1,
    });
  });

  it('una Cuenta exclusiva nunca toca los contadores de SENSA por ventas', async () => {
    const { servicio, actualizarCapacidadDispositivos } = crearServicio([], {
      esExclusiva: true,
    });

    await servicio.reservarCapacidadPorNuevaVenta({
      cuentaId: 'cuenta-1',
      clienteFinalId: 'cliente-1',
      empresaRevendedoraId: 'empresa-1',
      cuposPorCategoria: 1,
      operadorPrincipalId: 'operador-1',
      actualizarProveedor: true,
    });
    await servicio.sincronizarContadoresVenta('cuenta-1', 'operador-1');

    expect(actualizarCapacidadDispositivos).not.toHaveBeenCalled();
  });
});

describe('CuentasProvisioningService — búsqueda por cupos', () => {
  const crearServicio = () => {
    const prisma = {
      db: {
        cuenta: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'cuenta-con-un-cupo',
              esExclusiva: false,
              dispositivos: [],
              ventasCompartidas: [{ cuposPorCategoria: 2 }],
            },
          ]),
        },
      },
    } as unknown as PrismaService;
    return new CuentasProvisioningService(
      prisma,
      {} as CryptoService,
      {} as ProveedorService,
      {} as ConfiguracionProveedorService,
      {} as IdentificadoresService,
      {} as IdentidadCuentasService,
      {} as AuditService,
      {} as VentanasCuriosidadService,
      {} as PruebasService,
    );
  };

  it('acepta una venta 1+1 cuando queda un cupo por categoría', async () => {
    await expect(crearServicio().buscarCuentaConLugar('empresa-1', 2, [], '1', 1)).resolves.toBe(
      'cuenta-con-un-cupo',
    );
  });

  it('rechaza una venta 2+2 cuando queda un solo cupo por categoría', async () => {
    await expect(
      crearServicio().buscarCuentaConLugar('empresa-1', 2, [], '1', 2),
    ).resolves.toBeNull();
  });
});
