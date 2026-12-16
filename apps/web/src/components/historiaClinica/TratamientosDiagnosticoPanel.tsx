// Plantilla estándar / tratamientos habituales del diagnóstico elegido en la receta:
// - En RECETA_MEDICA: muestra grupos «Elegir uno» (obligatorios u opcionales), avisa de los
//   «Predeterminados» ya precargados y ofrece los «Condicionales» con checks.
// - En INDICACIONES_PODOLOGICAS: conserva la tabla clásica con checks.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TratamientoDiagnostico } from '../../api/catalogos';
import { lineaPosologia } from '../../utils/posologiaTexto';
import { usePuedeGestionarTratamientosDx } from '../../services/tratamientosDiagnosticoService';
import { TratamientosDiagnosticoDialog } from './TratamientosDiagnosticoDialog';

const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function TratamientosDiagnosticoPanel({
  codigo,
  descripcion,
  tratamientos,
  cargando,
  permitido,
  onAgregar,
  esReceta = false,
  grupoElegido = {},
  onSeleccionarGrupo,
  onLimpiarGrupoOpcional,
}: {
  codigo: string;
  descripcion: string;
  tratamientos: TratamientoDiagnostico[];
  cargando: boolean;
  permitido: (t: TratamientoDiagnostico) => boolean;
  onAgregar: (lista: TratamientoDiagnostico[]) => void;
  esReceta?: boolean;
  grupoElegido?: Record<string, string>;
  onSeleccionarGrupo?: (t: TratamientoDiagnostico) => void;
  onLimpiarGrupoOpcional?: (cie10Codigo: string, grupoSeleccion: string) => void;
}) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [abierto, setAbierto] = useState(true);
  const gestiona = usePuedeGestionarTratamientosDx();
  const [gestionando, setGestionando] = useState(false);
  useEffect(() => { setSel(new Set()); setQ(''); }, [codigo]);

  const tienePlantillaEstandar = esReceta && tratamientos.some(
    (t) => t.regla === 'PREDETERMINADO' || t.regla === 'ELEGIR_UNO' || t.regla === 'OPCIONAL_ELEGIR_UNO',
  );

  const predeterminados = useMemo(
    () => (tienePlantillaEstandar ? tratamientos.filter((t) => t.regla === 'PREDETERMINADO') : []),
    [tienePlantillaEstandar, tratamientos],
  );

  // Agrupar ELEGIR_UNO y OPCIONAL_ELEGIR_UNO por clave de grupo (G1, G2, G3…)
  const gruposSeleccion = useMemo(() => {
    if (!tienePlantillaEstandar) return [];
    const map = new Map<string, { grupo: string; etiqueta: string; obligatorio: boolean; opciones: TratamientoDiagnostico[] }>();
    for (const t of tratamientos) {
      if (t.regla !== 'ELEGIR_UNO' && t.regla !== 'OPCIONAL_ELEGIR_UNO') continue;
      const g = t.grupoSeleccion || 'G1';
      const obligatorio = t.regla === 'ELEGIR_UNO';
      const clave = `${obligatorio ? 'REQ' : 'OPT'}::${g}`;
      let entry = map.get(clave);
      if (!entry) {
        entry = { grupo: g, etiqueta: t.grupoEtiqueta || g, obligatorio, opciones: [] };
        map.set(clave, entry);
      }
      entry.opciones.push(t);
    }
    return [...map.values()];
  }, [tienePlantillaEstandar, tratamientos]);

  const tablaBase = useMemo(
    () => (tienePlantillaEstandar ? tratamientos.filter((t) => t.regla === 'CONDICIONAL') : tratamientos),
    [tienePlantillaEstandar, tratamientos],
  );

  const visibles = useMemo(() => {
    const t = norm(q.trim());
    return t ? tablaBase.filter((x) => norm(`${x.tratamiento} ${x.presentacion ?? ''} ${x.aplicacion ?? ''} ${x.indicaciones ?? ''}`).includes(t)) : tablaBase;
  }, [tablaBase, q]);

  const elegibles = visibles.filter(permitido);
  const todosMarcados = elegibles.length > 0 && elegibles.every((x) => sel.has(x.id));
  const alternar = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const alternarTodos = () => setSel((s) => { const n = new Set(s); if (todosMarcados) elegibles.forEach((x) => n.delete(x.id)); else elegibles.forEach((x) => n.add(x.id)); return n; });
  const agregar = () => { onAgregar(tablaBase.filter((x) => sel.has(x.id))); setSel(new Set()); };

  const dialogo = gestionando && createPortal(
    <TratamientosDiagnosticoDialog codigo={codigo} descripcion={descripcion} onClose={() => setGestionando(false)} />,
    document.body,
  );
  const botonGestionar = gestiona && (
    <button
      type="button"
      onClick={() => setGestionando(true)}
      data-accion="gestionar-tratamientos-dx"
      title="Editar plantilla estándar y reglas de este diagnóstico"
      className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-surface-container-lowest px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/5"
    >
      <span className="material-symbols-outlined text-sm">edit_note</span>Gestionar
    </button>
  );

  if (cargando) return <div className="rounded-2xl border border-outline-variant/30 p-4 text-xs text-on-surface-variant">Cargando plantilla del diagnóstico…</div>;
  if (!tratamientos.length) {
    if (!gestiona) return null;
    return (
      <div className="rounded-2xl border border-dashed border-primary/30 px-4 py-3 flex items-center gap-2" data-testid="tratamientos-dx-vacio">
        <span className="material-symbols-outlined text-primary text-lg">checklist</span>
        <span className="text-xs text-on-surface-variant flex-1 min-w-0"><b className="text-primary">{codigo}</b> aún no tiene plantilla estándar.</span>
        {botonGestionar}
        {dialogo}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-primary/25 bg-primary/[0.02] overflow-hidden" data-testid="tratamientos-dx">
      <div className="flex items-center gap-2 pr-3 hover:bg-primary/5 transition-colors">
        <button type="button" onClick={() => setAbierto(!abierto)} className="flex-1 min-w-0 flex items-center gap-2 pl-4 py-3 text-left">
          <span className="material-symbols-outlined text-primary text-lg">checklist</span>
          <span className="font-semibold text-on-surface text-sm flex-1 min-w-0 truncate">
            {tienePlantillaEstandar ? 'Plantilla estándar' : 'Tratamientos habituales'} · <b className="text-primary">{codigo}</b> {descripcion}
          </span>
          <span className="text-[11px] font-bold text-on-surface-variant bg-surface-container border border-outline-variant/30 rounded-full px-2 py-0.5">{tratamientos.length}</span>
          <span className="material-symbols-outlined text-on-surface-variant">{abierto ? 'expand_less' : 'expand_more'}</span>
        </button>
        {botonGestionar}
      </div>
      {dialogo}
      {abierto && (
        <div className="px-4 pb-4 space-y-3">
          {/* Aviso de predeterminados precargados */}
          {tienePlantillaEstandar && predeterminados.length > 0 && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900 flex items-center gap-2">
              <span className="material-symbols-outlined text-base text-emerald-700">auto_awesome</span>
              <span>
                Se precargaron <b>{predeterminados.length} ítem(s) predeterminados</b> abajo en la receta. Quitar cualquiera exigirá justificación clínica (mín. 20 caracteres).
              </span>
            </div>
          )}

          {/* Grupos «Elegir uno» (obligatorios y opcionales) */}
          {gruposSeleccion.map((grp) => {
            const clave = `${codigo}::${grp.grupo}`;
            const elegidoId = grupoElegido[clave];
            const falta = grp.obligatorio && !elegidoId;
            return (
              <div
                key={`${grp.grupo}-${grp.obligatorio ? 'req' : 'opt'}`}
                className={`rounded-xl border p-3 space-y-2 ${
                  falta
                    ? 'border-amber-400 bg-amber-50/70'
                    : 'border-indigo-200 bg-white'
                }`}
                data-testid={`grupo-elegir-${codigo}-${grp.grupo}`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                      grp.obligatorio
                        ? falta
                          ? 'bg-amber-500 text-white'
                          : 'bg-emerald-600 text-white'
                        : 'bg-sky-100 text-sky-800'
                    }`}>
                      {grp.obligatorio ? (falta ? `${grp.grupo} · Obligatorio elegir` : `${grp.grupo} · Elegido`) : `${grp.grupo} · Opcional elegir uno`}
                    </span>
                    <span className="text-xs font-bold text-slate-800">{grp.etiqueta}</span>
                  </div>
                  {!grp.obligatorio && elegidoId && onLimpiarGrupoOpcional && (
                    <button
                      type="button"
                      onClick={() => onLimpiarGrupoOpcional(codigo, grp.grupo)}
                      className="text-[11px] font-semibold text-slate-500 hover:text-rose-600"
                    >
                      Quitar selección
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {grp.opciones.map((op) => {
                    const activo = elegidoId === op.id;
                    const ok = permitido(op);
                    return (
                      <button
                        key={op.id}
                        type="button"
                        disabled={!ok}
                        onClick={() => onSeleccionarGrupo?.(op)}
                        className={`text-left rounded-xl border px-3 py-2 transition-all flex items-start gap-2 ${
                          activo
                            ? 'border-indigo-600 bg-indigo-50/90 ring-1 ring-indigo-500'
                            : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50'
                        } ${!ok ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        <span className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          activo ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'
                        }`}>
                          {activo && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900">{op.tratamiento}</span>
                            {op.marca && <span className="text-[10px] text-slate-500">({op.marca})</span>}
                            {op.pendienteCodigo && (
                              <span
                                title={op.pendienteNota ?? 'Decisión clínica abierta'}
                                className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300"
                              >
                                {op.pendienteCodigo}
                              </span>
                            )}
                            {op.requiereMotivoAlElegir && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                                Exige motivo clínico
                              </span>
                            )}
                          </div>
                          {op.indicaciones && (
                            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{op.indicaciones}</p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Tabla de ítems condicionales (o todos en Indicaciones Podológicas) */}
          {tablaBase.length > 0 && (
            <div className="space-y-2">
              {tienePlantillaEstandar && (
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Condicionales (agregar según el caso)
                </p>
              )}
              {tablaBase.length > 8 && (
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Filtrar (ej. crema, laser, itraconazol)…"
                  className="w-full bg-surface-container-low border border-outline-variant rounded-lg px-3 py-1.5 text-sm text-on-surface outline-none focus:border-primary"
                />
              )}
              <div className="max-h-72 overflow-y-auto custom-scrollbar rounded-xl border border-outline-variant/30 bg-surface-container-lowest">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-surface-container text-on-surface-variant z-10">
                    <tr>
                      <th className="w-9 px-2 py-2 text-center"><input type="checkbox" checked={todosMarcados} onChange={alternarTodos} disabled={!elegibles.length} aria-label="Marcar todos" /></th>
                      <th className="px-2 py-2 text-left font-semibold">Tratamiento</th>
                      <th className="px-2 py-2 text-left font-semibold w-[22%]">Presentación</th>
                      <th className="px-2 py-2 text-left font-semibold w-[38%]">Cómo usarlo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((t) => {
                      const ok = permitido(t);
                      return (
                        <tr
                          key={t.id}
                          onClick={() => ok && alternar(t.id)}
                          data-testid={`tratamiento-dx-${t.id}`}
                          className={`border-t border-outline-variant/15 align-top ${ok ? 'cursor-pointer hover:bg-primary/5' : 'opacity-50 cursor-not-allowed'} ${sel.has(t.id) ? 'bg-primary/10' : ''}`}
                          title={ok ? undefined : 'De venta bajo receta: va en una Receta Médica firmada por médico'}
                        >
                          <td className="px-2 py-2 text-center"><input type="checkbox" checked={sel.has(t.id)} disabled={!ok} onChange={() => alternar(t.id)} onClick={(e) => e.stopPropagation()} /></td>
                          <td className="px-2 py-2">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="font-semibold text-on-surface">{t.tratamiento}</span>
                              {t.pendienteCodigo && (
                                <span
                                  title={t.pendienteNota ?? 'Decisión abierta'}
                                  className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300"
                                >
                                  {t.pendienteCodigo}
                                </span>
                              )}
                            </div>
                            {t.medicamento && <span className="block text-[10px] text-on-surface-variant mt-0.5">Vademécum: {[t.medicamento.dci, t.medicamento.concentracion, t.medicamento.formaFarmaceutica].filter(Boolean).join(' ')}</span>}
                            {t.servicio && <span className="block text-[10px] text-on-surface-variant mt-0.5">Servicio: {t.servicio.nombre}</span>}
                          </td>
                          <td className="px-2 py-2 text-on-surface-variant">{t.presentacion || '—'}</td>
                          <td className="px-2 py-2 text-on-surface" title={t.aplicacion ?? undefined}>
                            {(() => {
                              const linea = lineaPosologia({ tipo: t.tipo, formaFarmaceutica: t.formaFarmaceutica ?? t.medicamento?.formaFarmaceutica, dosis: t.dosis, via: t.via ?? t.medicamento?.viaAdministracion, frecuencia: t.frecuencia, duracion: t.duracion });
                              const extra = linea ? t.indicaciones : (t.indicaciones ?? t.aplicacion);
                              return (
                                <>
                                  {linea && <span className="block font-medium" data-campo="posologia-dx">{linea}</span>}
                                  {extra && <span className={`block ${linea ? 'text-on-surface-variant mt-0.5' : ''}`}>{extra}</span>}
                                  {!linea && !extra && '—'}
                                </>
                              );
                            })()}
                          </td>
                        </tr>
                      );
                    })}
                    {!visibles.length && <tr><td colSpan={4} className="px-3 py-4 text-center text-on-surface-variant">Nada coincide con «{q}».</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-[11px] text-on-surface-variant flex-1 min-w-[200px]">La dosis, cada cuánto y por cuánto tiempo salen <b>ya llenos</b>; el médico los revisa y ajusta abajo antes de emitir.</p>
                {sel.size > 0 && <button type="button" onClick={() => setSel(new Set())} className="px-3 py-1.5 text-xs font-semibold text-on-surface-variant hover:underline">Limpiar</button>}
                <button
                  type="button"
                  onClick={agregar}
                  disabled={!sel.size}
                  data-testid="agregar-tratamientos-dx"
                  className="px-4 py-2 bg-primary text-on-primary rounded-lg text-xs font-bold disabled:opacity-40 flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-base">playlist_add</span>Agregar seleccionados{sel.size ? ` (${sel.size})` : ''}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
