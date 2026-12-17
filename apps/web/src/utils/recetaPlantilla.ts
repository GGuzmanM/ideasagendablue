/**
 * Receta médica · reglas PURAS de las plantillas por diagnóstico (17-dic-2026, pedido de los médicos). Sin React ni red:
 * las prueba `apps/api/__tests__/receta-plantilla.test.ts`.
 *  · Solo lo MARCADO va a la receta; marcar y desmarcar es un clic, sin motivo obligatorio.
 *  · Un mismo producto no se repite entre diagnósticos (profilaxis, clorhexidina, Kit Dr. Blue…): queda donde entró primero.
 *  · Uña encarnada: con ortonixia no va nada más; con matricectomía, solo antibiótico y analgésico.
 *  · Las notas internas de la plantilla («Posología a definir por el médico») nunca se imprimen.
 */
export interface TratamientoPlantilla {
  id: string;
  cie10Codigo: string;
  tratamiento: string;
  regla: string;
  grupoSeleccion: string | null;
  grupoEtiqueta: string | null;
  formaFarmaceutica: string | null;
  indicaciones: string | null;
  aplicacion?: string | null;
  dosis: string | null;
  frecuencia: string | null;
  duracion: string | null;
  medicamento: { id: string; formaFarmaceutica: string | null; posologiaSugerida?: string | null } | null;
}
export interface ItemPlantilla {
  key: string;
  nombre?: string | null;
  medicamentoId?: string | null;
  formaFarmaceutica?: string | null;
  diagnosticoCie10Codigo?: string | null;
  tratamientoDiagnosticoId?: string | null;
  grupoClave?: string | null;
}
export interface ExtrasItem { esPredeterminado: boolean; grupoClave: string | null }
export interface ContextoPlantilla<T extends TratamientoPlantilla, I extends ItemPlantilla> {
  /** Plantilla de cada diagnóstico ya consultado. */
  plantillas: Record<string, T[]>;
  /** Diagnósticos cuya plantilla eligió el médico (y no borró con el basurero). */
  cargadas: readonly string[];
  permitido: (t: T) => boolean;
  construir: (t: T, dx: string, extras: ExtrasItem) => I;
}

const norm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// ─── ¿Es el mismo producto? ──────────────────────────────────────────────────
/** Fármaco del vademécum: id + forma. Lo demás: el nombre sin paréntesis, sin lo que sigue a «:», sin «mensual» ni plurales. */
function clave(medicamentoId: string | null | undefined, forma: string | null | undefined, nombre: string | null | undefined): string {
  if (medicamentoId) return `m:${medicamentoId}|${norm(forma)}`;
  const n = norm(nombre).replace(/\([^)]*\)/g, ' ').split(':')[0]!.replace(/\bmensual\b/g, ' ')
    .split(/\s+/).filter(Boolean).map((p) => p.replace(/s$/, '')).join(' ');
  return `n:${n}`;
}
export const claveItem = (i: ItemPlantilla) => clave(i.medicamentoId, i.formaFarmaceutica, i.nombre);
export const claveTratamiento = (t: TratamientoPlantilla) => clave(t.medicamento?.id, t.formaFarmaceutica ?? t.medicamento?.formaFarmaceutica, t.tratamiento);

/** El ítem de la receta que ya cubre este tratamiento (en el mismo diagnóstico o en otro). */
export function itemQueCubre<I extends ItemPlantilla>(t: TratamientoPlantilla, items: readonly I[]): I | undefined {
  const c = claveTratamiento(t);
  return items.find((i) => i.tratamientoDiagnosticoId === t.id) ?? items.find((i) => claveItem(i) === c);
}

/** El mismo producto, en el MISMO diagnóstico, pero de otra fila de la plantilla (otra indicación): se cambia una por otra. */
const esOtraVariante = (ya: ItemPlantilla, t: TratamientoPlantilla) =>
  (ya.diagnosticoCie10Codigo || null) === t.cie10Codigo && !!ya.tratamientoDiagnosticoId && ya.tratamientoDiagnosticoId !== t.id;

