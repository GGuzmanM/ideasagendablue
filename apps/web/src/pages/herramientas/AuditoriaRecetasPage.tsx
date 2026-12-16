import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, startOfMonth, startOfQuarter, startOfYear, subDays } from 'date-fns';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../stores/authStore';
import { sedesApi, type Sede } from '../../api';
import { MOTIVO_CLINICO_LABEL, verRecetaPdf, type MotivoClinico } from '../../api/recetas';
import {
  auditoriaRecetasApi,
  type Cuartil,
  type FiltroAuditoriaRecetas,
} from '../../api/auditoriaRecetas';
import {
  catalogosApi,
  REGLA_PLANTILLA_LABEL,
  useTratamientosDiagnostico,
  type TratamientoDiagnostico,
} from '../../api/catalogos';
import { TratamientosDiagnosticoDialog } from '../../components/historiaClinica/TratamientosDiagnosticoDialog';

type TabAuditoria = 'cuartiles' | 'quitados' | 'plantillas';

const CUARTIL_META: Record<Cuartil, { titulo: string; sub: string; badge: string; card: string; active: string }> = {
  Q1: {
    titulo: 'Cuartil 1 (Q1)',
    sub: 'Top 25% que más quita',
    badge: 'bg-rose-100 text-rose-800 border-rose-300',
    card: 'border-rose-200 bg-rose-50/50 hover:border-rose-400',
    active: 'ring-2 ring-rose-500 border-rose-500 bg-rose-50',
  },
  Q2: {
    titulo: 'Cuartil 2 (Q2)',
    sub: '25% – 50% (medio-alto)',
    badge: 'bg-amber-100 text-amber-800 border-amber-300',
    card: 'border-amber-200 bg-amber-50/50 hover:border-amber-400',
    active: 'ring-2 ring-amber-500 border-amber-500 bg-amber-50',
  },
  Q3: {
    titulo: 'Cuartil 3 (Q3)',
    sub: '50% – 75% (medio-bajo)',
    badge: 'bg-sky-100 text-sky-800 border-sky-300',
    card: 'border-sky-200 bg-sky-50/50 hover:border-sky-400',
    active: 'ring-2 ring-sky-500 border-sky-500 bg-sky-50',
  },
  Q4: {
    titulo: 'Cuartil 4 (Q4)',
    sub: '25% que menos quita / 100%',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    card: 'border-emerald-200 bg-emerald-50/50 hover:border-emerald-400',
    active: 'ring-2 ring-emerald-500 border-emerald-500 bg-emerald-50',
  },
};

function fechaIso(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}

