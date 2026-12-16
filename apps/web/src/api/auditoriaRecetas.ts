import { api } from './client';
import { useAuthStore } from '../stores/authStore';
import type { MotivoClinico } from './recetas';

export type Cuartil = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export interface FiltroAuditoriaRecetas {
  desde?: string;
  hasta?: string;
  sedeId?: string;
  medicoId?: string;
  cie10?: string;
  motivoCategoria?: MotivoClinico | '';
}

export interface RankingMedicoCuartil {
  posicion: number;
  cuartil: Cuartil;
  medicoId: string;
  medicoNombre: string;
  sedes: string[];
  recetasEmitidas: number;
  predeterminadosTotal: number;
  itemsQuitados: number;
  sinTratamientoOral: number;
  totalEventos: number;
  tasaQuitesPct: number;
  cumplimientoPct: number;
  porCategoria: { contraindicacion: number; criterio_medico: number; otro: number };
}

export interface ResumenCuartil {
  cuartil: Cuartil;
  medicos: number;
  totalQuites: number;
  cumplimientoPromedioPct: number;
}

export interface ResumenAuditoriaRecetas {
  kpis: {
    recetasAuditadas: number;
    predeterminadosEvaluados: number;
    itemsQuitados: number;
    sinTratamientoOral: number;
    totalEventos: number;
    cumplimientoGlobalPct: number;
    medicosEvaluados: number;
  };
  cuartiles: ResumenCuartil[];
  rankingMedicos: RankingMedicoCuartil[];
  porSede: Array<{
    sedeId: string;
    sedeNombre: string;
    color: string;
    recetas: number;
    predeterminadosTotal: number;
    itemsQuitados: number;
    cumplimientoPct: number;
  }>;
  porDiagnostico: Array<{
    cie10Codigo: string;
    descripcion: string;
    recetas: number;
    itemsQuitados: number;
    topItemQuitado: string | null;
    topItemVeces: number;
  }>;
  topItemsQuitados: Array<{
    itemNombre: string;
    cie10Codigo: string;
    veces: number;
    contraindicacion: number;
    criterio_medico: number;
    otro: number;
  }>;
}

export interface RegistroItemQuitado {
  id: string;
  creadoEn: string;
  recetaId: string;
  recetaNumero: number;
  pacienteId: string;
  pacienteNombre: string;
  historiaClinicaNumero: number;
  sedeId: string;
  sedeNombre: string;
  medicoId: string;
  medicoNombre: string;
  diagnosticoCie10Codigo: string;
  diagnosticoDescripcion: string;
  itemNombre: string;
  plantillaVersion: number | null;
  tipoEvento: 'QUITADO' | 'SIN_TRATAMIENTO_ORAL';
  motivoCategoria: MotivoClinico;
  motivoCategoriaLabel: string;
  motivoTexto: string;
}

export interface RespuestaQuitados {
  total: number;
  page: number;
  limit: number;
  items: RegistroItemQuitado[];
}

export interface PlantillaResumen {
  codigo: string;
  descripcion: string;
  categoria: string | null;
  totalItems: number;
  predeterminados: number;
  elegirUnoGrupos: number;
  condicionales: number;
  pendientes: string[];
  versionActual: number;
  ultimaActualizacion: string | null;
  ultimoAutor: string | null;
  ultimoResumen: string | null;
}

export interface PlantillaVersion {
  id: string;
  cie10Codigo: string;
  version: number;
  resumenCambio: string;
  snapshotItems: Array<{
    tratamiento: string;
    tipo: string;
    regla: string;
    grupoSeleccion?: string | null;
    pendienteCodigo?: string | null;
  }>;
  creadoPorUsuarioId: string | null;
  creadoEtiqueta: string;
  creadoEn: string;
}

function limpiarParams(f: FiltroAuditoriaRecetas & { page?: number; limit?: number }): Record<string, string> {
  const out: Record<string, string> = {};
  if (f.desde) out.desde = f.desde;
  if (f.hasta) out.hasta = f.hasta;
  if (f.sedeId) out.sedeId = f.sedeId;
  if (f.medicoId) out.medicoId = f.medicoId;
  if (f.cie10) out.cie10 = f.cie10;
  if (f.motivoCategoria) out.motivoCategoria = f.motivoCategoria;
  if (f.page) out.page = String(f.page);
  if (f.limit) out.limit = String(f.limit);
  return out;
}

export const auditoriaRecetasApi = {
  resumen: (f: FiltroAuditoriaRecetas) =>
    api.get<ResumenAuditoriaRecetas>('/auditoria-recetas/resumen', limpiarParams(f)),
  quitados: (f: FiltroAuditoriaRecetas & { page?: number; limit?: number }) =>
    api.get<RespuestaQuitados>('/auditoria-recetas/quitados', limpiarParams(f)),
  plantillas: () => api.get<PlantillaResumen[]>('/auditoria-recetas/plantillas'),
  versiones: (codigo: string) =>
    api.get<PlantillaVersion[]>(`/auditoria-recetas/plantillas/${encodeURIComponent(codigo)}/versiones`),
  descargarCsv: async (f: FiltroAuditoriaRecetas): Promise<Blob> => {
    const token = useAuthStore.getState().token;
    const qs = new URLSearchParams(limpiarParams(f)).toString();
    const res = await fetch(`/api/v1/auditoria-recetas/exportar-csv${qs ? `?${qs}` : ''}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error((e as { message?: string }).message || 'No se pudo exportar el CSV');
    }
    return res.blob();
  },
};
