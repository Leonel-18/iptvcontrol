import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  ActualizarRevendedoraDto,
  CambiarModalidadDto,
  CrearRevendedoraDto,
} from './revendedora.dto';

/**
 * La Empresa Revendedora puede quedar sin límite mensual de creación (`null`) y
 * sin modalidad comercial (`null`). La validación no debe rechazar esos null ni
 * dejar pasar valores inválidos.
 */
describe('Revendedora DTO — sin límite y sin modalidad', () => {
  const baseAlta = {
    razon_social: 'Empresa Demo',
    cuit: '30716009226',
    direccion: 'Calle 123',
    nombre_contacto: 'Ana',
    apellido_contacto: 'Pérez',
    telefono_contacto: '2611234567',
    email_contacto: 'demo@isp.com',
  };

  it('acepta null en cuentas_max_crear_mensual y modalidad_comercial_id al crear', async () => {
    const dto = plainToInstance(CrearRevendedoraDto, {
      ...baseAlta,
      modalidad_comercial_id: null,
      cuentas_max_crear_mensual: null,
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('acepta null en cuentas_max_crear_mensual al actualizar y rechaza negativos', async () => {
    const valido = plainToInstance(ActualizarRevendedoraDto, { cuentas_max_crear_mensual: null });
    await expect(validate(valido)).resolves.toHaveLength(0);

    const invalido = plainToInstance(ActualizarRevendedoraDto, { cuentas_max_crear_mensual: -1 });
    const errores = await validate(invalido);
    expect(errores.some((error) => error.property === 'cuentas_max_crear_mensual')).toBe(true);
  });

  it('acepta modalidad null y rechaza UUID inválido o ausente', async () => {
    const sinModalidad = plainToInstance(CambiarModalidadDto, { modalidad_comercial_id: null });
    await expect(validate(sinModalidad)).resolves.toHaveLength(0);

    const conModalidad = plainToInstance(CambiarModalidadDto, {
      modalidad_comercial_id: '3f0c1a2e-8b1b-4c3c-9b9f-2f2f2f2f2f2f',
    });
    await expect(validate(conModalidad)).resolves.toHaveLength(0);

    const invalido = plainToInstance(CambiarModalidadDto, { modalidad_comercial_id: 'no-es-uuid' });
    expect((await validate(invalido)).some((e) => e.property === 'modalidad_comercial_id')).toBe(
      true,
    );

    const ausente = plainToInstance(CambiarModalidadDto, {});
    expect((await validate(ausente)).some((e) => e.property === 'modalidad_comercial_id')).toBe(
      true,
    );
  });
});
