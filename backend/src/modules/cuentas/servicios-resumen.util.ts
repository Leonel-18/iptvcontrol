import { Prisma } from '@prisma/client';
import { SENSA_SERVICIOS } from '../../proveedor/sensa/sensa.constants';

/**
 * Conteo de Cuentas por pack de contenido.
 *
 * `Cuenta.servicios` guarda la firma como códigos separados por pipe ("1|3|5").
 * Una Cuenta puede tener varios packs a la vez, así que los contadores NO son
 * excluyentes: la suma de todos los packs puede superar el total de Cuentas.
 * Eso es esperado y se aclara en la interfaz.
 */
export interface ServicioContado {
  codigo: string;
  nombre: string;
  cuentas: number;
}

export interface ResumenServicios {
  total_cuentas: number;
  servicios: ServicioContado[];
}

/** Firma de servicios de una Cuenta, como lista de códigos sin repetir. */
export const codigosDeServicios = (servicios: string | null | undefined): string[] => [
  ...new Set(
    (servicios ?? '')
      .split('|')
      .map((codigo) => codigo.trim())
      .filter(Boolean),
  ),
];

/** Nombre visible del pack; los códigos fuera del catálogo no desaparecen. */
export const nombreServicio = (codigo: string): string =>
  SENSA_SERVICIOS[codigo] ?? `Servicio ${codigo}`;

/**
 * Arma el resumen a partir de las firmas agrupadas por la base.
 *
 * Se parte del catálogo completo para que los packs sin Cuentas también
 * aparezcan en cero: así el panel muestra siempre los mismos packs y no
 * "desaparecen" cuando nadie los tiene. Los códigos desconocidos que existan en
 * los datos se agregan igual, para que los números cierren.
 */
export const construirResumenServicios = (
  firmas: Array<{ servicios: string | null; cuentas: number }>,
): ResumenServicios => {
  const acumulado = new Map<string, number>(
    Object.keys(SENSA_SERVICIOS).map((codigo) => [codigo, 0]),
  );

  let totalCuentas = 0;
  for (const firma of firmas) {
    const cuentas = Number(firma.cuentas) || 0;
    totalCuentas += cuentas;
    for (const codigo of codigosDeServicios(firma.servicios)) {
      acumulado.set(codigo, (acumulado.get(codigo) ?? 0) + cuentas);
    }
  }

  const servicios = [...acumulado.entries()]
    .map(([codigo, cuentas]) => ({ codigo, nombre: nombreServicio(codigo), cuentas }))
    // Más usados primero; a igual cantidad, por código. Los ceros quedan al final.
    .sort((a, b) => b.cuentas - a.cuentas || Number(a.codigo) - Number(b.codigo));

  return { total_cuentas: totalCuentas, servicios };
};

/**
 * Filtro por pack con coincidencia EXACTA de token.
 *
 * No alcanza con `contains`: "1" también aparecería dentro de "15" o de un
 * código compuesto. Como la firma siempre está delimitada por pipes, se cubren
 * los cuatro casos posibles (único, primero, último, del medio).
 */
export const filtroPorServicio = (codigo: string): Prisma.CuentaWhereInput => ({
  OR: [
    { servicios: codigo },
    { servicios: { startsWith: `${codigo}|` } },
    { servicios: { endsWith: `|${codigo}` } },
    { servicios: { contains: `|${codigo}|` } },
  ],
});
