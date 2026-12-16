-- Indicaciones estándar por diagnóstico: reglas de precarga, versionado de plantillas y auditoría de ítems quitados (16-dic-2026)

ALTER TABLE "tratamientos_diagnostico"
  ADD COLUMN IF NOT EXISTS "regla" TEXT NOT NULL DEFAULT 'CONDICIONAL',
  ADD COLUMN IF NOT EXISTS "grupoSeleccion" TEXT,
  ADD COLUMN IF NOT EXISTS "grupoEtiqueta" TEXT,
  ADD COLUMN IF NOT EXISTS "formaFarmaceutica" TEXT,
  ADD COLUMN IF NOT EXISTS "pendienteCodigo" TEXT,
  ADD COLUMN IF NOT EXISTS "pendienteNota" TEXT,
  ADD COLUMN IF NOT EXISTS "requiereMotivoAlElegir" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "esVarianteSinTratamiento" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "recetas"
  ADD COLUMN IF NOT EXISTS "predeterminadosTotal" INTEGER,
  ADD COLUMN IF NOT EXISTS "predeterminadosQuitados" INTEGER;

CREATE TABLE IF NOT EXISTS "plantillas_diagnostico_versiones" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "cie10Codigo" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "resumenCambio" TEXT NOT NULL,
  "snapshotItems" JSONB NOT NULL,
  "creadoPorUsuarioId" UUID,
  "creadoEtiqueta" TEXT NOT NULL,
  "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "plantillas_diagnostico_versiones_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "plantillas_diagnostico_versiones_cie10Codigo_fkey"
    FOREIGN KEY ("cie10Codigo") REFERENCES "cie10"("codigo") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "plantillas_diagnostico_versiones_cie10Codigo_version_key"
  ON "plantillas_diagnostico_versiones"("cie10Codigo", "version");

CREATE INDEX IF NOT EXISTS "plantillas_diagnostico_versiones_cie10Codigo_creadoEn_idx"
  ON "plantillas_diagnostico_versiones"("cie10Codigo", "creadoEn");

CREATE TABLE IF NOT EXISTS "receta_items_quitados" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "recetaId" UUID NOT NULL,
  "atencionId" UUID NOT NULL,
  "pacienteId" UUID NOT NULL,
  "historiaClinicaNumero" INTEGER NOT NULL,
  "sedeId" UUID NOT NULL,
  "medicoProfesionalId" UUID NOT NULL,
  "medicoNombre" TEXT NOT NULL,
  "usuarioId" UUID,
  "diagnosticoCie10Codigo" TEXT NOT NULL,
  "tratamientoDiagnosticoId" UUID,
  "itemNombre" TEXT NOT NULL,
  "plantillaVersion" INTEGER,
  "tipoEvento" TEXT NOT NULL DEFAULT 'QUITADO',
  "motivoCategoria" TEXT NOT NULL,
  "motivoTexto" TEXT NOT NULL,
  "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "receta_items_quitados_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "receta_items_quitados_recetaId_fkey"
    FOREIGN KEY ("recetaId") REFERENCES "recetas"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "receta_items_quitados_creadoEn_idx"
  ON "receta_items_quitados"("creadoEn");

CREATE INDEX IF NOT EXISTS "receta_items_quitados_medicoProfesionalId_creadoEn_idx"
  ON "receta_items_quitados"("medicoProfesionalId", "creadoEn");

CREATE INDEX IF NOT EXISTS "receta_items_quitados_sedeId_creadoEn_idx"
  ON "receta_items_quitados"("sedeId", "creadoEn");

CREATE INDEX IF NOT EXISTS "receta_items_quitados_diagnosticoCie10Codigo_creadoEn_idx"
  ON "receta_items_quitados"("diagnosticoCie10Codigo", "creadoEn");

CREATE INDEX IF NOT EXISTS "receta_items_quitados_recetaId_idx"
  ON "receta_items_quitados"("recetaId");
