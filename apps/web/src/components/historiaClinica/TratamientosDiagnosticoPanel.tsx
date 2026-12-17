// Tratamientos del diagnóstico elegido en la receta:
// - En RECETA_MEDICA con plantilla estándar: la plantilla como preguntas (PlantillaGuiada).
// - En INDICACIONES_PODOLOGICAS, o un diagnóstico sin plantilla estándar: la tabla clásica con checks.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TratamientoDiagnostico } from '../../api/catalogos';
import { lineaPosologia } from '../../utils/posologiaTexto';
import { estadoTratamiento, type ItemPlantilla } from '../../utils/recetaPlantilla';
import { PlantillaGuiada } from './PlantillaGuiada';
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
  items = [],
  onAlternar,
  onMarcarPredeterminados,
  abierto,
  onAbrir,
}: {
  codigo: string;
  descripcion: string;
  tratamientos: TratamientoDiagnostico[];
  cargando: boolean;
  permitido: (t: TratamientoDiagnostico) => boolean;
  onAgregar: (lista: TratamientoDiagnostico[]) => void;
  esReceta?: boolean;
  /** Lo que ya está en la receta: de ahí sale qué se ve marcado. */
  items?: ItemPlantilla[];
  onAlternar?: (t: TratamientoDiagnostico) => void;
  onMarcarPredeterminados?: () => void;
  /** Con varios diagnósticos marcados solo uno está desplegado; los demás quedan en su cabecera. */
  abierto: boolean;
  onAbrir: () => void;
}) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  // Al desplegar este se pliega el que estaba: la cabecera tocada se mantiene a la vista.
  const cabecera = useRef<HTMLDivElement>(null);
  const abiertoAntes = useRef(abierto);
  useEffect(() => {
    if (abierto && !abiertoAntes.current) cabecera.current?.scrollIntoView({ block: 'nearest' });
    abiertoAntes.current = abierto;
  }, [abierto]);
  const gestiona = usePuedeGestionarTratamientosDx();
  const [gestionando, setGestionando] = useState(false);
  useEffect(() => { setSel(new Set()); setQ(''); }, [codigo]);

  const tienePlantillaEstandar = esReceta && tratamientos.some(
    (t) => t.regla === 'PREDETERMINADO' || t.regla === 'ELEGIR_UNO' || t.regla === 'OPCIONAL_ELEGIR_UNO',
  );

  const marcados = tienePlantillaEstandar ? tratamientos.filter((t) => { const x = estadoTratamiento(t, items); return x.marcada && !x.porOtroDx; }).length : 0;

  const visibles = useMemo(() => {
    const t = norm(q.trim());
    return t ? tratamientos.filter((x) => norm(`${x.tratamiento} ${x.presentacion ?? ''} ${x.aplicacion ?? ''} ${x.indicaciones ?? ''}`).includes(t)) : tratamientos;
  }, [tratamientos, q]);

  const elegibles = visibles.filter(permitido);
  const todosMarcados = elegibles.length > 0 && elegibles.every((x) => sel.has(x.id));
  const alternar = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const alternarTodos = () => setSel((s) => { const n = new Set(s); if (todosMarcados) elegibles.forEach((x) => n.delete(x.id)); else elegibles.forEach((x) => n.add(x.id)); return n; });
  const agregar = () => { onAgregar(tratamientos.filter((x) => sel.has(x.id))); setSel(new Set()); };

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
      className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:text-[#0044ab] hover:border-[#0044ab]/30 transition-colors"
    >
      <span className="material-symbols-outlined text-[14px]">edit_note</span>Gestionar
    </button>
  );

  if (cargando) return <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-500">Cargando plantilla del diagnóstico…</div>;
  if (!tratamientos.length) {
    if (!gestiona) return null;
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 px-4 py-3 flex items-center gap-2" data-testid="tratamientos-dx-vacio">
        <span className="material-symbols-outlined text-[#0044ab] text-lg">checklist</span>
        <span className="text-xs text-slate-600 flex-1 min-w-0"><b className="text-slate-900">{codigo}</b> aún no tiene plantilla estándar.</span>
        {botonGestionar}
        {dialogo}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden" data-testid="tratamientos-dx">
      {/* Cabecera limpia unificada */}
      <div ref={cabecera} className="flex items-center gap-2 px-4 py-2.5 bg-slate-50/70 border-b border-slate-100">
        <button type="button" onClick={onAbrir} aria-expanded={abierto} data-testid={`abrir-dx-${codigo}`} className="min-h-[36px] flex-1 min-w-0 flex items-center gap-2 text-left">
          <span className="material-symbols-outlined text-[#0044ab] text-[18px]">fact_check</span>
          <span className="font-semibold text-slate-800 text-[13px] truncate">
            {tienePlantillaEstandar ? '' : 'Tratamientos habituales · '}<span className="text-[#0044ab] font-bold">{codigo}</span>{' '}
            <span className="font-normal text-slate-500">{descripcion}</span>
          </span>
          <div className="hidden sm:flex items-center gap-1.5 ml-auto shrink-0">
            {tienePlantillaEstandar && (
              <span className={`text-[11px] font-medium rounded-full px-2 py-0.5 border ${marcados ? 'text-emerald-700 bg-emerald-50 border-emerald-200/80' : 'text-slate-500 bg-white border-slate-200'}`} data-testid="plantilla-marcados">
                {marcados ? `${marcados} en la receta` : tratamientos.some((t) => estadoTratamiento(t, items).marcada) ? 'Ya va por otro diagnóstico' : 'Nada marcado'}
              </span>
            )}
          </div>
          <span className="material-symbols-outlined text-slate-400 text-[18px] shrink-0">{abierto ? 'expand_less' : 'expand_more'}</span>
        </button>
        {botonGestionar}
      </div>
      {dialogo}

      {abierto && (
        <div className="divide-y divide-slate-100">
          {tienePlantillaEstandar ? (
            <PlantillaGuiada codigo={codigo} tratamientos={tratamientos} items={items} permitido={permitido} onAlternar={(t) => onAlternar?.(t)} onMarcarPredeterminados={() => onMarcarPredeterminados?.()} />
          ) : (
            <div className="px-4 py-2.5 bg-slate-50/40">
                {/* Tabla clásica */}
                <div className="space-y-2 py-1">
                  {tratamientos.length > 8 && (
                    <input
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      placeholder="Filtrar (ej. crema, laser, itraconazol)…"
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-sm text-slate-800 outline-none focus:border-[#0044ab]"
                    />
                  )}
                  <div className="max-h-72 overflow-y-auto custom-scrollbar rounded-xl border border-slate-200 bg-white">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-slate-50 text-slate-500 z-10">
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
                              className={`border-t border-slate-100 align-top ${ok ? 'cursor-pointer hover:bg-slate-50' : 'opacity-50 cursor-not-allowed'} ${sel.has(t.id) ? 'bg-[#0044ab]/5' : ''}`}
                              title={ok ? undefined : 'De venta bajo receta: va en una Receta Médica firmada por médico'}
                            >
                              <td className="px-2 py-2 text-center"><input type="checkbox" checked={sel.has(t.id)} disabled={!ok} onChange={() => alternar(t.id)} onClick={(e) => e.stopPropagation()} /></td>
                              <td className="px-2 py-2">
                                <span className="font-semibold text-slate-800">{t.tratamiento}</span>
                                {t.medicamento && <span className="block text-[10px] text-slate-400 mt-0.5">Vademécum: {[t.medicamento.dci, t.medicamento.concentracion, t.medicamento.formaFarmaceutica].filter(Boolean).join(' ')}</span>}
                                {t.servicio && <span className="block text-[10px] text-slate-400 mt-0.5">Servicio: {t.servicio.nombre}</span>}
                              </td>
                              <td className="px-2 py-2 text-slate-500">{t.presentacion || '—'}</td>
                              <td className="px-2 py-2 text-slate-700" title={t.aplicacion ?? undefined}>
                                {(() => {
                                  const linea = lineaPosologia({ tipo: t.tipo, formaFarmaceutica: t.formaFarmaceutica ?? t.medicamento?.formaFarmaceutica, dosis: t.dosis, via: t.via ?? t.medicamento?.viaAdministracion, frecuencia: t.frecuencia, duracion: t.duracion });
                                  const extra = linea ? t.indicaciones : (t.indicaciones ?? t.aplicacion);
                                  return (
                                    <>
                                      {linea && <span className="block font-medium" data-campo="posologia-dx">{linea}</span>}
                                      {extra && <span className={`block ${linea ? 'text-slate-500 mt-0.5' : ''}`}>{extra}</span>}
                                      {!linea && !extra && '—'}
                                    </>
                                  );
                                })()}
                              </td>
                            </tr>
                          );
                        })}
                        {!visibles.length && <tr><td colSpan={4} className="px-3 py-4 text-center text-slate-400">Nada coincide con «{q}».</td></tr>}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-[11px] text-slate-500 flex-1 min-w-[200px]">La dosis, cada cuánto y por cuánto tiempo salen <b>ya llenos</b>; revísalos abajo antes de emitir.</p>
                    {sel.size > 0 && <button type="button" onClick={() => setSel(new Set())} className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:underline">Limpiar</button>}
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
            </div>
          )}
        </div>
      )}
    </div>
  );
}
