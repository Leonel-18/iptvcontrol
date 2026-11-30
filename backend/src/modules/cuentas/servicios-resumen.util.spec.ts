import { construirResumenServicios, filtroPorServicio } from './servicios-resumen.util';

/**
 * Conteo de Cuentas por pack.
 *
 * Regla que no puede fallar: una Cuenta con varios packs suma en TODOS, así que
 * la suma de los contadores supera el total de Cuentas. Si esto se rompe, el
 * panel muestra números que no cierran con la tabla de abajo.
 */
describe('construirResumenServicios', () => {
  it('cuenta una Cuenta en cada pack que tenga habilitado', () => {
    const resumen = construirResumenServicios([
      { servicios: '1|5', cuentas: 3 },
      { servicios: '1', cuentas: 2 },
    ]);

    expect(resumen.total_cuentas).toBe(5);
    expect(contar(resumen, '1')).toBe(5); // todas incluyen el básico
    expect(contar(resumen, '5')).toBe(3);
  });

  it('muestra el catálogo completo, con los packs sin Cuentas en cero', () => {
    const resumen = construirResumenServicios([{ servicios: '1', cuentas: 1 }]);

    expect(resumen.servicios.map((servicio) => servicio.codigo).sort()).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
    ]);
    expect(contar(resumen, '2')).toBe(0);
  });

  it('ordena por cantidad y deja los ceros al final', () => {
    const resumen = construirResumenServicios([
      { servicios: '1|5', cuentas: 2 },
      { servicios: '1|3', cuentas: 5 },
      { servicios: '1', cuentas: 1 },
    ]);

    expect(resumen.servicios[0].codigo).toBe('1');
    expect(resumen.servicios[1].codigo).toBe('3');
    expect(resumen.servicios[2].codigo).toBe('5');
    expect(resumen.servicios.at(-1)?.cuentas).toBe(0);
  });

  it('no duplica si una firma trae el mismo código repetido', () => {
    const resumen = construirResumenServicios([{ servicios: '1|1|5', cuentas: 4 }]);

    expect(resumen.total_cuentas).toBe(4);
    expect(contar(resumen, '1')).toBe(4);
    expect(contar(resumen, '5')).toBe(4);
  });

  it('suma los códigos fuera del catálogo en lugar de perderlos', () => {
    const resumen = construirResumenServicios([{ servicios: '1|9', cuentas: 2 }]);

    const desconocido = resumen.servicios.find((servicio) => servicio.codigo === '9');
    expect(desconocido).toMatchObject({ nombre: 'Servicio 9', cuentas: 2 });
  });

  it('tolera firmas vacías sin inventar Cuentas', () => {
    const resumen = construirResumenServicios([{ servicios: '', cuentas: 2 }]);

    expect(resumen.total_cuentas).toBe(2);
    expect(resumen.servicios.every((servicio) => servicio.cuentas === 0)).toBe(true);
  });
});

describe('filtroPorServicio', () => {
  it('cubre los cuatro lugares donde puede aparecer el código', () => {
    expect(filtroPorServicio('5')).toEqual({
      OR: [
        { servicios: '5' },
        { servicios: { startsWith: '5|' } },
        { servicios: { endsWith: '|5' } },
        { servicios: { contains: '|5|' } },
      ],
    });
  });
});

const contar = (resumen: ReturnType<typeof construirResumenServicios>, codigo: string): number =>
  resumen.servicios.find((servicio) => servicio.codigo === codigo)?.cuentas ?? 0;