/** Cómo se ve en la lista: marcado o no, y por qué diagnóstico si ya va por otro. */
export function estadoTratamiento(t: TratamientoPlantilla, items: readonly ItemPlantilla[]): { marcada: boolean; porOtroDx: string | null } {
  const ya = itemQueCubre(t, items);
  if (!ya || esOtraVariante(ya, t)) return { marcada: false, porOtroDx: null };
  const dx = ya.diagnosticoCie10Codigo || null;
  return { marcada: true, porOtroDx: dx === t.cie10Codigo ? null : dx ?? 'otro ítem sin diagnóstico' };
}

// ─── Grupos «elegir uno» y procedimiento de uña encarnada ────────────────────
export const esDeGrupo = (t: TratamientoPlantilla) => t.regla === 'ELEGIR_UNO' || t.regla === 'OPCIONAL_ELEGIR_UNO';
export const claveGrupo = (t: TratamientoPlantilla) => `${t.cie10Codigo}::${t.grupoSeleccion || 'G1'}`;

type Alcance = 'todo' | 'solo_pastillas' | 'solo';
const esProcedimiento = (t: TratamientoPlantilla) => t.cie10Codigo === 'L60.0' && esDeGrupo(t) && norm(t.grupoEtiqueta) === 'procedimiento';
export function alcanceProcedimiento(t: TratamientoPlantilla | null): Alcance {
  if (!t || !esProcedimiento(t)) return 'todo';
  const n = norm(t.tratamiento);
  if (/ortonixia|onyfix|onifix/.test(n)) return 'solo';
  if (/matricectom/.test(n)) return 'solo_pastillas';
  return 'todo';
}
export function procedimientoElegido<T extends TratamientoPlantilla>(plantilla: readonly T[], items: readonly ItemPlantilla[]): T | null {
  return plantilla.find((t) => esProcedimiento(t) && items.some((i) => i.tratamientoDiagnosticoId === t.id)) ?? null;
}
/** ¿Este tratamiento va con el procedimiento elegido? (Si no va, se desmarca solo; el médico puede volver a marcarlo.) */
export function vaConProcedimiento(t: TratamientoPlantilla, proc: TratamientoPlantilla | null): boolean {
  const alcance = alcanceProcedimiento(proc);
  if (alcance === 'todo' || esProcedimiento(t)) return true;
  if (alcance === 'solo') return false;
  return t.regla !== 'PREDETERMINADO';
}

/**
 * ¿Es un procedimiento de consultorio (matricectomía, ortonixia, retiro de lámina, extracción de núcleo, infiltración…)?
 * No se ofrece en la receta (pedido del dueño): se registra en «Registrar procedimiento» de la historia.
 */
export function esProcedimientoClinico(t: Pick<TratamientoPlantilla, 'tratamiento' | 'grupoEtiqueta'> & { tipo: string }): boolean {
  return t.tipo === 'SERVICIO' && (norm(t.grupoEtiqueta) === 'procedimiento'
    || /matricectom|ortonixia|onyfix|retiro|extraccion|cauterizacion|infiltracion/.test(norm(t.tratamiento)));
}

/** Predeterminados que corresponden a este diagnóstico (según el procedimiento elegido). */
export function predeterminadosDe<T extends TratamientoPlantilla>(plantilla: readonly T[], items: readonly ItemPlantilla[], permitido: (t: T) => boolean): T[] {
  const proc = procedimientoElegido(plantilla, items);
  return plantilla.filter((t) => t.regla === 'PREDETERMINADO' && permitido(t) && vaConProcedimiento(t, proc));
}

// ─── Cambios sobre la lista de ítems ─────────────────────────────────────────
/** Agrega los predeterminados que falten, sin repetir un producto que ya esté. `cubiertos` = los que ya estaban por OTRO diagnóstico. */
export function agregarPredeterminados<T extends TratamientoPlantilla, I extends ItemPlantilla>(
  items: readonly I[], dx: string, ctx: ContextoPlantilla<T, I>, solo?: (t: T) => boolean,
): { items: I[]; cubiertos: string[] } {
  const out = [...items];
  const cubiertos: string[] = [];
  for (const t of predeterminadosDe(ctx.plantillas[dx] ?? [], items, ctx.permitido)) {
    if (solo && !solo(t)) continue;
    const ya = itemQueCubre(t, out);
    if (!ya) out.push(ctx.construir(t, dx, { esPredeterminado: true, grupoClave: null }));
    else if (ya.diagnosticoCie10Codigo !== dx) cubiertos.push(t.tratamiento);
  }
  return { items: out, cubiertos };
}

