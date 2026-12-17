/**
 * Fotos del paciente agrupadas por CITA y qué par mostrar en el «antes y después» (17-dic-2026, pedido de los médicos).
 * Sin React ni red: lo prueba `apps/api/__tests__/citas-fotos.test.ts`.
 */
export interface FotoDeCita {
  id: string; atencionId: string; zona: string | null; pie: string | null; tomadaEn: string;
  atencion: { fecha: string; servicio: { nombre: string } };
}
export interface CitaConFotos<F extends FotoDeCita> { atencionId: string; fecha: string; servicio: string; fotos: F[] }

/** De la cita más antigua a la más reciente; dentro de cada una, en el orden en que se tomaron. */
export function citasConFotos<F extends FotoDeCita>(fotos: readonly F[]): CitaConFotos<F>[] {
  const porCita = new Map<string, CitaConFotos<F>>();
  for (const f of [...fotos].sort((a, b) => a.tomadaEn.localeCompare(b.tomadaEn))) {
    const c = porCita.get(f.atencionId);
    if (c) c.fotos.push(f);
    else porCita.set(f.atencionId, { atencionId: f.atencionId, fecha: f.atencion.fecha, servicio: f.atencion.servicio.nombre, fotos: [f] });
  }
  return [...porCita.values()].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.fotos[0]!.tomadaEn.localeCompare(b.fotos[0]!.tomadaEn));
}

const norm = (s: string | null) => (s ?? '').trim().toLowerCase();
/** La foto que más se parece a `ref` (misma zona, mismo pie); si empatan, la primera de la lista. */
export function masParecida<F extends FotoDeCita>(ref: FotoDeCita | null, fotos: readonly F[]): F | null {
  const puntos = (f: F) => (ref && norm(ref.zona) && norm(ref.zona) === norm(f.zona) ? 2 : 0) + (ref?.pie && ref.pie === f.pie ? 1 : 0);
  return fotos.reduce<F | null>((mejor, f) => (!mejor || puntos(f) > puntos(mejor) ? f : mejor), null);
}

/**
 * Par inicial: la foto que se está viendo (o la última) contra la de la misma zona más lejana en el tiempo, de OTRA cita.
 * Con fotos de una sola cita, dos de ella. `null` = no hay con qué comparar.
 */
export function parejaInicial<F extends FotoDeCita>(citas: readonly CitaConFotos<F>[], actualId?: string | null): { antes: F; despues: F } | null {
  const todas = citas.flatMap((c) => c.fotos);
  if (todas.length < 2) return null;
  const actual = todas.find((f) => f.id === actualId) ?? todas[todas.length - 1]!;
  const n = citas.findIndex((c) => c.atencionId === actual.atencionId);
  const previas = citas.slice(0, n).flatMap((c) => c.fotos);
  if (previas.length) return { antes: masParecida(actual, previas)!, despues: actual };
  const siguientes = citas.slice(n + 1).flatMap((c) => c.fotos).reverse();
  if (siguientes.length) return { antes: actual, despues: masParecida(actual, siguientes)! };
  const i = todas.indexOf(actual);
  return i > 0 ? { antes: todas[i - 1]!, despues: actual } : { antes: actual, despues: todas[1]! };
}
