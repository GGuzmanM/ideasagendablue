// Plantilla estándar / tratamientos habituales del diagnóstico elegido en la receta:
// - En RECETA_MEDICA: interfaz clínica limpia y compacta con grupos «Elegir uno» en tarjetas
//   estilizadas, indicador discreto de «Predeterminados» precargados y condicionales en lista rápida.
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
  const [condAbierto, setCondAbierto] = useState(false);
  const gestiona = usePuedeGestionarTratamientosDx();
  const [gestionando, setGestionando] = useState(false);
  useEffect(() => { setSel(new Set()); setQ(''); setCondAbierto(false); }, [codigo]);

  const tienePlantillaEstandar = esReceta && tratamientos.some(
    (t) => t.regla === 'PREDETERMINADO' || t.regla === 'ELEGIR_UNO' || t.regla === 'OPCIONAL_ELEGIR_UNO',
  );

  const predeterminados = useMemo(
    () => (tienePlantillaEstandar ? tratamientos.filter((t) => t.regla === 'PREDETERMINADO') : []),
    [tienePlantillaEstandar, tratamientos],
  );

  // Agrupar ELEGIR_UNO y OPCIONAL_ELEGIR_UNO por clave de grupo (G1, G2, G3…) — todos excluyentes A o B, opcionales
  const gruposSeleccion = useMemo(() => {
    if (!tienePlantillaEstandar) return [];
    const map = new Map<string, { grupo: string; etiqueta: string; opciones: TratamientoDiagnostico[] }>();
    for (const t of tratamientos) {
      if (t.regla !== 'ELEGIR_UNO' && t.regla !== 'OPCIONAL_ELEGIR_UNO') continue;
      if (t.esVarianteSinTratamiento) continue;
      const g = t.grupoSeleccion || 'G1';
      let entry = map.get(g);
      if (!entry) {
        entry = { grupo: g, etiqueta: t.grupoEtiqueta || g, opciones: [] };
        map.set(g, entry);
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
      <div className="flex items-center gap-2 px-4 py-2.5 bg-slate-50/70 border-b border-slate-100">
        <button type="button" onClick={() => setAbierto(!abierto)} className="flex-1 min-w-0 flex items-center gap-2 text-left">
          <span className="material-symbols-outlined text-[#0044ab] text-[18px]">fact_check</span>
          <span className="font-semibold text-slate-800 text-[13px] truncate">
            {tienePlantillaEstandar ? 'Plantilla estándar' : 'Tratamientos habituales'} · <span className="text-[#0044ab] font-bold">{codigo}</span>{' '}
            <span className="font-normal text-slate-500">{descripcion}</span>
          </span>
          <div className="hidden sm:flex items-center gap-1.5 ml-auto shrink-0">
            {tienePlantillaEstandar && predeterminados.length > 0 && (
              <span
                title="Estos ítems ya fueron precargados abajo en la receta; quitar cualquiera exige motivo clínico."
                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded-full px-2 py-0.5"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {predeterminados.length} precargados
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
          {/* Grupos «Elegir uno» (A o B, opcionales): selector limpio con tarjetas minimalistas */}
          {gruposSeleccion.length > 0 && (
            <div className="px-4 py-3 space-y-3.5">
              {gruposSeleccion.map((grp) => {
                const clave = `${codigo}::${grp.grupo}`;
                const elegidoId = grupoElegido[clave];
                const columnas = grp.opciones.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2';

                return (
                  <div
                    key={grp.grupo}
                    className="space-y-2"
                    data-testid={`grupo-elegir-${codigo}-${grp.grupo}`}
                  >
                    {/* Etiqueta del grupo discreta y elegante */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[10px] font-bold tracking-wider uppercase text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                          {grp.grupo}
                        </span>
                        <span className="text-xs font-semibold text-slate-800 truncate">{grp.etiqueta}</span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {elegidoId ? (
                          <>
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                              <span className="material-symbols-outlined text-[14px]" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                              Seleccionado
                            </span>
                            {onLimpiarGrupoOpcional && (
                              <button
                                type="button"
                                onClick={() => onLimpiarGrupoOpcional(codigo, grp.grupo)}
                                className="text-[11px] font-medium text-slate-400 hover:text-rose-600 transition-colors"
                              >
                                Quitar
                              </button>
                            )}
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">Elegir uno (opcional)</span>
                        )}
                      </div>
                    </div>

                    {/* Opciones estilizadas tipo segmented-cards (clic de nuevo desmarca) */}
                    <div className={`grid grid-cols-1 ${columnas} gap-2`}>
                      {grp.opciones.map((op) => {
                        const activo = elegidoId === op.id;
                        const ok = permitido(op);
                        const resumenLinea = lineaPosologia({
                          tipo: op.tipo,
                          formaFarmaceutica: op.formaFarmaceutica ?? op.medicamento?.formaFarmaceutica,
                          dosis: op.dosis,
                          via: op.via ?? op.medicamento?.viaAdministracion,
                          frecuencia: op.frecuencia,
                          duracion: op.duracion,
                        }) || op.indicaciones || '';

                        return (
                          <button
                            key={op.id}
                            type="button"
                            disabled={!ok}
                            onClick={() => onSeleccionarGrupo?.(op)}
                            title={op.indicaciones ?? op.tratamiento}
                            className={`group relative text-left rounded-xl px-3 py-2.5 transition-all duration-150 flex items-start gap-2.5 border ${
                              activo
                                ? 'border-[#0044ab] bg-[#0044ab]/[0.05] shadow-[0_0_0_1px_rgba(0,68,171,0.18)]'
                                : 'border-slate-200/80 bg-slate-50/40 hover:border-[#0044ab]/40 hover:bg-white'
                            } ${!ok ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'}`}
                          >
                            <span
                              className={`material-symbols-outlined text-[18px] mt-0.5 shrink-0 transition-colors ${
                                activo ? 'text-[#0044ab]' : 'text-slate-300 group-hover:text-slate-400'
                              }`}
                              style={activo ? { fontVariationSettings: "'FILL' 1" } : undefined}
                            >
                              {activo ? 'check_circle' : 'radio_button_unchecked'}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`text-[12.5px] font-semibold leading-tight ${
                                  activo ? 'text-[#003380]' : 'text-slate-800'
                                }`}>
                                  {op.tratamiento}
                                </span>
                                {op.marca && (
                                  <span className="text-[11px] font-normal text-slate-400">
                                    {op.marca}
                                  </span>
                                )}
                              </div>
                              {resumenLinea && (
                                <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                                  {resumenLinea}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Condicionales: en Receta Médica van como sección desplegable/compacta para no saturar */}
          {tablaBase.length > 0 && (
            <div className="px-4 py-2.5 bg-slate-50/40">
              {tienePlantillaEstandar ? (
                <>
                  <button
                    type="button"
                    onClick={() => setCondAbierto((v) => !v)}
                    className="w-full flex items-center justify-between py-1 text-left group"
                  >
                    <span className="text-xs font-semibold text-slate-600 group-hover:text-slate-900 flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-slate-400">add_circle_outline</span>
                      Opcionales / condicionales del diagnóstico
                      <span className="text-[11px] font-semibold text-slate-400">({tablaBase.length})</span>
                    </span>
                    <span className="text-[11px] font-medium text-[#0044ab] flex items-center gap-0.5">
                      {condAbierto ? 'Ocultar' : 'Mostrar'}
                      <span className="material-symbols-outlined text-[16px]">{condAbierto ? 'expand_less' : 'expand_more'}</span>
                    </span>
                  </button>

                  {condAbierto && (
                    <div className="mt-2 space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {visibles.map((t) => {
                          const ok = permitido(t);
                          const marcado = sel.has(t.id);
                          return (
                            <button
                              key={t.id}
                              type="button"
                              disabled={!ok}
                              onClick={() => ok && alternar(t.id)}
                              title={t.indicaciones ?? t.aplicacion ?? t.tratamiento}
                              data-testid={`tratamiento-dx-${t.id}`}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs transition-all ${
                                marcado
                                  ? 'border-[#0044ab] bg-[#0044ab] text-white font-semibold shadow-sm'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-[#0044ab]/40 hover:bg-slate-50 font-medium'
                              } ${!ok ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'}`}
                            >
                              <span className="material-symbols-outlined text-[15px]">
                                {marcado ? 'check' : 'add'}
                              </span>
                              <span>{t.tratamiento}</span>
                            </button>
                          );
                        })}
                      </div>
                      {sel.size > 0 && (
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button type="button" onClick={() => setSel(new Set())} className="px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-800">
                            Limpiar
                          </button>
                          <button
                            type="button"
                            onClick={agregar}
                            data-testid="agregar-tratamientos-dx"
                            className="px-3.5 py-1.5 bg-[#0044ab] hover:bg-[#00368a] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1 shadow-sm"
                          >
                            <span className="material-symbols-outlined text-[16px]">playlist_add</span>
                            Agregar a la receta ({sel.size})
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                /* Vista clásica en tabla para Indicaciones Podológicas */
                <div className="space-y-2 py-1">
                  {tablaBase.length > 8 && (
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
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