/** Quita ítems que un diagnóstico compartía: si OTRO diagnóstico elegido también los traía, pasan a quedar bajo ese. */
function quitarCompartidos<T extends TratamientoPlantilla, I extends ItemPlantilla>(
  items: readonly I[], fuera: (i: I) => boolean, dxOrigen: string | null, ctx: ContextoPlantilla<T, I>,
): I[] {
  const claves = new Set(items.filter(fuera).map(claveItem));
  let out = items.filter((i) => !fuera(i));
  for (const dx of ctx.cargadas) {
    if (dx !== dxOrigen) out = agregarPredeterminados(out, dx, ctx, (t) => claves.has(claveTratamiento(t))).items;
  }
  return out;
}

/** Basurero del diagnóstico: quita de una vez todo lo suyo (`null` = «Sin diagnóstico»). */
export function quitarDiagnostico<T extends TratamientoPlantilla, I extends ItemPlantilla>(items: readonly I[], dx: string | null, ctx: ContextoPlantilla<T, I>): I[] {
  return quitarCompartidos(items, (i) => (i.diagnosticoCie10Codigo || null) === dx, dx, ctx);
}

export type ResultadoMarcar<I> =
  | { tipo: 'agregado' | 'quitado'; items: I[] }
  /** Ya está en la receta por otro diagnóstico: no se repite. */
  | { tipo: 'repetido'; items: I[]; porDx: string | null; distintaPosologia: boolean };

/** Un clic en un tratamiento de la plantilla: lo marca o lo desmarca. */
export function marcarTratamiento<T extends TratamientoPlantilla, I extends ItemPlantilla & { dosis?: string | null; frecuencia?: string | null; duracion?: string | null }>(
  items: readonly I[], t: T, ctx: ContextoPlantilla<T, I>,
): ResultadoMarcar<I> {
  const dx = t.cie10Codigo;
  const plantilla = ctx.plantillas[dx] ?? [];
  const antes = procedimientoElegido(plantilla, items);
  const ya = itemQueCubre(t, items);
  if (ya && (ya.diagnosticoCie10Codigo || null) !== dx) {
    const dif = (a?: string | null, b?: string | null) => norm(a) !== norm(b);
    return { tipo: 'repetido', items: [...items], porDx: ya.diagnosticoCie10Codigo || null, distintaPosologia: dif(ya.dosis, t.dosis) || dif(ya.frecuencia, t.frecuencia) || dif(ya.duracion, t.duracion) };
  }
  let out: I[];
  if (ya && !esOtraVariante(ya, t)) {
    out = items.filter((i) => i.key !== ya.key);
  } else {
    const grupoClave = esDeGrupo(t) ? claveGrupo(t) : null;
    out = [
      ...items.filter((i) => i.key !== ya?.key && (!grupoClave || i.grupoClave !== grupoClave)), // «elegir uno»: reemplaza al anterior
      ctx.construir(t, dx, { esPredeterminado: t.regla === 'PREDETERMINADO', grupoClave }),
    ];
  }
  return { tipo: ya && !esOtraVariante(ya, t) ? 'quitado' : 'agregado', items: ajustarProcedimiento(out, dx, antes, ctx) };
}

/** Quita UN ítem (basurero de la fila); si era el procedimiento, vuelve lo que ese procedimiento había sacado. */
export function quitarItem<T extends TratamientoPlantilla, I extends ItemPlantilla>(items: readonly I[], key: string, ctx: ContextoPlantilla<T, I>): I[] {
  const it = items.find((i) => i.key === key);
  if (!it) return [...items];
  const t = Object.values(ctx.plantillas).flat().find((x) => x.id === it.tratamientoDiagnosticoId);
  const out = items.filter((i) => i.key !== key);
  return t ? ajustarProcedimiento(out, t.cie10Codigo, procedimientoElegido(ctx.plantillas[t.cie10Codigo] ?? [], items), ctx) : out;
}

