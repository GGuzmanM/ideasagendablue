// Recetas médicas e indicaciones podológicas — API + helpers de PDF (blob autenticado → ver / imprimir),
// mismo patrón que membresias.ts (contrato). Incluye favoritas (3.5) y la verificación pública del QR (3.7).
import { useQuery } from '@tanstack/react-query';
import { api } from './client';
import { useAuthStore } from '../stores/authStore';
import type { PacienteHc, ProfesionalMini, Alergia } from './historiaClinica';

export type TipoDocumentoReceta = 'RECETA_MEDICA' | 'INDICACIONES_PODOLOGICAS';
export type TipoItemReceta = 'MEDICAMENTO_RX' | 'MEDICAMENTO_OTC' | 'PRODUCTO' | 'SERVICIO';

export const TIPO_ITEM_LABEL: Record<TipoItemReceta, string> = {
  MEDICAMENTO_RX: 'Receta', MEDICAMENTO_OTC: 'Venta libre', PRODUCTO: 'Producto', SERVICIO: 'Servicio',
};
export const TIPO_DOC_LABEL: Record<TipoDocumentoReceta, string> = {
  RECETA_MEDICA: 'Receta médica', INDICACIONES_PODOLOGICAS: 'Indicaciones podológicas',
};

export type MotivoClinico = 'contraindicacion' | 'criterio_medico' | 'otro';
export const MOTIVO_CLINICO_LABEL: Record<MotivoClinico, string> = {
  contraindicacion: 'Contraindicación',
  criterio_medico: 'Criterio médico',
  otro: 'Otro motivo clínico',
};

export interface ItemQuitadoEntrada {
  diagnosticoCie10Codigo: string;
  tratamientoDiagnosticoId?: string | null;
  itemNombre: string;
  tipoEvento?: 'QUITADO' | 'SIN_TRATAMIENTO_ORAL';
  motivoCategoria: MotivoClinico;
  motivoTexto: string;
}

export interface ItemEntrada {
  tipo?: TipoItemReceta;
  diagnosticoCie10Codigo?: string | null;
  medicamentoId?: string | null;
  servicioId?: string | null;
  nombre?: string | null;
  marcaImpresa?: string | null;
  concentracion?: string | null;
  formaFarmaceutica?: string | null;
  dosis?: string | null; via?: string | null; frecuencia?: string | null; duracion?: string | null; cantidad?: string | null; indicaciones?: string | null;
}

export interface RecetaItem {
  id: string; tipo: TipoItemReceta; diagnosticoCie10Codigo: string | null; medicamentoId: string | null; servicioId: string | null;
  nombre: string; marcaImpresa: string | null; concentracionSnapshot: string | null; formaSnapshot: string | null;
  dosis: string | null; via: string | null; frecuencia: string | null; duracion: string | null; cantidad: string | null; indicaciones: string | null; orden: number;
  diagnostico: { codigo: string; descripcion: string } | null;
}

export interface RecetaCompleta {
  id: string; numero: number; tipoDocumento: TipoDocumentoReceta; atencionId: string; historiaClinicaId: string; pacienteId: string; sedeId: string;
  emisorProfesionalId: string; emisorNombre: string; emisorRegistro: string | null; indicacionesGenerales: string | null;
  fechaEmision: string; vigenciaDias: number | null; estado: 'emitida' | 'anulada'; codigoVerificacion: string;
  anuladaEn: string | null; motivoAnulacion: string | null;
  items: RecetaItem[]; paciente: PacienteHc; emisor: ProfesionalMini;
  atencion: { id: string; fecha: string; citaId: string; sede: { id: string; nombre: string; direccion: string | null } };
  historiaClinica: { numero: number; alergias: Pick<Alergia, 'sustancia' | 'severidad' | 'reaccion'>[] };
  advertencias?: Advertencia[];
}

export interface Advertencia { item: string; sustancia: string; severidad: string; nota?: string }
export interface AvisoInteraccion { itemA: string; itemB: string; nivel: 'alto' | 'medio'; texto: string }
export interface AvisoContraindicacion { item: string; condicion: string; nivel: 'alto' | 'medio'; texto: string }
/** Chequeo antes de emitir: alergias (3.1), interacciones entre ítems (3.2) y contraindicaciones por condición (3.3). */
export interface AvisosReceta { advertencias: Advertencia[]; interacciones: AvisoInteraccion[]; contraindicaciones: AvisoContraindicacion[]; condiciones: string[] }

