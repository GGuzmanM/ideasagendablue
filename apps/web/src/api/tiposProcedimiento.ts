/**
 * Tipos de procedimiento de la historia clínica. Archivo SIN dependencias a propósito: el servidor repite la lista
 * (`TIPOS_PROCEDIMIENTO` / `TIPOS_PROCEDIMIENTO_RETIRADOS` en apps/api/src/services/bloque3Service.ts) y el test
 * `procedimientos-lista` de la API importa este archivo para comprobar que sigan iguales. Se usa desde `api/historiaClinica.ts`.
 */

// 'fisioterapia' (25-nov-2026) = un tratamiento marcado en la hoja de Fisioterapia: lo crea su propia pantalla, no el formulario general.
export type TipoProcedimiento =
  | 'matricectomia' | 'retiro_lateral' | 'retiro_lamina' | 'cauterizacion_vph' | 'ortonixia' | 'extraccion_nucleo' | 'infiltracion_heloma' | 'otro'
  | 'curacion' | 'infiltracion' | 'laser' | 'debridacion' | 'onicotomia' | 'quiropodia' | 'fisioterapia';

export const TIPO_PROCEDIMIENTO_LABEL: Record<TipoProcedimiento, string> = {
  // En este orden salen en «Registrar procedimiento»: la lista que pidieron los doctores el 04-dic-2026.
  // `retiro_lamina` nació el 03-dic como «Retiro de lámina ungueal»; el nombre que pidieron es «Retiro de uña» (misma clave).
  matricectomia: 'Matricectomía', retiro_lateral: 'Retiro de lateral', retiro_lamina: 'Retiro de uña',
  cauterizacion_vph: 'Cauterización de VPH', ortonixia: 'Ortonixia', extraccion_nucleo: 'Extracción de núcleo',
  infiltracion_heloma: 'Infiltración de heloma dorsal', otro: 'Otros',
  // Retirados (ver abajo) y fisioterapia: no se ofrecen, pero lo guardado conserva su nombre.
  curacion: 'Curación', infiltracion: 'Infiltración', laser: 'Láser', debridacion: 'Debridación', onicotomia: 'Onicotomía',
  quiropodia: 'Quiropodia', fisioterapia: 'Fisioterapia',
};

/**
 * Tipos RETIRADOS: ya no se ofrecen para registrar ni para plantillas, pero lo guardado conserva su nombre (por eso siguen en
 * `TIPO_PROCEDIMIENTO_LABEL`). 25-nov-2026 · quiropodia (es profilaxis). 03-dic-2026 · láser, onicotomía y debridación.
 * 04-dic-2026 · curación e infiltración (la genérica): no están en la lista que definieron los doctores; la infiltración que
 * queda es «Infiltración de heloma dorsal», con su propia clave para no cambiarle el nombre a las infiltraciones ya registradas.
 * El servidor rechaza registrarlos: si se cambia una lista, cambiar la otra.
 */
export const TIPOS_PROCEDIMIENTO_RETIRADOS: readonly TipoProcedimiento[] = ['quiropodia', 'laser', 'onicotomia', 'debridacion', 'curacion', 'infiltracion'];

/** Los tipos que ofrece el formulario «Registrar procedimiento» (sin los retirados ni los tratamientos de fisio, que tienen su lista). */
export const TIPOS_PROCEDIMIENTO_FORMULARIO = (Object.keys(TIPO_PROCEDIMIENTO_LABEL) as TipoProcedimiento[])
  .filter((t) => t !== 'fisioterapia' && !TIPOS_PROCEDIMIENTO_RETIRADOS.includes(t));