/** Si cambió el procedimiento: saca lo que no va con el nuevo y devuelve lo que el anterior había sacado. */
function ajustarProcedimiento<T extends TratamientoPlantilla, I extends ItemPlantilla>(items: I[], dx: string, antes: T | null, ctx: ContextoPlantilla<T, I>): I[] {
  const plantilla = ctx.plantillas[dx] ?? [];
  const ahora = procedimientoElegido(plantilla, items);
  if (antes?.id === ahora?.id) return items;
  const noVan = new Set(plantilla.filter((t) => !vaConProcedimiento(t, ahora)).map((t) => t.id));
  let out = quitarCompartidos(items, (i) => i.diagnosticoCie10Codigo === dx && !!i.tratamientoDiagnosticoId && noVan.has(i.tratamientoDiagnosticoId), dx, ctx);
  if (ctx.cargadas.includes(dx)) out = agregarPredeterminados(out, dx, ctx, (t) => !vaConProcedimiento(t, antes)).items;
  return out;
}

/**
 * Para la auditoría (ranking de descartes): de los diagnósticos cuya plantilla se usó, cuántos predeterminados
 * correspondían y cuáles no van. No cuenta como quitado lo cubierto por otro diagnóstico, lo que el procedimiento elegido
 * no lleva, ni un diagnóstico borrado entero con el basurero.
 */
export function resumenDescartes<T extends TratamientoPlantilla, I extends ItemPlantilla>(items: readonly I[], ctx: ContextoPlantilla<T, I>): { total: number | null; quitados: T[] } {
  const usadas = Object.keys(ctx.plantillas).filter((dx) => ctx.cargadas.includes(dx)
    || items.some((i) => ctx.plantillas[dx]!.some((t) => t.id === i.tratamientoDiagnosticoId)));
  const pred = usadas.flatMap((dx) => predeterminadosDe(ctx.plantillas[dx]!, items, ctx.permitido));
  return { total: usadas.length ? pred.length : null, quitados: pred.filter((t) => !itemQueCubre(t, items)) };
}

// ─── Indicaciones que se imprimen ────────────────────────────────────────────
const NOTA_INTERNA = /^(alternativas?\b|posolog[ií]a a definir|a criterio del m[eé]dico)/i;
/** Quita las frases que son notas internas de la plantilla; lo demás queda tal cual. */
export function sinNotasInternas(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const frases = texto.replace(/\.[ \t]+/g, '.\u0000').split('\u0000'); // sin lookbehind: tablets con Safari antiguo
  const utiles = frases.filter((f) => !NOTA_INTERNA.test(f.trim()));
  return (utiles.length === frases.length ? texto : utiles.join(' ')).trim() || null;
}

/**
 * Indicaciones de un tratamiento al pasar a la receta. Si la plantilla no trae cómo usarlo, se propone la posología del
 * vademécum (solo si es la misma forma farmacéutica) y `origen` avisa que hay que revisarla o completarla.
 */
export function indicacionesDeTratamiento(t: TratamientoPlantilla, esFarmaco: boolean): { texto: string | null; origen: 'plantilla' | 'vademecum' | 'falta' } {
  const conPosologia = !!(t.dosis || t.frecuencia || t.duracion);
  const crudo = t.indicaciones ?? (conPosologia ? null : t.aplicacion ?? null);
  const texto = sinNotasInternas(crudo);
  const sinDefinir = /posolog[ií]a a definir/i.test(crudo ?? '') || !texto;
  if (!esFarmaco || conPosologia || !sinDefinir) return { texto, origen: 'plantilla' };
  const m = t.medicamento;
  if (m?.posologiaSugerida && (!t.formaFarmaceutica || norm(t.formaFarmaceutica) === norm(m.formaFarmaceutica))) {
    return { texto: [texto, m.posologiaSugerida].filter(Boolean).join(' '), origen: 'vademecum' };
  }
  return { texto, origen: 'falta' };
}