export interface RecetaListado {
  id: string; numero: number; tipoDocumento: TipoDocumentoReceta; estado: 'emitida' | 'anulada'; fechaEmision: string; emisorNombre: string;
  codigoVerificacion: string; atencionId: string; _count: { items: number }; items: { nombre: string; tipo: TipoItemReceta }[];
}

/** Receta favorita (3.5): plantilla compartida por la clínica; ítems sin diagnóstico. */
export interface RecetaFavorita {
  id: string; nombre: string; tipoDocumento: TipoDocumentoReceta; items: ItemEntrada[];
  indicacionesGenerales: string | null; vigenciaDias: number | null;
  creadoPorUsuarioId: string | null; creadoEtiqueta: string | null; creadoEn: string;
}

export const recetasPacienteKey = (pacienteId: string) => ['recetas-paciente', pacienteId] as const;
export const favoritasKey = (tipo: TipoDocumentoReceta) => ['recetas-favoritas', tipo] as const;

export interface RecetaDelDia { citaId: string; recetasMedicas: number; indicaciones: number }

export const recetasApi = {
  // Citas del día (sede) que ya tienen receta médica o indicaciones vigentes — Visor de Pacientes (en verde).
  // Sin sede = todas las sedes (solo administración y el auditor de médicos).
  delDia: (sedeId: string | undefined, fecha: string, hasta?: string) =>
    api.get<RecetaDelDia[]>('/recetas/del-dia', { ...(sedeId ? { sedeId } : {}), fecha, ...(hasta ? { hasta } : {}) }),
  // reemplazaRecetaId: «Editar» — la receta que esta corrige (el servidor la anula en la misma operación).
  emitir: (data: {
    atencionId: string;
    tipoDocumento: TipoDocumentoReceta;
    emisorProfesionalId?: string | null;
    indicacionesGenerales?: string | null;
    vigenciaDias?: number | null;
    items: ItemEntrada[];
    reemplazaRecetaId?: string | null;
    predeterminadosTotal?: number | null;
    itemsQuitados?: ItemQuitadoEntrada[];
  }) =>
    api.post<RecetaCompleta>('/recetas', data),
  advertencias: (atencionId: string, items: { nombre: string; marcaImpresa?: string | null; medicamentoId?: string | null; via?: string | null; formaFarmaceutica?: string | null }[]) =>
    api.post<AvisosReceta>('/recetas/advertencias', { atencionId, items }),
  obtener: (id: string) => api.get<RecetaCompleta>(`/recetas/${id}`),
  dePaciente: (pacienteId: string) => api.get<RecetaListado[]>(`/recetas/paciente/${pacienteId}`),
  anular: (id: string, motivo: string) => api.patch<RecetaCompleta>(`/recetas/${id}/anular`, { motivo }),
  favoritas: (tipo: TipoDocumentoReceta) => api.get<RecetaFavorita[]>('/recetas/favoritas', { tipo }),
  crearFavorita: (data: { nombre: string; tipoDocumento: TipoDocumentoReceta; items: ItemEntrada[]; indicacionesGenerales?: string | null; vigenciaDias?: number | null }) =>
    api.post<RecetaFavorita>('/recetas/favoritas', data),
  eliminarFavorita: (id: string) => api.delete<{ ok: boolean }>(`/recetas/favoritas/${id}`),
  // PDF en streaming (blob autenticado): el <iframe>/window.open no puede mandar Authorization.
  // `copias`: por defecto UNA sola (media hoja A4); 2 = agrega la copia para la farmacia (solo receta médica).
  descargarPdfBlob: async (id: string, copias?: 1 | 2, conFirma = false): Promise<Blob> => {
    const token = useAuthStore.getState().token;
    const q = new URLSearchParams();
    if (copias) q.set('copias', String(copias));
    if (conFirma) q.set('firma', '1'); // solo el médico a cuyo nombre salió, con SU firma (lo exige el servidor)
    const res = await fetch(`/api/v1/recetas/${id}/pdf${q.size ? `?${q}` : ''}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error((e as { message?: string; error?: string }).message || (e as { error?: string }).error || 'No se pudo generar el PDF');
    }
    return res.blob();
  },
};

export function useRecetasPaciente(pacienteId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: recetasPacienteKey(pacienteId ?? ''),
    queryFn: () => recetasApi.dePaciente(pacienteId!),
    enabled: !!pacienteId && enabled,
    staleTime: 300_000,
    refetchOnWindowFocus: false,
  });
}

const esIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/**
 * Abre un PDF (blob autenticado) en una pestaña nueva. La pestaña se abre EN EL MISMO TOQUE (antes de
 * esperar la descarga): Safari en iPad bloquea un `window.open` que llega después de un `await`.
 */
export async function abrirPdfEnPestana(cargar: () => Promise<Blob>): Promise<void> {
  const ventana = window.open('', '_blank');
  try {
    const url = URL.createObjectURL(await cargar());
    if (ventana) ventana.location.href = url; else window.open(url, '_blank');
    // 09-oct-2026: antes se liberaba al minuto y el botón «Descargar» del visor fallaba («Error de red»).
    // Se mantiene 2 h para que se pueda descargar o imprimir desde la pestaña.
    setTimeout(() => URL.revokeObjectURL(url), 2 * 60 * 60_000);
  } catch (e) {
    ventana?.close();
    throw e;
  }
}

/** Abre el PDF en una pestaña nueva. */
export function verRecetaPdf(id: string, copias?: 1 | 2, conFirma = false): Promise<void> {
  return abrirPdfEnPestana(() => recetasApi.descargarPdfBlob(id, copias, conFirma));
}

/** Genera el PDF y abre la ventana de IMPRESIÓN (iframe oculto → print; en iPad, pestaña con el PDF). */
export async function imprimirReceta(id: string, copias?: 1 | 2, conFirma = false): Promise<void> {
  if (esIos()) return verRecetaPdf(id, copias, conFirma); // el iframe oculto no imprime en Safari móvil: se abre y se imprime desde ahí
  const blob = await recetasApi.descargarPdfBlob(id, copias, conFirma);
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed'; iframe.style.right = '0'; iframe.style.bottom = '0';
  iframe.style.width = '0'; iframe.style.height = '0'; iframe.style.border = '0';
  iframe.src = url;
  iframe.onload = () => {
    try { iframe.contentWindow?.focus(); iframe.contentWindow?.print(); } catch { window.open(url, '_blank'); }
    setTimeout(() => { URL.revokeObjectURL(url); iframe.remove(); }, 10 * 60_000); // el diálogo de impresión puede quedar abierto un rato
  };
  document.body.appendChild(iframe);
}

// ─── Verificación pública (QR del PDF) ────────────────────────────────────────
export interface VerificacionReceta {
  tipoDocumento: TipoDocumentoReceta; numero: number; fechaEmision: string; vigenciaDias: number | null; vence: string | null;
  estado: 'emitida' | 'anulada'; anuladaEn: string | null; vigente: boolean;
  emisor: { nombre: string; registro: string | null }; sede: string; paciente: string;
  items: { tipo: TipoItemReceta; nombre: string; marca: string | null; cantidad: string | null }[];
}

export interface VerificacionConstancia {
  tipoDocumento: 'constancia_atencion' | 'descanso_medico'; numero: number; fechaEmision: string; estado: 'emitida' | 'anulada'; anuladaEn: string | null; vigente: boolean;
  desde: string | null; hasta: string | null; dias: number | null;
  emisor: { nombre: string; registro: string | null }; sede: string; paciente: string;
}
/** El mismo código puede ser de una receta o de una constancia: se prueba primero la receta. */
export async function verificarDocumento(codigo: string): Promise<{ receta: VerificacionReceta } | { constancia: VerificacionConstancia }> {
  try { return { receta: await verificarReceta(codigo) }; }
  catch (e) {
    if ((e as { statusCode?: number }).statusCode !== 404) throw e;
    const res = await fetch(`/api/v1/verificar/constancia/${encodeURIComponent(codigo)}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error((json as { message?: string }).message || 'No se pudo verificar'), { statusCode: res.status });
    return { constancia: json as VerificacionConstancia };
  }
}

/** Sin sesión (la abre una farmacia desde el QR): fetch directo, sin el cliente autenticado. */
export async function verificarReceta(codigo: string): Promise<VerificacionReceta> {
  const res = await fetch(`/api/v1/verificar/receta/${encodeURIComponent(codigo)}`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((json as { message?: string }).message || 'No se pudo verificar'), { statusCode: res.status });
  return json as VerificacionReceta;
}
