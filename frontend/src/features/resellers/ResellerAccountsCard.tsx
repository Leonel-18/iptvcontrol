import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Paginado } from '@/lib/api';
import { formatearFecha } from '@/lib/utils';
import type { Account, ServiceSummary } from '@/lib/types';
import { AccountStatusBadge, CopyableId } from '@/components/common';
import { CapacityMeter } from '@/components/CapacityMeter';
import { ServiceBadges, ServiceSummaryTable } from '@/components/ServiceSummaryTable';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Skeleton,
} from '@/components/ui/primitives';
import { Select } from '@/components/ui/overlays';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';

type EstadoFiltro = 'activa' | 'todas';

/**
 * Cuentas de una Empresa Revendedora, dentro de su detalle.
 *
 * Es la vista que pide docs/03_Reglas_de_Negocio.md §4.2: la misma tabla que la
 * vista por Cuenta, pero **por ID**. Sin usuario, sin contraseña, sin PIN, sin
 * nombres de Clientes Finales y sin notas descriptivas — y no porque se oculten
 * acá, sino porque el backend no los serializa para el Operador Principal.
 *
 * Sí se muestra el contenido habilitado: es configuración técnica de la Cuenta,
 * no un dato de la cartera del Cliente Final. Arriba va el conteo por pack y los
 * chips filtran la tabla.
 *
 * Se muestran las primeras 10 y se enlaza al listado completo filtrado, para no
 * convertir el detalle de la empresa en una tabla infinita.
 */
export const ResellerAccountsCard = ({
  empresaId,
  className,
}: {
  empresaId: string;
  className?: string;
}) => {
  const [estado, setEstado] = useState<EstadoFiltro>('activa');
  const [servicio, setServicio] = useState<string>();

  const status = estado === 'todas' ? undefined : estado;

  const filtros = {
    reseller_id: empresaId,
    per_page: 10,
    status,
    servicio,
  };

  const { data, isLoading } = useQuery({
    queryKey: ['accounts', 'por-empresa', empresaId, filtros],
    queryFn: () => api<Paginado<Account>>('/accounts', { params: filtros }),
  });

  const resumen = useQuery({
    queryKey: ['accounts', 'service-summary', empresaId, estado],
    queryFn: () =>
      api<ServiceSummary>('/accounts/service-summary', {
        params: { reseller_id: empresaId, status },
      }),
  });

  const destinoCompleto = new URLSearchParams({ reseller_id: empresaId });
  if (servicio) destinoCompleto.set('servicio', servicio);
  if (estado !== 'activa') destinoCompleto.set('status', estado);

  const hayFiltro = Boolean(servicio) || estado !== 'activa';

  return (
    <Card className={className}>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div>
          <CardTitle>Cuentas en el proveedor</CardTitle>
          <p className="mt-0.5 text-xs texto-suave">
            Se identifican por ID. Las credenciales las administra la empresa revendedora.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary" size="sm">
            <Link to={`/accounts?${destinoCompleto.toString()}`}>
              <ExternalLink />
              Ver todas
            </Link>
          </Button>
          <Button asChild variant="secondary" size="sm">
            <Link to={`/devices?reseller_id=${empresaId}`}>Dispositivos</Link>
          </Button>
        </div>
      </CardHeader>

      <ServiceSummaryTable
        className="border-b px-5 py-3"
        resumen={resumen.data}
        cargando={resumen.isLoading}
        servicioActivo={servicio}
        onSeleccionar={setServicio}
      />

      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <Select
          value={estado}
          onChange={(valor) => setEstado(valor as EstadoFiltro)}
          className="max-w-40"
          opciones={[
            { value: 'activa', label: 'Activas' },
            { value: 'todas', label: 'Todos los estados' },
          ]}
        />
        <Select
          value={servicio ?? 'todos'}
          onChange={(valor) => setServicio(valor === 'todos' ? undefined : valor)}
          className="max-w-56"
          opciones={[
            { value: 'todos', label: 'Todo el contenido' },
            ...(resumen.data?.servicios ?? []).map((opcion) => ({
              value: opcion.codigo,
              label: `${opcion.nombre} (${opcion.cuentas})`,
            })),
          ]}
        />
        {hayFiltro ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setServicio(undefined);
              setEstado('activa');
            }}
          >
            Limpiar filtros
          </Button>
        ) : null}
      </div>

      {isLoading ? (
        <CardContent>
          <Skeleton className="h-24" />
        </CardContent>
      ) : data && data.data.length > 0 ? (
        <>
          <Table>
            <THead>
              <TR>
                <TH>ID en proveedor</TH>
                <TH>Ocupación</TH>
                <TH>Contenido</TH>
                <TH>Tipo</TH>
                <TH>Estado</TH>
                <TH align="right">Alta</TH>
              </TR>
            </THead>
            <TBody>
              {data.data.map((cuenta) => (
                <TR key={cuenta.id}>
                  <TD>
                    <Link
                      to={`/accounts/${cuenta.id}`}
                      className="id-tecnico text-azure-600 hover:underline dark:text-azure-400"
                    >
                      {cuenta.proveedor_cuenta_id ?? 'Sin confirmar'}
                    </Link>
                  </TD>
                  <TD>
                    <CapacityMeter capacidad={cuenta.capacidad} compacto />
                  </TD>
                  <TD>
                    <ServiceBadges nombres={cuenta.servicios_nombres} />
                  </TD>
                  <TD>
                    <Badge tone={cuenta.es_exclusiva ? 'info' : 'neutral'}>
                      {cuenta.es_exclusiva ? 'Exclusiva' : 'Compartida'}
                    </Badge>
                  </TD>
                  <TD>
                    <AccountStatusBadge estado={cuenta.estado} />
                  </TD>
                  <TD align="right">
                    <span className="text-sm texto-suave">{formatearFecha(cuenta.creado_en)}</span>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          {data.meta.total > data.data.length ? (
            <CardContent className="border-t">
              <p className="text-xs texto-suave">
                Se muestran {data.data.length} de {data.meta.total} cuentas.{' '}
                <Link
                  to={`/accounts?${destinoCompleto.toString()}`}
                  className="text-azure-600 hover:underline dark:text-azure-400"
                >
                  Ver el listado completo
                </Link>
                .
              </p>
            </CardContent>
          ) : null}
        </>
      ) : (
        <CardContent>
          {hayFiltro ? (
            <p className="text-sm texto-suave">
              No hay cuentas que coincidan con los filtros elegidos.
            </p>
          ) : (
            <>
              <p className="text-sm texto-suave">
                Esta empresa no tiene cuentas activas. Se crean solas cuando da de alta su primer
                cliente final.
              </p>
              <p className="mt-2 text-xs texto-suave">
                Si había cuentas cerradas, elegí «Todos los estados» para verlas. ID de la empresa
                para soporte: <CopyableId valor={empresaId} etiqueta="ID de empresa" />
              </p>
            </>
          )}
        </CardContent>
      )}
    </Card>
  );
};
