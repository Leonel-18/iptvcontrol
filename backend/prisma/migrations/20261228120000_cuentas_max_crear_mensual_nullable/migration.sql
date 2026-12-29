-- La Empresa Revendedora puede quedar sin tope mensual de creación de Cuentas.
-- NULL representa "sin límite" (distinto de 0, que bloquea toda creación).
ALTER TABLE "empresa_revendedora" ALTER COLUMN "cuentas_max_crear_mensual" DROP NOT NULL;
