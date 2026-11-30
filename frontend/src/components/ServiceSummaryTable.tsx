import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { ServiceCount, ServiceSummary } from '@/lib/types';
import { Badge, Skeleton } from '@/components/ui/primitives';

/**
 * Cantidad de Cuentas por pack de contenido.
 *
 * Los contadores no son excluyentes: una Cuenta puede tener varios packs y suma
 * en todos. Por eso el texto aclara que la suma puede superar el total.
 *
 * Cada chip filtra la tabla de abajo; volver a tocarlo quita el filtro.
 */
export const ServiceSummaryTable = ({
  resumen,
  cargando,
  servicioActivo,
  onSeleccionar,
  className,
}: {
  resumen?: ServiceSummary;
  cargando?: boolean;
  servicioActivo?: string;
  onSeleccionar: (codigo: string | undefined) => void;
  className?: string;
}) => {
  if (cargando || !resumen) {
    return (
      <div className={cn('space-y-2', className)}>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 5 }).map((_, indice) => (
            <Skeleton key={indice} className="h-7 w-28 rounded-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex flex-wrap gap-2">
        <ChipContador
          etiqueta="Todas"
          valor={resumen.total_cuentas}
          activo={!servicioActivo}
          onClick={() => onSeleccionar(undefined)}
        />
        {resumen.servicios.map((servicio) => (
          <ChipContador
            key={servicio.codigo}
            etiqueta={servicio.nombre}
            valor={servicio.cuentas}
            activo={servicioActivo === servicio.codigo}
            onClick={() =>
              onSeleccionar(servicioActivo === servicio.codigo ? undefined : servicio.codigo)
            }
          />
        ))}
      </div>
      <p className="text-xs texto-suave">
        Una cuenta puede sumar en varios packs, por eso los contadores pueden superar el total.
      </p>
    </div>
  );
};

const ChipContador = ({
  etiqueta,
  valor,
  activo,
  onClick,
}: {
  etiqueta: string;
  valor: number;
  activo: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={activo}
    className={cn(
      'flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
      activo
        ? 'border-azure-300 bg-azure-50 text-azure-700 dark:border-azure-700 dark:bg-azure-900/40 dark:text-azure-200'
        : 'superficie texto-suave hover:border-azure-300 hover:text-azure-700 dark:hover:text-azure-300',
    )}
  >
    {etiqueta}
    <span
      className={cn(
        'rounded-full px-1.5 py-0.5 font-mono text-2xs tabular-nums',
        activo ? 'bg-azure-600 text-white' : 'superficie-2',
      )}
    >
      {valor}
    </span>
  </button>
);

/** Packs de una Cuenta, para la columna "Contenido" de la tabla. */
export const ServiceBadges = ({ nombres }: { nombres?: string[] }) => {
  if (!nombres || nombres.length === 0) {
    return <span className="text-sm texto-suave">—</span>;
  }

  return (
    <div className="flex max-w-72 flex-wrap gap-1">
      {nombres.map((nombre) => (
        <Badge key={nombre} tone="neutral">
          {nombre}
        </Badge>
      ))}
    </div>
  );
};

/** Desglose compacto de packs con su cantidad, para el listado de Empresas. */
export const PackCountBadges = ({
  packs,
  href,
}: {
  packs?: ServiceCount[];
  href?: (codigo: string) => string;
}) => {
  const visibles = (packs ?? []).filter((pack) => pack.cuentas > 0);

  if (visibles.length === 0) {
    return <span className="text-xs texto-suave">Sin cuentas</span>;
  }

  return (
    <div className="flex max-w-72 flex-wrap gap-1">
      {visibles.map((pack) => {
        const contenido = (
          <>
            {pack.nombre}{' '}
            <span className="font-mono text-2xs tabular-nums texto-suave">{pack.cuentas}</span>
          </>
        );

        return href ? (
          <Link key={pack.codigo} to={href(pack.codigo)} title={`Ver cuentas con ${pack.nombre}`}>
            <Badge tone="neutral" className="hover:border-azure-300 hover:text-azure-700">
              {contenido}
            </Badge>
          </Link>
        ) : (
          <Badge key={pack.codigo} tone="neutral">
            {contenido}
          </Badge>
        );
      })}
    </div>
  );
};