function formatoFechaHoraLima(iso: string): string {
  const dt = new Date(iso);
  return dt.toLocaleString('es-PE', {
    timeZone: 'America/Lima',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AuditoriaRecetasPage() {
  const navigate = useNavigate();
  const rol = useAuthStore((s) => s.usuario?.rol);
  const permitido = rol === 'admin' || rol === 'medico_auditor';

  const [tab, setTab] = useState<TabAuditoria>('cuartiles');

  // Filtros compartidos entre pestañas de auditoría
  const [desde, setDesde] = useState(() => fechaIso(subDays(new Date(), 30)));
  const [hasta, setHasta] = useState(() => fechaIso(new Date()));
  const [sedeId, setSedeId] = useState('');
  const [cie10, setCie10] = useState('');
  const [medicoId, setMedicoId] = useState('');
  const [motivoCategoria, setMotivoCategoria] = useState<MotivoClinico | ''>('');
  const [cuartilFiltro, setCuartilFiltro] = useState<Cuartil | null>(null);
  const [page, setPage] = useState(1);
  const [exportando, setExportando] = useState(false);

  const filtros: FiltroAuditoriaRecetas = useMemo(
    () => ({
      desde: desde || undefined,
      hasta: hasta || undefined,
      sedeId: sedeId || undefined,
      medicoId: medicoId || undefined,
      cie10: cie10 || undefined,
      motivoCategoria: motivoCategoria || undefined,
    }),
    [desde, hasta, sedeId, medicoId, cie10, motivoCategoria],
  );

  const { data: sedes = [] } = useQuery<Sede[]>({
    queryKey: ['sedes-auditoria-recetas'],
    queryFn: () => sedesApi.listar(),
    enabled: permitido,
    staleTime: 300_000,
  });

  const { data: plantillas = [], isLoading: cargandoPlantillas } = useQuery({
    queryKey: ['auditoria-recetas-plantillas'],
    queryFn: auditoriaRecetasApi.plantillas,
    enabled: permitido,
    staleTime: 60_000,
  });

  const { data: resumen, isLoading: cargandoResumen, refetch: refetchResumen } = useQuery({
    queryKey: ['auditoria-recetas-resumen', filtros],
    queryFn: () => auditoriaRecetasApi.resumen(filtros),
    enabled: permitido,
    staleTime: 30_000,
  });

  const { data: quitados, isLoading: cargandoQuitados, refetch: refetchQuitados } = useQuery({
    queryKey: ['auditoria-recetas-quitados', filtros, page],
    queryFn: () => auditoriaRecetasApi.quitados({ ...filtros, page, limit: 25 }),
    enabled: permitido && tab === 'quitados',
    staleTime: 30_000,
  });

  // Estado pestaña Plantillas
  const [dxSel, setDxSel] = useState<string>('B35.1');
  const [verVersiones, setVerVersiones] = useState(false);
  const [editandoPlantilla, setEditandoPlantilla] = useState(false);
  const [filtroPlantilla, setFiltroPlantilla] = useState('');

  const plantillaActiva = useMemo(
    () => plantillas.find((p) => p.codigo === dxSel) ?? plantillas[0] ?? null,
    [plantillas, dxSel],
  );
  const codigoActivo = plantillaActiva?.codigo ?? null;
  const { data: itemsPlantilla = [], isLoading: cargandoItemsPlantilla } = useTratamientosDiagnostico(
    tab === 'plantillas' ? codigoActivo : null,
  );
  const { data: versiones = [], isLoading: cargandoVersiones } = useQuery({
    queryKey: ['auditoria-recetas-versiones', codigoActivo],
    queryFn: () => auditoriaRecetasApi.versiones(codigoActivo!),
    enabled: permitido && tab === 'plantillas' && verVersiones && !!codigoActivo,
    staleTime: 30_000,
  });

  const qc = useQueryClient();
  const resolverPendMut = useMutation({
    mutationFn: (t: TratamientoDiagnostico) =>
      catalogosApi.editarTratamientoDiagnostico(t.id, {
        pendienteCodigo: null,
        pendienteNota: null,
        resumenCambio: `Se resolvió ${t.pendienteCodigo} en «${t.tratamiento}»`,
      }),
    onSuccess: (_r, t) => {
      void qc.invalidateQueries({ queryKey: ['tratamientos-diagnostico'] });
      void qc.invalidateQueries({ queryKey: ['auditoria-recetas-plantillas'] });
      void qc.invalidateQueries({ queryKey: ['auditoria-recetas-versiones'] });
      toast.success(`${t.pendienteCodigo} marcado como resuelto`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const exportarCsv = async () => {
    setExportando(true);
    try {
      const blob = await auditoriaRecetasApi.descargarCsv(filtros);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `auditoria-recetas-${desde || 'inicio'}_${hasta || 'hoy'}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('CSV de auditoría descargado');
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'No se pudo exportar');
    } finally {
      setExportando(false);
    }
  };

  const rankingVisible = useMemo(() => {
    const lista = resumen?.rankingMedicos ?? [];
    return cuartilFiltro ? lista.filter((m) => m.cuartil === cuartilFiltro) : lista;
  }, [resumen, cuartilFiltro]);

  const plantillasFiltradas = useMemo(() => {
    const q = filtroPlantilla.trim().toLowerCase();
    if (!q) return plantillas;
    return plantillas.filter(
      (p) =>
        p.codigo.toLowerCase().includes(q)
        || p.descripcion.toLowerCase().includes(q)
        || p.pendientes.some((x) => x.toLowerCase().includes(q)),
    );
  }, [plantillas, filtroPlantilla]);

  if (!permitido) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50 p-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md text-center shadow-sm">
          <div className="text-4xl mb-3">🔒</div>
          <h2 className="text-base font-bold text-slate-900 mb-1">Acceso exclusivo del Médico Auditor</h2>
          <p className="text-xs text-slate-500 mb-4">
            Este módulo solo está disponible para el <strong>Médico Auditor</strong> y <strong>Administración</strong>.
          </p>
          <button
            onClick={() => navigate('/herramientas')}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
          >
            Volver a Herramientas
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 flex flex-col">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/herramientas')}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-all"
            title="Volver a Herramientas"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-600 to-indigo-700 text-white flex items-center justify-center shadow-sm text-xl">
            🩺
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">Auditoría de Recetas y Plantillas Estándar</h1>
            <p className="text-xs text-slate-500">
              Ranking por cuartiles (Q1–Q4), ítems predeterminados quitados con motivo clínico y plantillas versionadas por CIE-10
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void refetchResumen();
              if (tab === 'quitados') void refetchQuitados();
            }}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
          >
            🔄 Actualizar
          </button>
          <button
            type="button"
            onClick={() => void exportarCsv()}
            disabled={exportando}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
          >
            {exportando ? 'Exportando…' : '⬇ Exportar CSV'}
          </button>
        </div>
      </div>

      {/* Pestañas principales */}
      <div className="bg-white border-b border-slate-200 px-6 flex items-center gap-1 flex-shrink-0">
        {([
          ['cuartiles', '📊 Ranking por Cuartiles y Cumplimiento'],
          ['quitados', `📋 Ítems Quitados (${resumen?.kpis.totalEventos ?? 0})`],
          ['plantillas', `📑 Plantillas Estándar (${plantillas.length})`],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-4 py-3 text-xs font-bold border-b-2 transition-colors ${
              tab === id
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Barra de filtros (para pestañas Cuartiles y Quitados) */}
      {tab !== 'plantillas' && (
        <div className="bg-white border-b border-slate-200 px-6 py-3 flex flex-wrap items-end gap-3 flex-shrink-0">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Desde</label>
            <input
              type="date"
              value={desde}
              onChange={(e) => { setDesde(e.target.value); setPage(1); }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Hasta</label>
            <input
              type="date"
              value={hasta}
              onChange={(e) => { setHasta(e.target.value); setPage(1); }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-slate-50"
            />
          </div>
          <div className="flex gap-1">
            {[
              { label: '30 días', fn: () => { setDesde(fechaIso(subDays(new Date(), 30))); setHasta(fechaIso(new Date())); } },
              { label: 'Este mes', fn: () => { setDesde(fechaIso(startOfMonth(new Date()))); setHasta(fechaIso(new Date())); } },
              { label: 'Trimestre', fn: () => { setDesde(fechaIso(startOfQuarter(new Date()))); setHasta(fechaIso(new Date())); } },
              { label: 'Año', fn: () => { setDesde(fechaIso(startOfYear(new Date()))); setHasta(fechaIso(new Date())); } },
              { label: 'Todo', fn: () => { setDesde(''); setHasta(''); } },
            ].map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={() => { b.fn(); setPage(1); }}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-[11px] font-semibold text-slate-600"
              >
                {b.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Sede</label>
            <select
              value={sedeId}
              onChange={(e) => { setSedeId(e.target.value); setPage(1); }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white min-w-[140px]"
            >
              <option value="">Todas las sedes</option>
              {sedes.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Diagnóstico</label>
            <select
              value={cie10}
              onChange={(e) => { setCie10(e.target.value); setPage(1); }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white max-w-[200px]"
            >
              <option value="">Todos los diagnósticos</option>
              {plantillas.map((p) => (
                <option key={p.codigo} value={p.codigo}>{p.codigo} · {p.descripcion}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Motivo clínico</label>
            <select
              value={motivoCategoria}
              onChange={(e) => { setMotivoCategoria(e.target.value as MotivoClinico | ''); setPage(1); }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
            >
              <option value="">Todos</option>
              <option value="contraindicacion">Contraindicación</option>
              <option value="criterio_medico">Criterio médico</option>
              <option value="otro">Otro motivo clínico</option>
            </select>
          </div>

          {medicoId && (
            <button
              type="button"
              onClick={() => { setMedicoId(''); setPage(1); }}
              className="px-2.5 py-1.5 rounded-lg bg-indigo-100 text-indigo-800 text-xs font-semibold hover:bg-indigo-200"
            >
              Médico filtrado ✕
            </button>
          )}
        </div>
      )}

      {/* ═══════════════ TAB 1: CUARTILES Y CUMPLIMIENTO ═══════════════ */}
      {tab === 'cuartiles' && (
        <div className="p-6 space-y-6 max-w-7xl w-full mx-auto">
          {cargandoResumen && !resumen ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-400">
              Calculando cuartiles y cumplimiento…
            </div>
          ) : resumen && (
            <>
              {/* KPIs Globales */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                  <p className="text-[11px] font-bold uppercase text-slate-400">Recetas auditadas</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">{resumen.kpis.recetasAuditadas}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{resumen.kpis.predeterminadosEvaluados} predeterminados precargados</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                  <p className="text-[11px] font-bold uppercase text-slate-400">Cumplimiento global</p>
                  <p className={`text-2xl font-extrabold mt-1 ${
                    resumen.kpis.cumplimientoGlobalPct >= 85 ? 'text-emerald-600' : resumen.kpis.cumplimientoGlobalPct >= 70 ? 'text-amber-600' : 'text-rose-600'
                  }`}>
                    {resumen.kpis.cumplimientoGlobalPct.toFixed(1)}%
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Predeterminados mantenidos</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                  <p className="text-[11px] font-bold uppercase text-slate-400">Ítems quitados</p>
                  <p className="text-2xl font-extrabold text-rose-600 mt-1">{resumen.kpis.itemsQuitados}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {resumen.kpis.sinTratamientoOral > 0 ? `+ ${resumen.kpis.sinTratamientoOral} «Sin tratamiento oral»` : 'Todos con motivo clínico'}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                  <p className="text-[11px] font-bold uppercase text-slate-400">Médicos evaluados</p>
                  <p className="text-2xl font-extrabold text-indigo-700 mt-1">{resumen.kpis.medicosEvaluados}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Clasificados en Q1 – Q4</p>
                </div>
              </div>

              {/* Cuartiles estadísticos Q1-Q4 */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-sm font-bold text-slate-800">
                    Distribución por Cuartiles (Q1 = 25% que más quita → Q4 = mayor cumplimiento)
                  </h2>
                  {cuartilFiltro && (
                    <button
                      type="button"
                      onClick={() => setCuartilFiltro(null)}
                      className="text-xs font-semibold text-indigo-700 hover:underline"
                    >
                      Ver todos los cuartiles
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {resumen.cuartiles.map((c) => {
                    const meta = CUARTIL_META[c.cuartil];
                    const activo = cuartilFiltro === c.cuartil;
                    return (
                      <button
                        key={c.cuartil}
                        type="button"
                        onClick={() => setCuartilFiltro(activo ? null : c.cuartil)}
                        className={`text-left rounded-2xl border p-4 transition-all ${activo ? meta.active : meta.card}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-extrabold px-2 py-0.5 rounded-full border ${meta.badge}`}>
                            {c.cuartil}
                          </span>
                          <span className="text-xs font-bold text-slate-600">{c.medicos} médico(s)</span>
                        </div>
                        <p className="text-xs font-bold text-slate-800 mt-2">{meta.sub}</p>
                        <div className="mt-2 pt-2 border-t border-black/5 flex items-center justify-between text-xs">
                          <span className="text-slate-600">Quites: <b>{c.totalQuites}</b></span>
                          <span className="text-slate-600">Cumpl.: <b>{c.cumplimientoPromedioPct}%</b></span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tabla Ranking de Médicos */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Ranking de médicos que más quitan ítems predeterminados
                    {cuartilFiltro ? ` · Filtrado por ${cuartilFiltro}` : ''}
                  </h3>
                  <span className="text-xs text-slate-400">{rankingVisible.length} médico(s)</span>
                </div>
                {rankingVisible.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-400">
                    Aún no hay recetas médicas auditadas con plantillas estándar en el rango seleccionado.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                        <tr>
                          <th className="px-4 py-2.5 text-left">#</th>
                          <th className="px-4 py-2.5 text-left">Cuartil</th>
                          <th className="px-4 py-2.5 text-left">Médico</th>
                          <th className="px-4 py-2.5 text-left">Sede(s)</th>
                          <th className="px-3 py-2.5 text-right">Recetas</th>
                          <th className="px-3 py-2.5 text-right">Predet.</th>
                          <th className="px-3 py-2.5 text-right">Quitados</th>
                          <th className="px-4 py-2.5 text-left">Cumplimiento</th>
                          <th className="px-4 py-2.5 text-left">Motivos clínicos</th>
                          <th className="px-4 py-2.5 text-right">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rankingVisible.map((m) => (
                          <tr key={m.medicoId} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-bold text-slate-400">#{m.posicion}</td>
                            <td className="px-4 py-3">
                              <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full border ${CUARTIL_META[m.cuartil].badge}`}>
                                {m.cuartil}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-bold text-slate-900">{m.medicoNombre}</td>
                            <td className="px-4 py-3 text-slate-600">{m.sedes.join(', ') || '—'}</td>
                            <td className="px-3 py-3 text-right font-semibold text-slate-700">{m.recetasEmitidas}</td>
                            <td className="px-3 py-3 text-right text-slate-500">{m.predeterminadosTotal}</td>
                            <td className="px-3 py-3 text-right">
                              <span className={`font-extrabold ${m.itemsQuitados > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                {m.itemsQuitados}
                              </span>
                              {m.sinTratamientoOral > 0 && (
                                <span className="block text-[10px] text-amber-700">+{m.sinTratamientoOral} sin oral</span>
                              )}
                            </td>
                            <td className="px-4 py-3 min-w-[140px]">
                              <div className="flex items-center gap-2">
                                <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      m.cumplimientoPct >= 85 ? 'bg-emerald-500' : m.cumplimientoPct >= 70 ? 'bg-amber-500' : 'bg-rose-500'
                                    }`}
                                    style={{ width: `${Math.min(100, m.cumplimientoPct)}%` }}
                                  />
                                </div>
                                <span className="font-bold text-slate-700 w-11 text-right">{m.cumplimientoPct}%</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-[11px] text-slate-600">
                              <span className="mr-2">Contr.: <b>{m.porCategoria.contraindicacion}</b></span>
                              <span className="mr-2">Crit.: <b>{m.porCategoria.criterio_medico}</b></span>
                              <span>Otro: <b>{m.porCategoria.otro}</b></span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setMedicoId(m.medicoId);
                                  setPage(1);
                                  setTab('quitados');
                                }}
                                className="text-indigo-700 hover:underline font-semibold"
                              >
                                Ver motivos →
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Desglose por Sede, Diagnóstico e Ítems más quitados */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Por Sede */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">Cumplimiento por Sede</h3>
                  {resumen.porSede.length === 0 ? (
                    <p className="text-xs text-slate-400">Sin datos en el período.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {resumen.porSede.map((s) => (
                        <div key={s.sedeId} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-800">{s.sedeNombre}</span>
                            <span className="text-slate-600">
                              <b className="text-rose-600">{s.itemsQuitados}</b> quitados · <b>{s.cumplimientoPct}%</b>
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${Math.min(100, s.cumplimientoPct)}%`, backgroundColor: s.color || '#2563eb' }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Por Diagnóstico */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">Quites por Diagnóstico (CIE-10)</h3>
                  {resumen.porDiagnostico.length === 0 ? (
                    <p className="text-xs text-slate-400">Sin datos en el período.</p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {resumen.porDiagnostico.map((d) => (
                        <div key={d.cie10Codigo} className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 truncate">
                              <span className="font-mono text-indigo-700 mr-1">{d.cie10Codigo}</span>
                              {d.descripcion}
                            </span>
                            <span className="shrink-0 font-extrabold text-rose-600">{d.itemsQuitados}</span>
                          </div>
                          {d.topItemQuitado && (
                            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                              Más quitado: <b>{d.topItemQuitado}</b> ({d.topItemVeces})
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Top ítems quitados */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">Ítems Predeterminados más Quitados</h3>
                  {resumen.topItemsQuitados.length === 0 ? (
                    <p className="text-xs text-slate-400">Sin ítems quitados en el período.</p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {resumen.topItemsQuitados.map((it) => (
                        <div key={`${it.cie10Codigo}-${it.itemNombre}`} className="flex items-center justify-between gap-2 text-xs border-b border-slate-100 pb-2 last:border-0">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 truncate">{it.itemNombre}</p>
                            <p className="text-[10px] text-slate-500">
                              {it.cie10Codigo} · Contr. {it.contraindicacion} · Crit. {it.criterio_medico} · Otro {it.otro}
                            </p>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-extrabold">
                            {it.veces}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══════════════ TAB 2: DETALLE DE ÍTEMS QUITADOS ═══════════════ */}
      {tab === 'quitados' && (
        <div className="p-6 max-w-7xl w-full mx-auto space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Registro detallado de ítems quitados y justificaciones clínicas
              </h2>
              <span className="text-xs text-slate-500">
                {quitados?.total ?? 0} registro(s)
              </span>
            </div>

            {cargandoQuitados ? (
              <div className="p-10 text-center text-xs text-slate-400">Cargando registros…</div>
            ) : !quitados || quitados.items.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                No hay ítems quitados registrados con los filtros actuales.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-2.5 text-left">Fecha / Hora</th>
                      <th className="px-3 py-2.5 text-left">Médico / Sede</th>
                      <th className="px-3 py-2.5 text-left">Paciente / HC</th>
                      <th className="px-3 py-2.5 text-left">Diagnóstico / Ítem</th>
                      <th className="px-3 py-2.5 text-left">Motivo clínico</th>
                      <th className="px-3 py-2.5 text-right">Receta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {quitados.items.map((it) => (
                      <tr key={it.id} className="hover:bg-slate-50/70 align-top">
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                          {formatoFechaHoraLima(it.creadoEn)}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-bold text-slate-900">{it.medicoNombre}</p>
                          <p className="text-[11px] text-slate-500">{it.sedeNombre}</p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-slate-800">{it.pacienteNombre}</p>
                          <p className="text-[11px] text-slate-500 font-mono">HC #{it.historiaClinicaNumero}</p>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-mono font-bold text-indigo-700">{it.diagnosticoCie10Codigo}</span>
                            {it.plantillaVersion && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">v{it.plantillaVersion}</span>
                            )}
                            {it.tipoEvento === 'SIN_TRATAMIENTO_ORAL' && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">Sin oral</span>
                            )}
                          </div>
                          <p className="font-bold text-rose-700 mt-0.5">{it.itemNombre}</p>
                        </td>
                        <td className="px-3 py-3 max-w-md">
                          <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 mb-1">
                            {MOTIVO_CLINICO_LABEL[it.motivoCategoria] ?? it.motivoCategoriaLabel}
                          </span>
                          <p className="text-slate-700 leading-relaxed">{it.motivoTexto}</p>
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => void verRecetaPdf(it.recetaId)}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold text-[11px]"
                          >
                            📄 N° {String(it.recetaNumero).padStart(6, '0')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {quitados && quitados.total > quitados.limit && (
              <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Página {quitados.page} de {Math.ceil(quitados.total / quitados.limit)}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 rounded-lg border border-slate-200 disabled:opacity-40"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    disabled={page * quitados.limit >= quitados.total}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1 rounded-lg border border-slate-200 disabled:opacity-40"
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════ TAB 3: PLANTILLAS ESTÁNDAR Y VERSIONES ═══════════════ */}
      {tab === 'plantillas' && (
        <div className="p-6 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Lista izquierda de diagnósticos */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden max-h-[calc(100vh-200px)]">
            <div className="p-3 border-b border-slate-100 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Diagnósticos con plantilla ({plantillasFiltradas.length})
              </p>
              <input
                value={filtroPlantilla}
                onChange={(e) => setFiltroPlantilla(e.target.value)}
                placeholder="Buscar CIE-10, patología o PEND…"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs outline-none focus:border-indigo-500"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {cargandoPlantillas && (
                <div className="p-6 text-center text-xs text-slate-400">Cargando plantillas…</div>
              )}
              {plantillasFiltradas.map((p) => {
                const activo = p.codigo === codigoActivo;
                return (
                  <button
                    key={p.codigo}
                    type="button"
                    onClick={() => { setDxSel(p.codigo); setVerVersiones(false); }}
                    className={`w-full text-left px-4 py-3 transition-colors border-l-4 ${
                      activo ? 'bg-indigo-50/80 border-indigo-600' : 'border-transparent hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-extrabold text-indigo-700">{p.codigo}</span>
                      <div className="flex items-center gap-1">
                        {p.versionActual > 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            v{p.versionActual}
                          </span>
                        )}
                        {p.pendientes.length > 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                            {p.pendientes.length} PEND
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs font-bold text-slate-900 mt-0.5 line-clamp-1">{p.descripcion}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {p.predeterminados} predet. · {p.elegirUnoGrupos} grupo(s) elegir 1 · {p.condicionales} cond.
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detalle derecha de plantilla seleccionada */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden max-h-[calc(100vh-200px)]">
            {!plantillaActiva ? (
              <div className="p-10 text-center text-xs text-slate-400">Selecciona un diagnóstico para ver su plantilla.</div>
            ) : (
              <>
                <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-indigo-700">{plantillaActiva.codigo}</span>
                      <h3 className="text-sm font-bold text-slate-900">{plantillaActiva.descripcion}</h3>
                      {plantillaActiva.versionActual > 0 && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                          Versión v{plantillaActiva.versionActual}
                        </span>
                      )}
                    </div>
                    {plantillaActiva.ultimoAutor && (
                      <p className="text-[11px] text-slate-500 mt-1">
                        Último cambio por <b>{plantillaActiva.ultimoAutor}</b>
                        {plantillaActiva.ultimaActualizacion ? ` el ${formatoFechaHoraLima(plantillaActiva.ultimaActualizacion)}` : ''}
                        {plantillaActiva.ultimoResumen ? ` — ${plantillaActiva.ultimoResumen}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setVerVersiones((v) => !v)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                        verVersiones
                          ? 'bg-slate-800 text-white border-slate-800'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      🕒 Historial ({plantillaActiva.versionActual})
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditandoPlantilla(true)}
                      className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm"
                    >
                      ✏️ Editar plantilla
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {verVersiones ? (
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Historial de versiones</h4>
                      {cargandoVersiones ? (
                        <p className="text-xs text-slate-400">Cargando versiones…</p>
                      ) : versiones.length === 0 ? (
                        <p className="text-xs text-slate-400">Sin versiones registradas todavía.</p>
                      ) : (
                        versiones.map((v) => (
                          <div key={v.id} className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-indigo-700">Versión v{v.version}</span>
                              <span className="text-[11px] text-slate-500">{formatoFechaHoraLima(v.creadoEn)}</span>
                            </div>
                            <p className="text-xs font-semibold text-slate-800">{v.resumenCambio}</p>
                            <p className="text-[11px] text-slate-500">
                              Autor: <b>{v.creadoEtiqueta}</b> · {Array.isArray(v.snapshotItems) ? v.snapshotItems.length : 0} ítem(s) vigentes en esa versión
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  ) : cargandoItemsPlantilla ? (
                    <p className="text-xs text-slate-400">Cargando ítems de plantilla…</p>
                  ) : itemsPlantilla.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      Este diagnóstico aún no tiene ítems cargados. Usa «Editar plantilla» para crear los primeros.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                      {itemsPlantilla.map((t) => (
                        <div key={t.id} className="p-3.5 bg-white hover:bg-slate-50/60 flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900">{t.tratamiento}</span>
                              {t.marca && <span className="text-[11px] text-slate-500">({t.marca})</span>}
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                t.regla === 'PREDETERMINADO'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : t.regla === 'ELEGIR_UNO'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : t.regla === 'OPCIONAL_ELEGIR_UNO'
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}>
                                {REGLA_PLANTILLA_LABEL[t.regla ?? 'CONDICIONAL']}
                                {t.grupoSeleccion ? ` · ${t.grupoSeleccion}${t.grupoEtiqueta ? ` (${t.grupoEtiqueta})` : ''}` : ''}
                              </span>
                              {t.formaFarmaceutica && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                  {t.formaFarmaceutica}
                                </span>
                              )}
                              {t.pendienteCodigo && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                                  {t.pendienteCodigo}
                                </span>
                              )}
                            </div>
                            {t.indicaciones && (
                              <p className="text-[11px] text-slate-600 leading-relaxed">{t.indicaciones}</p>
                            )}
                            {t.pendienteCodigo && t.pendienteNota && (
                              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                                <b>Pendiente ({t.pendienteCodigo}):</b> {t.pendienteNota}
                              </p>
                            )}
                          </div>
                          {t.pendienteCodigo && (
                            <button
                              type="button"
                              disabled={resolverPendMut.isPending}
                              onClick={() => resolverPendMut.mutate(t)}
                              className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold"
                              title="Quitar etiqueta de pendiente y guardar nueva versión"
                            >
                              ✓ Resolver {t.pendienteCodigo}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {editandoPlantilla && plantillaActiva && createPortal(
            <TratamientosDiagnosticoDialog
              codigo={plantillaActiva.codigo}
              descripcion={plantillaActiva.descripcion}
              onClose={() => setEditandoPlantilla(false)}
            />,
            document.body,
          )}
        </div>
      )}
    </div>
  );
}
