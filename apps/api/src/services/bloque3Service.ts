/**
 * Bloque 3 — Consulta enriquecida: procedimientos, escalas clínicas y podograma.
 *
 * Extensión del módulo de Historia Clínica (mismo estilo y reglas que
 * `historiaClinicaService.ts`): todo cuelga de una AtencionClinica, es EDITABLE en
 * la vista clínica, con borrado suave (`deletedAt`) + auditoría; los autores se
 * guardan como uuid plano + etiqueta (snapshot), sin FK a Usuario.
 *
 *  · Procedimientos (1.11): matricectomía, láser, curación, etc. Los de tipo láser
 *    pueden ligarse a una membresía (PaquetePaciente) para el conteo de sesiones (1.12).
 *  · Escalas (2.1–2.5): EVA, Wagner, Texas, IWGDF, monofilamento. El detalle va en
 *    `datos` (Json) y el backend calcula la etiqueta legible (`resultado`).
 *  · Podograma (1.3): marcas con coordenadas normalizadas (0..1) sobre la silueta.
 */
import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { AppError } from '../middleware/errorHandler';
import { rutaRelativaUpload } from '../middleware/uploadPodograma';
import { leerArchivo } from './almacenArchivos';
import { auditEnTx } from './audit';
import { Ctx, ctxAudit, etiquetaUsuario, atencionOr404, getAtencionCompleta, exigirAbierta } from './historiaClinicaService';
import { fechaDb, hoyLimaStr } from '../utils/fechaLima';

const limpiar = (s?: string | null) => { const t = (s ?? '').trim(); return t ? t : null; };
/** Atención de la fila (con su estado): 404 si no existe y 409 si está cerrada (solo lectura). */
const atencionSelect = { select: { id: true, citaId: true, sedeId: true, pacienteId: true, estado: true } } as const;

/** "Apellidos, Nombres" de un profesional (snapshot para mostrar quién realizó). */
async function etiquetaProfesional(profesionalId?: string | null): Promise<string | null> {
  if (!profesionalId) return null;
  const p = await prisma.profesional.findFirst({ where: { id: profesionalId, deletedAt: null }, select: { nombres: true, apellidos: true } });
  if (!p) throw new AppError('Profesional no encontrado', 404, 'PROFESIONAL_INVALIDO');
  return `${p.apellidos ?? ''} ${p.nombres ?? ''}`.trim() || null;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1.11 / 1.12 · Procedimientos
// ─────────────────────────────────────────────────────────────────────────────
// 03-dic-2026 (pedido del médico auditor): se agregan «retiro de lateral» y «retiro de lámina ungueal». En esta lista van los
// procedimientos AUDITADOS que requieren consentimiento informado.
// 04-dic-2026: la lista que definieron los doctores → matricectomía, retiro de lateral, retiro de uña, cauterización de VPH,
// ortonixia, extracción de núcleo, infiltración de heloma dorsal y otros. El resto queda RETIRADO (abajo).
export const TIPOS_PROCEDIMIENTO = [
  'matricectomia', 'retiro_lateral', 'retiro_lamina', 'cauterizacion_vph', 'ortonixia', 'extraccion_nucleo', 'infiltracion_heloma', 'otro',
  'laser', 'curacion', 'debridacion', 'onicotomia', 'quiropodia', 'infiltracion',
] as const;
/**
 * Tipos RETIRADOS: ya no se pueden registrar, pero los que están guardados siguen valiendo (se ven, se editan y se quitan).
 * 25-nov-2026 · quiropodia: los doctores indicaron que es profilaxis, no un procedimiento.
 * 03-dic-2026 · láser, onicotomía y debridación: el médico auditor pidió quitarlos (no son de los auditados con consentimiento).
 * 04-dic-2026 · curación e infiltración (la genérica): no están en la lista de los doctores. La infiltración que queda es
 * «infiltracion_heloma», con clave propia para no cambiarle el nombre a las infiltraciones ya registradas.
 * La pantalla tampoco los ofrece (`TIPOS_PROCEDIMIENTO_RETIRADOS` en apps/web/src/api/historiaClinica.ts): si se cambia una
 * lista, cambiar la otra (lo comprueba el test `procedimientos-lista`).
 */
export const TIPOS_PROCEDIMIENTO_RETIRADOS: readonly string[] = ['quiropodia', 'laser', 'onicotomia', 'debridacion', 'curacion', 'infiltracion'];
const PIES = ['izquierdo', 'derecho', 'ambos'] as const;

export interface CamposProcedimiento {
  tipo?: string;
  nombre?: string;
  pie?: string | null;
  ubicacion?: string | null;
  detalle?: string | null;
  parametros?: Prisma.InputJsonValue | null;
  anestesia?: string | null;
  paquetePacienteId?: string | null;
  sesionNumero?: number | null;
  profesionalId?: string | null;
}

function assertTipoProcedimiento(tipo: string): string {
  const t = tipo.trim().toLowerCase();
  if (!TIPOS_PROCEDIMIENTO.includes(t as (typeof TIPOS_PROCEDIMIENTO)[number])) {
    throw new AppError(`Tipo de procedimiento no válido: ${tipo}`, 400, 'PROCEDIMIENTO_TIPO_INVALIDO');
  }
  return t;
}
function assertPie(pie?: string | null): string | null {
  const p = limpiar(pie);
  if (!p) return null;
  if (!PIES.includes(p as (typeof PIES)[number])) throw new AppError(`Lado no válido: ${pie}`, 400, 'PIE_INVALIDO');
  return p;
}

/** Valida que el paquete-membresía pertenezca al paciente de la atención y devuelve su total de sesiones. */
async function resolverPaqueteLaser(paquetePacienteId: string, pacienteId: string): Promise<{ sesionesTotales: number; sugeridaSiguiente: number }> {
  const paq = await prisma.paquetePaciente.findFirst({ where: { id: paquetePacienteId }, select: { pacienteId: true, sesionesTotal: true, sesionesUsadas: true } });
  if (!paq) throw new AppError('Membresía no encontrada', 404, 'PAQUETE_INVALIDO');
  if (paq.pacienteId !== pacienteId) throw new AppError('La membresía no pertenece a este paciente', 400, 'PAQUETE_OTRO_PACIENTE');
  return { sesionesTotales: paq.sesionesTotal, sugeridaSiguiente: paq.sesionesUsadas + 1 };
}

export async function agregarProcedimiento(p: Ctx & CamposProcedimiento & { atencionId: string }) {
  const at = await atencionOr404(p.atencionId);
  exigirAbierta(at);
  const tipo = assertTipoProcedimiento(p.tipo ?? '');
  if (TIPOS_PROCEDIMIENTO_RETIRADOS.includes(tipo)) {
    throw new AppError(`«${etiquetaTipoProcedimiento(tipo)}» ya no se registra como procedimiento`, 400, 'PROCEDIMIENTO_TIPO_RETIRADO');
  }
  const nombre = limpiar(p.nombre) ?? etiquetaTipoProcedimiento(tipo);
  const pie = assertPie(p.pie);
  const profesionalEtiqueta = await etiquetaProfesional(p.profesionalId);
  const etiqueta = await etiquetaUsuario(prisma, p.usuarioId);

  let paquetePacienteId: string | null = null;
  let sesionNumero: number | null = p.sesionNumero ?? null;
  let sesionesTotales: number | null = null;
  if (p.paquetePacienteId) {
    const info = await resolverPaqueteLaser(p.paquetePacienteId, at.pacienteId);
    paquetePacienteId = p.paquetePacienteId;
    sesionesTotales = info.sesionesTotales;
    if (sesionNumero == null) sesionNumero = info.sugeridaSiguiente;
  }

  const creado = await prisma.$transaction(async (tx) => {
    const row = await tx.procedimientoAtencion.create({
      data: {
        atencionId: at.id, tipo, nombre, pie, ubicacion: limpiar(p.ubicacion), detalle: limpiar(p.detalle),
        parametros: (p.parametros ?? undefined) as Prisma.InputJsonValue | undefined, anestesia: limpiar(p.anestesia),
        paquetePacienteId, sesionNumero, sesionesTotales,
        profesionalId: p.profesionalId ?? null, profesionalEtiqueta,
        registradoPorUsuarioId: p.usuarioId ?? null, registradoEtiqueta: etiqueta,
      },
    });
    await auditEnTx(tx, { ...ctxAudit(p), citaId: at.citaId, accion: 'agregar_procedimiento', entidad: 'procedimiento_atencion', entidadId: row.id, sedeId: at.sedeId, despues: { tipo, nombre, pie, paquetePacienteId, sesionNumero } });
    return row;
  });
  void creado;
  return getAtencionCompleta(at.id);
}

export async function editarProcedimiento(p: Ctx & CamposProcedimiento & { procedimientoId: string }) {
  const row = await prisma.procedimientoAtencion.findFirst({ where: { id: p.procedimientoId, deletedAt: null }, include: { atencion: atencionSelect } });
  if (!row) throw new AppError('Procedimiento no encontrado', 404);
  exigirAbierta(row.atencion);
  const data: Prisma.ProcedimientoAtencionUpdateInput = {};
  if (p.tipo !== undefined) data.tipo = assertTipoProcedimiento(p.tipo);
  if (p.nombre !== undefined) { const n = limpiar(p.nombre); if (!n) throw new AppError('El nombre no puede quedar vacío', 400); data.nombre = n; }
  if (p.pie !== undefined) data.pie = assertPie(p.pie);
  if (p.ubicacion !== undefined) data.ubicacion = limpiar(p.ubicacion);
  if (p.detalle !== undefined) data.detalle = limpiar(p.detalle);
  if (p.anestesia !== undefined) data.anestesia = limpiar(p.anestesia);
  if (p.parametros !== undefined) data.parametros = p.parametros === null ? Prisma.DbNull : (p.parametros as Prisma.InputJsonValue);
  if (p.sesionNumero !== undefined) data.sesionNumero = p.sesionNumero ?? null;
  if (p.profesionalId !== undefined) { data.profesionalId = p.profesionalId ?? null; data.profesionalEtiqueta = await etiquetaProfesional(p.profesionalId); }
  if (p.paquetePacienteId !== undefined) {
    if (p.paquetePacienteId) { const info = await resolverPaqueteLaser(p.paquetePacienteId, row.atencion.pacienteId); data.paquetePaciente = { connect: { id: p.paquetePacienteId } }; data.sesionesTotales = info.sesionesTotales; }
    else { data.paquetePaciente = { disconnect: true }; data.sesionesTotales = null; }
  }
  const antes = { tipo: row.tipo, nombre: row.nombre, pie: row.pie, ubicacion: row.ubicacion, detalle: row.detalle, anestesia: row.anestesia, sesionNumero: row.sesionNumero, paquetePacienteId: row.paquetePacienteId, profesionalId: row.profesionalId };
  await prisma.$transaction(async (tx) => {
    const n = await tx.procedimientoAtencion.update({ where: { id: row.id }, data });
    await auditEnTx(tx, {
      ...ctxAudit(p), citaId: row.atencion.citaId, accion: 'editar_procedimiento', entidad: 'procedimiento_atencion', entidadId: row.id, sedeId: row.atencion.sedeId,
      antes, despues: { tipo: n.tipo, nombre: n.nombre, pie: n.pie, ubicacion: n.ubicacion, detalle: n.detalle, anestesia: n.anestesia, sesionNumero: n.sesionNumero, paquetePacienteId: n.paquetePacienteId, profesionalId: n.profesionalId },
    });
  });
  return getAtencionCompleta(row.atencion.id);
}

export async function eliminarProcedimiento(p: Ctx & { procedimientoId: string }) {
  const row = await prisma.procedimientoAtencion.findFirst({ where: { id: p.procedimientoId, deletedAt: null }, include: { atencion: atencionSelect } });
  if (!row) throw new AppError('Procedimiento no encontrado', 404);
  exigirAbierta(row.atencion);
  await prisma.$transaction(async (tx) => {
    await tx.procedimientoAtencion.update({ where: { id: row.id }, data: { deletedAt: new Date() } });
    await auditEnTx(tx, { ...ctxAudit(p), citaId: row.atencion.citaId, accion: 'eliminar_procedimiento', entidad: 'procedimiento_atencion', entidadId: row.id, sedeId: row.atencion.sedeId, antes: { tipo: row.tipo, nombre: row.nombre } });
  });
  return getAtencionCompleta(row.atencion.id);
}

export function etiquetaTipoProcedimiento(tipo: string): string {
  const map: Record<string, string> = {
    retiro_lateral: 'Retiro de lateral', retiro_lamina: 'Retiro de uña', cauterizacion_vph: 'Cauterización de VPH', ortonixia: 'Ortonixia',
    extraccion_nucleo: 'Extracción de núcleo', infiltracion_heloma: 'Infiltración de heloma dorsal',
    matricectomia: 'Matricectomía', laser: 'Láser', curacion: 'Curación', debridacion: 'Debridación',
    onicotomia: 'Onicotomía', quiropodia: 'Quiropodia', infiltracion: 'Infiltración', otro: 'Procedimiento',
    fisioterapia: 'Fisioterapia', // 25-nov-2026: solo lo crea services/tratamientoFisio.ts (no está en TIPOS_PROCEDIMIENTO)
  };
  return map[tipo] ?? 'Procedimiento';
}

// ─────────────────────────────────────────────────────────────────────────────
// 2.1–2.5 · Escalas clínicas (EVA, Wagner, Texas, IWGDF, monofilamento)
// ─────────────────────────────────────────────────────────────────────────────
const TIPOS_ESCALA = ['eva', 'wagner', 'texas', 'iwgdf', 'monofilamento', 'termometria', 'ulcera', 'itb', 'osi', 'manchester', 'examen'] as const;
// Sitios plantares (mismo orden que el monofilamento y la termometría en el front).
const SITIOS_PLANTARES = ['hallux', '1er metatarsiano', '3er metatarsiano', '5º metatarsiano', 'mediopié', 'talón'];
const bool = (v: unknown): boolean => v === true;
type TipoEscala = (typeof TIPOS_ESCALA)[number];

function assertTipoEscala(tipo: string): TipoEscala {
  const t = tipo.trim().toLowerCase();
  if (!TIPOS_ESCALA.includes(t as TipoEscala)) throw new AppError(`Tipo de escala no válido: ${tipo}`, 400, 'ESCALA_TIPO_INVALIDA');
  return t as TipoEscala;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// ── ITB + pulsos (2.4), OSI de onicomicosis (2.6), Manchester (2.7) y examen del pie (1.5) ──
// Misma regla que apps/web/src/utils/escalasPie.ts (el front muestra el cálculo en vivo).
const pos = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
/** ITB de un pie = mayor presión del tobillo (pedia o tibial posterior) ÷ mayor presión braquial. */
function itbDe(pedia: unknown, tibial: unknown, braqIzq: unknown, braqDer: unknown): number | null {
  const tobillo = Math.max(pos(pedia) ?? 0, pos(tibial) ?? 0);
  const brazo = Math.max(pos(braqIzq) ?? 0, pos(braqDer) ?? 0);
  return tobillo && brazo ? Math.round((tobillo / brazo) * 100) / 100 : null;
}
// Mismos textos que la vista previa del front (utils/escalasPie.ts → interpretarItb).
function textoItb(v: number): string {
  if (v > 1.4) return 'no compresible (arterias rígidas): no descarta mala circulación';
  if (v >= 1) return 'normal';
  if (v >= 0.91) return 'limítrofe';
  if (v >= 0.7) return 'mala circulación leve (EAP)';
  if (v >= 0.4) return 'mala circulación moderada (EAP)';
  return 'mala circulación grave (EAP), posible isquemia crítica';
}
const PULSO_SITIO: Record<string, string> = { pedioIzq: 'pedio izq', tibialIzq: 'tibial posterior izq', pedioDer: 'pedio der', tibialDer: 'tibial posterior der' };
const OSI_UNA: Record<string, string> = { hallux: 'hallux', '2': '2º dedo', '3': '3er dedo', '4': '4º dedo', '5': '5º dedo' };
const MANCHESTER_GRADO: Record<number, string> = { 1: 'sin deformidad', 2: 'leve', 3: 'moderada', 4: 'grave' };
const EXAMEN_GRUPOS: [string, string, Record<string, string>][] = [
  ['piel', 'Piel', { seca: 'piel seca', fisuras: 'fisuras', hiperqueratosis: 'hiperqueratosis', maceracion: 'maceración interdigital', eritema: 'eritema', palidez: 'palidez o cianosis', edema: 'edema', infeccion: 'signos de infección', sin_vello: 'piel trófica (sin vello, brillante)' }],
  ['unas', 'Uñas', { engrosadas: 'engrosadas', micosis: 'aspecto de onicomicosis', encarnada: 'uñero', onicogrifosis: 'onicogrifosis', distrofia: 'distrofia', color: 'cambio de color', hematoma: 'hematoma subungueal', corte: 'corte inadecuado' }],
  ['deformidades', 'Deformidades', { hallux_valgus: 'hallux valgus', garra: 'dedos en garra', martillo: 'dedos en martillo', sastre: 'juanete de sastre', hallux_rigidus: 'hallux rigidus', plano: 'pie plano', cavo: 'pie cavo', prominencias: 'prominencias óseas', charcot: 'pie de Charcot', amputacion: 'amputación parcial' }],
];
const LADO_CORTO: Record<string, string> = { izquierdo: 'izq', derecho: 'der', ambos: 'ambos' };
const CALZADO_TIPO: Record<string, string> = { deportivo: 'deportivo', vestir: 'de vestir', sandalia: 'sandalia', seguridad: 'de seguridad', ortopedico: 'ortopédico', otro: 'otro' };
const CALZADO_PROBLEMA: Record<string, string> = { punta_estrecha: 'punta estrecha', tacon: 'tacón alto', talla: 'talla incorrecta', costuras: 'costuras internas', sin_sujecion: 'sin sujeción', gastado: 'muy gastado', suela: 'suela inadecuada' };
const DESGASTE_ZONA: Record<string, string> = { punta: 'punta', antepie_int: 'antepié interno', antepie_ext: 'antepié externo', talon_int: 'talón interno', talon_ext: 'talón externo' };
/** Guía de desgaste de la suela: qué sugiere el patrón (lo confirma el médico). */
function lecturaDesgaste(zonas: string[]): string | null {
  const s = new Set(zonas);
  const out: string[] = [];
  if (s.has('talon_int') || s.has('antepie_int')) out.push('sugiere pronación');
  else if (s.has('antepie_ext')) out.push('sugiere supinación');
  else if (s.has('talon_ext')) out.push('patrón habitual (apoyo por el talón externo)');
  if (s.has('punta')) out.push('arrastre de la punta (calzado corto o marcha en equino)');
  return out.length ? out.join('; ') : null;
}
const cadenas = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Calcula la etiqueta legible de una escala a partir de sus datos. Defensivo: nunca lanza. */
export function calcularResultadoEscala(tipo: TipoEscala, datos: Record<string, unknown>): string {
  try {
    switch (tipo) {
      case 'eva': {
        const v = num(datos.valor);
        if (v == null) return 'EVA sin valor';
        const cat = v === 0 ? 'Sin dolor' : v <= 3 ? 'Leve' : v <= 6 ? 'Moderado' : v <= 9 ? 'Intenso' : 'Máximo';
        return `EVA ${v}/10 — ${cat}`;
      }
      case 'wagner': {
        const g = num(datos.grado);
        const desc: Record<number, string> = { 0: 'Piel intacta / sin lesión', 1: 'Úlcera superficial', 2: 'Úlcera profunda (tendón/cápsula)', 3: 'Absceso u osteomielitis', 4: 'Gangrena localizada', 5: 'Gangrena extensa' };
        return g == null ? 'Wagner sin grado' : `Wagner grado ${g} — ${desc[g] ?? '—'}`;
      }
      case 'texas': {
        // Estadio CALCULADO desde los hallazgos (infección / isquemia) si el front no lo manda.
        const g = num(datos.grado);
        let est = typeof datos.estadio === 'string' ? datos.estadio.toUpperCase() : null;
        if (!est && (typeof datos.infeccion === 'boolean' || typeof datos.isquemia === 'boolean')) {
          const inf = bool(datos.infeccion), isq = bool(datos.isquemia);
          est = inf && isq ? 'D' : isq ? 'C' : inf ? 'B' : 'A';
        }
        const dg: Record<number, string> = { 0: 'Pre/post-ulcerativa', 1: 'Superficial', 2: 'Tendón o cápsula', 3: 'Hueso o articulación' };
        const de: Record<string, string> = { A: 'Sin infección ni isquemia', B: 'Infección', C: 'Isquemia', D: 'Infección + isquemia' };
        if (g == null || !est) return 'Texas incompleto';
        return `Texas ${g}-${est} — ${dg[g] ?? '—'} / ${de[est] ?? '—'}`;
      }
      case 'iwgdf': {
        // Categoría CALCULADA (IWGDF 2019) desde los factores si el front no la manda:
        //  0 = sin PSP ni EAP · 1 = PSP o EAP · 2 = PSP+EAP, PSP+deformidad o EAP+deformidad ·
        //  3 = (PSP o EAP) + úlcera previa, amputación o enfermedad renal terminal.
        let c = num(datos.categoria);
        const factores: string[] = [];
        const psp = bool(datos.psp), eap = bool(datos.eap), def = bool(datos.deformidad);
        const previa = bool(datos.ulceraPrevia) || bool(datos.amputacion) || bool(datos.erc);
        if (psp) factores.push('pérdida de sensibilidad protectora');
        if (eap) factores.push('enfermedad arterial periférica');
        if (def) factores.push('deformidad');
        if (bool(datos.ulceraPrevia)) factores.push('úlcera previa');
        if (bool(datos.amputacion)) factores.push('amputación previa');
        if (bool(datos.erc)) factores.push('enfermedad renal terminal');
        if (c == null && ['psp', 'eap', 'deformidad', 'ulceraPrevia', 'amputacion', 'erc'].some((k) => typeof datos[k] === 'boolean')) {
          c = (psp || eap) && previa ? 3 : (psp && eap) || (psp && def) || (eap && def) ? 2 : psp || eap ? 1 : 0;
        }
        const riesgo: Record<number, string> = { 0: 'Muy bajo', 1: 'Bajo', 2: 'Moderado', 3: 'Alto' };
        const control: Record<number, string> = { 0: 'control anual', 1: 'control 6–12 meses', 2: 'control 3–6 meses', 3: 'control 1–3 meses' };
        if (c == null) return 'IWGDF sin categoría';
        return `IWGDF categoría ${c} — Riesgo ${riesgo[c] ?? '—'} (${control[c] ?? '—'})${factores.length ? ` · ${factores.join(', ')}` : ''}`;
      }
      case 'termometria': {
        // Temperatura por sitio en ambos pies; una diferencia sostenida ≥ 2 °C entre sitios
        // equivalentes es señal temprana de preúlcera (pie diabético).
        const izq = Array.isArray(datos.izquierdo) ? datos.izquierdo : [];
        const der = Array.isArray(datos.derecho) ? datos.derecho : [];
        let maxDelta = -1, sitio = '';
        for (let i = 0; i < Math.max(izq.length, der.length); i++) {
          const a = num(izq[i]), b = num(der[i]);
          if (a == null || b == null) continue;
          const d = Math.abs(a - b);
          if (d > maxDelta) { maxDelta = d; sitio = SITIOS_PLANTARES[i] ?? `sitio ${i + 1}`; }
        }
        if (maxDelta < 0) return 'Termometría sin pares de medición';
        return `Termometría — diferencia máx. ${maxDelta.toFixed(1)} °C (${sitio})${maxDelta >= 2 ? ' · ALERTA: ≥ 2 °C entre pies, posible preúlcera' : ' · sin diferencia significativa'}`;
      }
      case 'monofilamento': {
        // Solo cuentan los sitios evaluados (true/false); un sitio sin evaluar (null) no entra al total.
        const resumen = (lado: unknown): string | null => {
          if (!Array.isArray(lado)) return null;
          const evaluados = lado.filter((x) => typeof x === 'boolean');
          if (!evaluados.length) return null;
          const percibidos = evaluados.filter((x) => x === true).length;
          return `${percibidos}/${evaluados.length}`;
        };
        const izq = resumen(datos.izquierdo);
        const der = resumen(datos.derecho);
        const partes: string[] = [];
        if (izq) partes.push(`Izq ${izq}`);
        if (der) partes.push(`Der ${der}`);
        if (!partes.length) return 'Monofilamento sin registro';
        // Pérdida de sensibilidad protectora si algún punto no se percibe.
        const alterado = [datos.izquierdo, datos.derecho].some((l) => Array.isArray(l) && l.some((x) => x === false));
        return `Monofilamento — ${partes.join(', ')} percibidos${alterado ? ' · sensibilidad protectora disminuida' : ''}`;
      }
      case 'ulcera': {
        // Medición de la úlcera por visita: largo × ancho (cm) → área simple (cm²), profundidad opcional.
        const l = num(datos.largo), a = num(datos.ancho), pr = num(datos.profundidad);
        if (l == null || a == null) return 'Úlcera sin medidas';
        // Medida sobre la foto (contorno + marcador de referencia): llega el área real del contorno.
        const ar = num(datos.area) ?? l * a;
        const ubic = typeof datos.ubicacion === 'string' && datos.ubicacion.trim() ? ` — ${datos.ubicacion.trim()}` : '';
        const pie = typeof datos.pie === 'string' && datos.pie ? ` (${datos.pie})` : '';
        const metodo = datos.metodo === 'foto' ? ' · medida sobre foto' : '';
        return `Úlcera ${l.toFixed(1)} × ${a.toFixed(1)} cm · área ${ar.toFixed(1)} cm²${pr != null ? ` · prof. ${pr.toFixed(1)} cm` : ''}${ubic}${pie}${metodo}`;
      }
      case 'itb': {
        // Se recalcula desde las presiones (si faltan, se usa el ITB que mandó el front).
        const iz = itbDe(datos.pediaIzq, datos.tibialIzq, datos.braqIzq, datos.braqDer) ?? pos(datos.itbIzq);
        const de = itbDe(datos.pediaDer, datos.tibialDer, datos.braqIzq, datos.braqDer) ?? pos(datos.itbDer);
        const partes: string[] = [];
        if (iz != null) partes.push(`Izq ${iz.toFixed(2)} (${textoItb(iz)})`);
        if (de != null) partes.push(`Der ${de.toFixed(2)} (${textoItb(de)})`);
        const pulsos = objeto(datos.pulsos);
        const ausentes = Object.entries(pulsos).filter(([, v]) => v === 'ausente').map(([k]) => PULSO_SITIO[k] ?? k);
        const disminuidos = Object.entries(pulsos).filter(([, v]) => v === 'disminuido').map(([k]) => PULSO_SITIO[k] ?? k);
        if (ausentes.length) partes.push(`pulso ausente: ${ausentes.join(', ')}`);
        if (disminuidos.length) partes.push(`pulso disminuido: ${disminuidos.join(', ')}`);
        if (!partes.length) return 'ITB sin mediciones';
        const eap = [iz, de].some((v) => v != null && v <= 0.9) || ausentes.length > 0;
        return `ITB y pulsos — ${partes.join(' · ')}${eap ? ' · sugiere mala circulación (enfermedad arterial periférica)' : ''}`;
      }
      case 'osi': {
        // Onychomycosis Severity Index (Carney 2011): área × proximidad a la matriz, +10 si hay
        // dermatofitoma o hiperqueratosis subungueal > 2 mm. 0 = sin compromiso · 1–5 leve · 6–15 moderada · 16–35 grave.
        const area = num(datos.area), prox = num(datos.proximidad);
        if (area == null) return 'OSI sin área';
        const p = area === 0 ? 0 : area * (prox ?? 1) + (bool(datos.dermatofitoma) || bool(datos.hiperqueratosis) ? 10 : 0);
        const sev = p === 0 ? 'sin compromiso' : p <= 5 ? 'leve' : p <= 15 ? 'moderada' : 'grave';
        const una = typeof datos.una === 'string' ? OSI_UNA[datos.una] ?? datos.una : null;
        const pie = typeof datos.pie === 'string' && datos.pie ? ` (${datos.pie})` : '';
        return `OSI ${p}/35 — onicomicosis ${sev}${una ? ` · uña ${una}${pie}` : pie}`;
      }
      case 'manchester': {
        const parte = (l: string, g: number | null) => (g != null && MANCHESTER_GRADO[g] ? `${l} grado ${g} (${MANCHESTER_GRADO[g]})` : null);
        const partes = [parte('Izq', num(datos.izquierdo)), parte('Der', num(datos.derecho))].filter(Boolean);
        return partes.length ? `Hallux valgus (Manchester) — ${partes.join(' · ')}` : 'Manchester sin grado';
      }
      case 'examen': {
        const hallazgos = objeto(datos.hallazgos);
        const partes: string[] = [];
        for (const [gid, titulo, items] of EXAMEN_GRUPOS) {
          const xs = Object.entries(hallazgos)
            .filter(([k, v]) => k.startsWith(`${gid}.`) && typeof v === 'string' && LADO_CORTO[v])
            .map(([k, v]) => `${items[k.slice(gid.length + 1)] ?? k} (${LADO_CORTO[v as string]})`);
          if (xs.length) partes.push(`${titulo}: ${xs.join(', ')}`);
        }
        const cz = objeto(datos.calzado);
        const tipoC = typeof cz.tipo === 'string' ? CALZADO_TIPO[cz.tipo] : undefined;
        const problemas = cadenas(cz.problemas).map((x) => CALZADO_PROBLEMA[x] ?? x);
        if (typeof cz.adecuado === 'boolean' || tipoC || problemas.length) {
          const cab = ['Calzado', cz.adecuado === false ? 'inadecuado' : cz.adecuado === true ? 'adecuado' : null, tipoC ? `(${tipoC})` : null].filter(Boolean).join(' ');
          partes.push(`${cab}${problemas.length ? `: ${problemas.join(', ')}` : ''}`);
        }
        if (cz.plantillas === true) partes.push('usa plantillas');
        else if (cz.plantillas === false) partes.push('no usa plantillas');
        const desgaste = objeto(cz.desgaste);
        for (const [lado, corto] of [['izquierdo', 'izq'], ['derecho', 'der']] as const) {
          const zonas = cadenas(desgaste[lado]).filter((z) => DESGASTE_ZONA[z]);
          if (!zonas.length) continue;
          const lectura = lecturaDesgaste(zonas);
          partes.push(`desgaste de suela ${corto}: ${zonas.map((z) => DESGASTE_ZONA[z]).join(', ')}${lectura ? ` → ${lectura}` : ''}`);
        }
        if (typeof datos.observacion === 'string' && datos.observacion.trim()) partes.push(datos.observacion.trim().slice(0, 300));
        return partes.length ? `Examen del pie — ${partes.join(' · ')}` : 'Examen del pie sin hallazgos';
      }
      default:
        return '—';
    }
  } catch {
    return '—';
  }
}

/** Categoría IWGDF de una escala guardada (la que quedó en `datos.categoria` al guardar; en filas viejas, la del texto). */
export function categoriaIwgdfDe(e: { datos: unknown; resultado: string | null }): number | null {
  const d = objeto(e.datos);
  const c = num(d.categoria);
  if (c != null && Number.isInteger(c) && c >= 0 && c <= 3) return c;
  const m = e.resultado?.match(/categor[ií]a\s+(\d)/i);
  const t = m ? Number(m[1]) : NaN;
  return Number.isInteger(t) && t >= 0 && t <= 3 ? t : null;
}

const entero = (v: unknown, min: number, max: number, campo: string): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new AppError(`${campo}: debe ser un número entero entre ${min} y ${max}`, 400, 'ESCALA_DATOS_INVALIDOS');
  return n;
};
const decimal = (v: unknown, min: number, max: number, campo: string): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new AppError(`${campo}: debe ser un número entre ${min} y ${max}`, 400, 'ESCALA_DATOS_INVALIDOS');
  return n;
};

/**
 * Valida los datos de una escala por tipo (rangos clínicos) y deja en `datos` lo CALCULADO por el
 * servidor como única fuente: la categoría IWGDF y el estadio Texas salen de los factores cuando
 * vienen, y el ITB de cada pie sale de las presiones. La ficha previa, los controles y el front leen
 * esos campos sin volver a calcular.
 */
export function normalizarDatosEscala(tipo: TipoEscala, raw: Record<string, unknown>): Record<string, unknown> {
  const d: Record<string, unknown> = { ...raw };
  switch (tipo) {
    case 'eva': d.valor = entero(d.valor, 0, 10, 'EVA'); break;
    case 'wagner': d.grado = entero(d.grado, 0, 5, 'Grado Wagner'); break;
    case 'texas': {
      d.grado = entero(d.grado, 0, 3, 'Grado Texas');
      if (typeof d.infeccion === 'boolean' || typeof d.isquemia === 'boolean') {
        const inf = bool(d.infeccion), isq = bool(d.isquemia);
        d.estadio = inf && isq ? 'D' : isq ? 'C' : inf ? 'B' : 'A';
      } else if (typeof d.estadio === 'string') {
        const e = d.estadio.toUpperCase();
        if (!['A', 'B', 'C', 'D'].includes(e)) throw new AppError('Estadio Texas: debe ser A, B, C o D', 400, 'ESCALA_DATOS_INVALIDOS');
        d.estadio = e;
      }
      break;
    }
    case 'iwgdf': {
      const hayFactores = ['psp', 'eap', 'deformidad', 'ulceraPrevia', 'amputacion', 'erc'].some((k) => typeof d[k] === 'boolean');
      if (hayFactores) {
        const psp = bool(d.psp), eap = bool(d.eap), def = bool(d.deformidad);
        const previa = bool(d.ulceraPrevia) || bool(d.amputacion) || bool(d.erc);
        d.categoria = (psp || eap) && previa ? 3 : (psp && eap) || (psp && def) || (eap && def) ? 2 : psp || eap ? 1 : 0;
      } else d.categoria = entero(d.categoria, 0, 3, 'Categoría IWGDF');
      break;
    }
    case 'manchester': d.izquierdo = entero(d.izquierdo, 1, 4, 'Manchester izquierdo'); d.derecho = entero(d.derecho, 1, 4, 'Manchester derecho'); break;
    case 'osi': d.area = entero(d.area, 0, 5, 'OSI área'); d.proximidad = entero(d.proximidad, 1, 5, 'OSI proximidad'); break;
    case 'ulcera':
      d.largo = decimal(d.largo, 0, 100, 'Largo'); d.ancho = decimal(d.ancho, 0, 100, 'Ancho'); d.profundidad = decimal(d.profundidad, 0, 20, 'Profundidad');
      d.area = decimal(d.area, 0, 10000, 'Área');
      break;
    case 'itb': {
      for (const k of ['braqIzq', 'braqDer', 'pediaIzq', 'tibialIzq', 'pediaDer', 'tibialDer']) d[k] = decimal(d[k], 0, 400, `Presión ${k}`);
      d.itbIzq = itbDe(d.pediaIzq, d.tibialIzq, d.braqIzq, d.braqDer) ?? decimal(d.itbIzq, 0, 5, 'ITB izquierdo');
      d.itbDer = itbDe(d.pediaDer, d.tibialDer, d.braqIzq, d.braqDer) ?? decimal(d.itbDer, 0, 5, 'ITB derecho');
      break;
    }
    case 'termometria':
      for (const lado of ['izquierdo', 'derecho']) if (Array.isArray(d[lado])) d[lado] = (d[lado] as unknown[]).map((v) => decimal(v, 15, 45, 'Temperatura'));
      break;
    default: break;
  }
  return d;
}

export async function guardarEscala(p: Ctx & { atencionId: string; tipo: string; datos: Record<string, unknown>; pie?: string | null }) {
  const at = await atencionOr404(p.atencionId);
  exigirAbierta(at);
  const tipo = assertTipoEscala(p.tipo);
  if (!p.datos || typeof p.datos !== 'object') throw new AppError('Faltan los datos de la escala', 400, 'ESCALA_DATOS_REQUERIDOS');
  const pie = assertPie(p.pie);
  const datos = normalizarDatosEscala(tipo, p.datos);
  const resultado = calcularResultadoEscala(tipo, datos);
  const etiqueta = await etiquetaUsuario(prisma, p.usuarioId);
  const creado = await prisma.$transaction(async (tx) => {
    const row = await tx.escalaClinica.create({
      data: { atencionId: at.id, tipo, datos: datos as Prisma.InputJsonValue, resultado, pie, registradoPorUsuarioId: p.usuarioId ?? null, registradoEtiqueta: etiqueta },
    });
    await auditEnTx(tx, { ...ctxAudit(p), citaId: at.citaId, accion: 'guardar_escala', entidad: 'escala_clinica', entidadId: row.id, sedeId: at.sedeId, despues: { tipo, resultado, datos } });
    return row;
  });
  void creado;
  return getAtencionCompleta(at.id);
}

export async function editarEscala(p: Ctx & { escalaId: string; datos?: Record<string, unknown>; pie?: string | null }) {
  const row = await prisma.escalaClinica.findFirst({ where: { id: p.escalaId, deletedAt: null }, include: { atencion: atencionSelect } });
  if (!row) throw new AppError('Escala no encontrada', 404);
  exigirAbierta(row.atencion);
  const data: Prisma.EscalaClinicaUpdateInput = {};
  if (p.datos !== undefined) {
    if (!p.datos || typeof p.datos !== 'object') throw new AppError('Faltan los datos de la escala', 400, 'ESCALA_DATOS_REQUERIDOS');
    const datos = normalizarDatosEscala(row.tipo as TipoEscala, p.datos);
    data.datos = datos as Prisma.InputJsonValue;
    data.resultado = calcularResultadoEscala(row.tipo as TipoEscala, datos);
  }
  if (p.pie !== undefined) data.pie = assertPie(p.pie);
  await prisma.$transaction(async (tx) => {
    const n = await tx.escalaClinica.update({ where: { id: row.id }, data });
    await auditEnTx(tx, {
      ...ctxAudit(p), citaId: row.atencion.citaId, accion: 'editar_escala', entidad: 'escala_clinica', entidadId: row.id, sedeId: row.atencion.sedeId,
      antes: { tipo: row.tipo, pie: row.pie, resultado: row.resultado, datos: row.datos }, despues: { tipo: n.tipo, pie: n.pie, resultado: n.resultado, datos: n.datos },
    });
  });
  return getAtencionCompleta(row.atencion.id);
}

export async function eliminarEscala(p: Ctx & { escalaId: string }) {
  const row = await prisma.escalaClinica.findFirst({ where: { id: p.escalaId, deletedAt: null }, include: { atencion: atencionSelect } });
  if (!row) throw new AppError('Escala no encontrada', 404);
  exigirAbierta(row.atencion);
  await prisma.$transaction(async (tx) => {
    await tx.escalaClinica.update({ where: { id: row.id }, data: { deletedAt: new Date() } });
    await auditEnTx(tx, { ...ctxAudit(p), citaId: row.atencion.citaId, accion: 'eliminar_escala', entidad: 'escala_clinica', entidadId: row.id, sedeId: row.atencion.sedeId, antes: { tipo: row.tipo, resultado: row.resultado } });
  });
  return getAtencionCompleta(row.atencion.id);
}

// ─────────────────────────────────────────────────────────────────────────────
// 1.3 · Podograma (marcas sobre la silueta del pie)
// ─────────────────────────────────────────────────────────────────────────────
const PIES_PODOGRAMA = ['izquierdo', 'derecho'] as const;
// cirugia (cicatriz / operación previa) y riesgo (preúlcera, presión alta) son capas propias del podograma.
const TIPOS_LESION = ['hiperqueratosis', 'heloma', 'onicocriptosis', 'ulcera', 'fisura', 'micosis', 'ampolla', 'verruga', 'dolor', 'inflamacion', 'cirugia', 'riesgo', 'otro'] as const;

function assertPiePodograma(pie: string): string {
  const p = (pie ?? '').trim().toLowerCase();
  if (!PIES_PODOGRAMA.includes(p as (typeof PIES_PODOGRAMA)[number])) throw new AppError('Indica el pie (izquierdo o derecho)', 400, 'PIE_INVALIDO');
  return p;
}
// Silueta sobre la que se marca: planta (plantar) o dorso (uñas, empeine). Por defecto plantar.
const VISTAS_SILUETA = ['plantar', 'dorsal'] as const;
function assertVistaSilueta(v?: string | null): string {
  const s = (v ?? '').trim().toLowerCase() || 'plantar';
  if (!VISTAS_SILUETA.includes(s as (typeof VISTAS_SILUETA)[number])) throw new AppError('Vista de la silueta no válida (plantar o dorsal)', 400, 'VISTA_SILUETA_INVALIDA');
  return s;
}
function assertTipoLesion(tipo: string): string {
  const t = (tipo ?? '').trim().toLowerCase();
  if (!TIPOS_LESION.includes(t as (typeof TIPOS_LESION)[number])) throw new AppError(`Tipo de lesión no válido: ${tipo}`, 400, 'LESION_TIPO_INVALIDA');
  return t;
}
function assertCoord(v: unknown, eje: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1) throw new AppError(`Coordenada ${eje} fuera de rango (0..1)`, 400, 'COORDENADA_INVALIDA');
  return v;
}

export async function agregarMarca(p: Ctx & { atencionId: string; pie: string; vista?: string | null; x: number; y: number; zona?: string | null; tipoLesion: string; nota?: string | null }) {
  const at = await atencionOr404(p.atencionId);
  exigirAbierta(at);
  const pie = assertPiePodograma(p.pie);
  const vista = assertVistaSilueta(p.vista);
  const tipoLesion = assertTipoLesion(p.tipoLesion);
  const x = assertCoord(p.x, 'x');
  const y = assertCoord(p.y, 'y');
  const etiqueta = await etiquetaUsuario(prisma, p.usuarioId);
  const creado = await prisma.$transaction(async (tx) => {
    const row = await tx.marcaPodograma.create({
      data: { atencionId: at.id, pie, vista, x, y, zona: limpiar(p.zona), tipoLesion, nota: limpiar(p.nota), registradoPorUsuarioId: p.usuarioId ?? null, registradoEtiqueta: etiqueta },
    });
    await auditEnTx(tx, { ...ctxAudit(p), citaId: at.citaId, accion: 'agregar_marca_podograma', entidad: 'marca_podograma', entidadId: row.id, sedeId: at.sedeId, despues: { pie, vista, tipoLesion, x, y } });
    return row;
  });
  void creado;
  return getAtencionCompleta(at.id);
}

export async function editarMarca(p: Ctx & { marcaId: string; pie?: string; vista?: string | null; x?: number; y?: number; zona?: string | null; tipoLesion?: string; nota?: string | null }) {
  const row = await prisma.marcaPodograma.findFirst({ where: { id: p.marcaId, deletedAt: null }, include: { atencion: atencionSelect } });
  if (!row) throw new AppError('Marca no encontrada', 404);
  exigirAbierta(row.atencion);
  const data: Prisma.MarcaPodogramaUpdateInput = {};
  if (p.pie !== undefined) data.pie = assertPiePodograma(p.pie);
  if (p.vista !== undefined) data.vista = assertVistaSilueta(p.vista);
  if (p.tipoLesion !== undefined) data.tipoLesion = assertTipoLesion(p.tipoLesion);
  if (p.x !== undefined) data.x = assertCoord(p.x, 'x');
  if (p.y !== undefined) data.y = assertCoord(p.y, 'y');
  if (p.zona !== undefined) data.zona = limpiar(p.zona);
  if (p.nota !== undefined) data.nota = limpiar(p.nota);
  await prisma.$transaction(async (tx) => {
    const n = await tx.marcaPodograma.update({ where: { id: row.id }, data });
    await auditEnTx(tx, {
      ...ctxAudit(p), citaId: row.atencion.citaId, accion: 'editar_marca_podograma', entidad: 'marca_podograma', entidadId: row.id, sedeId: row.atencion.sedeId,
      antes: { pie: row.pie, vista: row.vista, tipoLesion: row.tipoLesion, x: row.x, y: row.y, zona: row.zona, nota: row.nota },
      despues: { pie: n.pie, vista: n.vista, tipoLesion: n.tipoLesion, x: n.x, y: n.y, zona: n.zona, nota: n.nota },
    });
  });
  return getAtencionCompleta(row.atencion.id);
}

export async function eliminarMarca(p: Ctx & { marcaId: string }) {
  const row = await prisma.marcaPodograma.findFirst({ where: { id: p.marcaId, deletedAt: null }, include: { atencion: atencionSelect } });
  if (!row) throw new AppError('Marca no encontrada', 404);
  exigirAbierta(row.atencion);
  await prisma.$transaction(async (tx) => {
    await tx.marcaPodograma.update({ where: { id: row.id }, data: { deletedAt: new Date() } });
    await auditEnTx(tx, { ...ctxAudit(p), citaId: row.atencion.citaId, accion: 'eliminar_marca_podograma', entidad: 'marca_podograma', entidadId: row.id, sedeId: row.atencion.sedeId, antes: { pie: row.pie, tipoLesion: row.tipoLesion } });
  });
  return getAtencionCompleta(row.atencion.id);
}

/** Membresías/paquetes de láser vivos del paciente (para ligar un procedimiento láser, 1.12). */
export async function paquetesLaserVivos(pacienteId: string) {
  const paquetes = await prisma.paquetePaciente.findMany({
    where: { pacienteId, activo: true, estado: 'ACTIVO' },
    select: { id: true, sesionesTotal: true, sesionesUsadas: true, vigenciaFin: true, paquete: { select: { nombre: true } }, servicioNuevo: { select: { nombre: true } } },
    orderBy: { creadoEn: 'desc' },
  });
  return paquetes.map((q) => ({
    id: q.id,
    nombre: q.paquete?.nombre ?? q.servicioNuevo?.nombre ?? 'Membresía',
    sesionesTotal: q.sesionesTotal,
    sesionesUsadas: q.sesionesUsadas,
    sesionesRestantes: Math.max(0, q.sesionesTotal - q.sesionesUsadas),
    vigenciaFin: q.vigenciaFin,
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// 1.3b · Imágenes del podograma (plataforma Baro) + anotaciones vectoriales
// El archivo NUNCA se modifica ni se borra físicamente (evidencia clínica, retención de HC);
// las anotaciones (trazos/textos en 0..1) viven en `anotaciones` y cada guardado se audita.
// ─────────────────────────────────────────────────────────────────────────────
export interface ArchivoSubido { path: string; originalname: string; mimetype: string; size: number }

// Las 4 vistas fijas que entrega la Baro. Máx. 1 imagen viva por (atención, vista): al subir otra
// a la misma vista, la anterior se REEMPLAZA (borrado suave, archivo conservado, auditado).
export const VISTAS_PODOGRAMA = ['frontal_izquierdo', 'frontal_derecho', 'posterior_izquierdo', 'posterior_derecho'] as const;
export type VistaPodograma = (typeof VISTAS_PODOGRAMA)[number];
function assertVista(v?: string | null): VistaPodograma | null {
  const s = limpiar(v)?.toLowerCase() ?? null;
  if (!s) return null;
  if (!VISTAS_PODOGRAMA.includes(s as VistaPodograma)) throw new AppError(`Vista de podograma no válida: ${v}`, 400, 'VISTA_INVALIDA');
  return s as VistaPodograma;
}

export async function registrarImagenPodograma(p: Ctx & { atencionId: string; archivo: ArchivoSubido; descripcion?: string | null; vista?: string | null }) {
  const at = await atencionOr404(p.atencionId);
  exigirAbierta(at);
  const vista = assertVista(p.vista);
  const etiqueta = await etiquetaUsuario(prisma, p.usuarioId);
  const ruta = rutaRelativaUpload(p.archivo.path);
  await prisma.$transaction(async (tx) => {
    if (vista) {
      const previa = await tx.imagenPodograma.findFirst({ where: { atencionId: at.id, vista, deletedAt: null }, select: { id: true, nombreArchivo: true } });
      if (previa) {
        await tx.imagenPodograma.update({ where: { id: previa.id }, data: { deletedAt: new Date() } });
        await auditEnTx(tx, { ...ctxAudit(p), citaId: at.citaId, accion: 'reemplazar_imagen_podograma', entidad: 'imagen_podograma', entidadId: previa.id, sedeId: at.sedeId, antes: { nombreArchivo: previa.nombreArchivo, vista } });
      }
    }
    const row = await tx.imagenPodograma.create({
      data: {
        atencionId: at.id, vista, nombreArchivo: (p.archivo.originalname || 'podograma').slice(0, 200), ruta, mime: p.archivo.mimetype,
        tamano: p.archivo.size, descripcion: limpiar(p.descripcion), subidoPorUsuarioId: p.usuarioId ?? null, subidoEtiqueta: etiqueta,
      },
    });
    await auditEnTx(tx, { ...ctxAudit(p), citaId: at.citaId, accion: 'subir_imagen_podograma', entidad: 'imagen_podograma', entidadId: row.id, sedeId: at.sedeId, despues: { nombreArchivo: row.nombreArchivo, mime: row.mime, tamano: row.tamano, vista } });
  });
  return getAtencionCompleta(at.id);
}

/** Bytes de una imagen del podograma (para servirla). */
export async function archivoImagenPodograma(imagenId: string) {
  const img = await prisma.imagenPodograma.findFirst({
    where: { id: imagenId, deletedAt: null },
    select: { id: true, ruta: true, mime: true, nombreArchivo: true, atencion: { select: { id: true, sedeId: true, pacienteId: true } } },
  });
  if (!img) throw new AppError('Imagen no encontrada', 404);
  const archivo = await leerArchivo(img.ruta);
  if (!archivo) throw new AppError('El archivo de la imagen no está disponible', 404, 'ARCHIVO_NO_DISPONIBLE');
  return { ...img, mime: archivo.mime, datos: archivo.datos };
}

const MAX_ANOTACIONES = 3000;
const MAX_PUNTOS_TRAZO = 5000;
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const esCoord = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const redondear = (v: number) => Math.round(v * 10000) / 10000;
const invalida = (m: string) => new AppError(m, 400, 'ANOTACIONES_INVALIDAS');

/** Sanea la capa de anotaciones: solo trazos y textos con coordenadas 0..1, colores hex y tamaños acotados. */
export function validarAnotaciones(raw: unknown): Prisma.InputJsonValue {
  if (!Array.isArray(raw)) throw invalida('Las anotaciones deben ser una lista');
  if (raw.length > MAX_ANOTACIONES) throw invalida(`Demasiadas anotaciones (máx. ${MAX_ANOTACIONES})`);
  const out: Record<string, unknown>[] = [];
  for (const a of raw) {
    if (!a || typeof a !== 'object') throw invalida('Anotación mal formada');
    const o = a as Record<string, unknown>;
    const color = typeof o.color === 'string' && COLOR_RE.test(o.color) ? o.color.toLowerCase() : '#ef4444';
    if (o.tipo === 'trazo') {
      const puntos = Array.isArray(o.puntos) ? o.puntos : [];
      if (puntos.length < 1 || puntos.length > MAX_PUNTOS_TRAZO) throw invalida('Trazo sin puntos o demasiado largo');
      const limpios = puntos.map((pt) => {
        if (!Array.isArray(pt) || !esCoord(pt[0]) || !esCoord(pt[1])) throw invalida('Punto fuera de la imagen');
        return [redondear(pt[0]), redondear(pt[1])];
      });
      const grosor = typeof o.grosor === 'number' && o.grosor >= 1 && o.grosor <= 40 ? Math.round(o.grosor) : 4;
      // Significado opcional del trazo (qué representa: callo, uñero, dolor…) y un detalle corto.
      const tipoLesion = typeof o.tipoLesion === 'string' && TIPOS_LESION.includes(o.tipoLesion as (typeof TIPOS_LESION)[number]) ? o.tipoLesion : undefined;
      const nota = typeof o.nota === 'string' && o.nota.trim() ? o.nota.trim().slice(0, 200) : undefined;
      out.push({ tipo: 'trazo', color, grosor, puntos: limpios, ...(tipoLesion ? { tipoLesion } : {}), ...(nota ? { nota } : {}) });
    } else if (o.tipo === 'texto') {
      if (!esCoord(o.x) || !esCoord(o.y)) throw invalida('Texto fuera de la imagen');
      const texto = typeof o.texto === 'string' ? o.texto.trim().slice(0, 200) : '';
      if (!texto) throw invalida('Texto vacío');
      out.push({ tipo: 'texto', x: redondear(o.x), y: redondear(o.y), texto, color });
    } else {
      throw invalida('Tipo de anotación no válido');
    }
  }
  return out as unknown as Prisma.InputJsonValue;
}

export async function guardarAnotacionesPodograma(p: Ctx & { imagenId: string; anotaciones: unknown }) {
  const img = await prisma.imagenPodograma.findFirst({ where: { id: p.imagenId, deletedAt: null }, include: { atencion: atencionSelect } });
  if (!img) throw new AppError('Imagen no encontrada', 404);
  exigirAbierta(img.atencion);
  const anotaciones = validarAnotaciones(p.anotaciones);
  const antes = Array.isArray(img.anotaciones) ? img.anotaciones.length : 0;
  const despues = (anotaciones as unknown[]).length;
  await prisma.$transaction(async (tx) => {
    await tx.imagenPodograma.update({ where: { id: img.id }, data: { anotaciones } });
    await auditEnTx(tx, { ...ctxAudit(p), citaId: img.atencion.citaId, accion: 'anotar_podograma', entidad: 'imagen_podograma', entidadId: img.id, sedeId: img.atencion.sedeId, antes: { anotaciones: antes }, despues: { anotaciones: despues } });
  });
  return getAtencionCompleta(img.atencion.id);
}

/**
 * Modo "Pintar" de la silueta: reemplaza la capa de trazos de un pie en una vista (planta/dorso).
 * Mismo formato y validación que las anotaciones de la Baro. Una fila por (atención, vista, pie):
 * se hace upsert; vaciar = guardar lista vacía. Cada guardado se audita (dibujar_silueta).
 */
export async function guardarDibujoSilueta(p: Ctx & { atencionId: string; vista: string; pie: string; anotaciones: unknown }) {
  const at = await atencionOr404(p.atencionId);
  exigirAbierta(at);
  const vista = assertVistaSilueta(p.vista);
  const pie = assertPiePodograma(p.pie);
  const anotaciones = validarAnotaciones(p.anotaciones);
  const trazos = (anotaciones as unknown[]).length;
  const etiqueta = await etiquetaUsuario(prisma, p.usuarioId);
  const clave = { atencionId_vista_pie: { atencionId: at.id, vista, pie } };
  await prisma.$transaction(async (tx) => {
    const previo = await tx.dibujoSilueta.findUnique({ where: clave, select: { anotaciones: true } });
    const row = await tx.dibujoSilueta.upsert({
      where: clave,
      create: { atencionId: at.id, vista, pie, anotaciones, registradoPorUsuarioId: p.usuarioId ?? null, registradoEtiqueta: etiqueta },
      update: { anotaciones, registradoPorUsuarioId: p.usuarioId ?? null, registradoEtiqueta: etiqueta, deletedAt: null },
    });
    const antes = previo && Array.isArray(previo.anotaciones) ? previo.anotaciones.length : 0;
    await auditEnTx(tx, { ...ctxAudit(p), citaId: at.citaId, accion: 'dibujar_silueta', entidad: 'dibujo_silueta', entidadId: row.id, sedeId: at.sedeId, antes: { trazos: antes }, despues: { vista, pie, trazos } });
  });
  return getAtencionCompleta(at.id);
}

// ─────────────────────────────────────────────────────────────────────────────
// MAPA CORPORAL 3D (24-nov-2026, Fisioterapia): zonas del cuerpo marcadas con lo que tienen (dolor, inflamación, edema,
// sensibilidad, desgarro, tensión, punto gatillo). Se guarda como una capa más de `dibujos_silueta` (vista «cuerpo3d», una por
// atención): sin tablas nuevas. Guardar = reemplazar la lista (auditado). Las zonas son ids del modelo de la pantalla.
// ─────────────────────────────────────────────────────────────────────────────
export const VISTA_CUERPO_3D = 'cuerpo3d';
const PIE_CUERPO_3D = 'cuerpo';
export const TIPOS_MARCA_CORPORAL = ['dolor', 'inflamacion', 'edema', 'sensibilidad', 'desgarro', 'tension', 'punto_gatillo'] as const;
/**
 * `puntos` (25-nov-2026) = lo PINTADO con el pincel dentro de la zona, como en el podograma: x, y, z, radio en milímetros del modelo,
 * de cuatro en cuatro. Sin `puntos` el hallazgo es de la zona completa.
 */
export interface MarcaCorporal {
  zona: string; tipo: (typeof TIPOS_MARCA_CORPORAL)[number]; intensidad?: number | null; nota?: string | null; puntos?: number[] | null;
  /** Capa del modelo donde se marcó: sin valor = cuerpo con piel; 'musculos' = músculos y huesos (los `puntos` son de ESE modelo). */
  capa?: 'musculos' | null;
  /** Músculos / huesos que tocó el pincel en la capa de músculos (nombres para mostrar). */
  estructuras?: string[] | null;
}

export async function guardarMapaCorporal(p: Ctx & { atencionId: string; marcas: MarcaCorporal[] }) {
  const at = await atencionOr404(p.atencionId);
  exigirAbierta(at);
  // Una marca por capa, zona y tipo (la última gana): pintar dos veces lo mismo no duplica.
  const unicas = [...new Map(p.marcas.map((m) => [`${m.capa ?? ''}|${m.zona}|${m.tipo}`, {
    zona: m.zona, tipo: m.tipo, intensidad: m.intensidad ?? null, nota: m.nota?.trim() || null,
    ...(m.puntos?.length ? { puntos: m.puntos } : {}),
    ...(m.capa ? { capa: m.capa } : {}),
    ...(m.estructuras?.length ? { estructuras: m.estructuras } : {}),
  }])).values()];
  const etiqueta = await etiquetaUsuario(prisma, p.usuarioId);
  const clave = { atencionId_vista_pie: { atencionId: at.id, vista: VISTA_CUERPO_3D, pie: PIE_CUERPO_3D } };
  await prisma.$transaction(async (tx) => {
    const previo = await tx.dibujoSilueta.findUnique({ where: clave, select: { anotaciones: true } });
    const row = await tx.dibujoSilueta.upsert({
      where: clave,
      create: { atencionId: at.id, vista: VISTA_CUERPO_3D, pie: PIE_CUERPO_3D, anotaciones: unicas, registradoPorUsuarioId: p.usuarioId ?? null, registradoEtiqueta: etiqueta },
      update: { anotaciones: unicas, registradoPorUsuarioId: p.usuarioId ?? null, registradoEtiqueta: etiqueta, deletedAt: null },
    });
    const antes = previo && Array.isArray(previo.anotaciones) ? previo.anotaciones.length : 0;
    await auditEnTx(tx, { ...ctxAudit(p), citaId: at.citaId, accion: 'mapa_corporal', entidad: 'dibujo_silueta', entidadId: row.id, sedeId: at.sedeId, antes: { marcas: antes }, despues: { marcas: unicas.length, pintadas: unicas.filter((m) => 'puntos' in m).length, conEscala: unicas.filter((m) => m.intensidad != null).length, zonas: [...new Set(unicas.map((m) => m.zona))] } });
  });
  return getAtencionCompleta(at.id);
}

// ─────────────────────────────────────────────────────────────────────────────
// Bandeja del día (ronda del médico): atenciones abiertas para cerrar en lote + abandono
// ─────────────────────────────────────────────────────────────────────────────
/** Cierre inteligente (misma regla que el front): qué le falta a una atención. Aviso, no bloqueo. */
// Mismos textos que la pantalla (apps/web/src/utils/faltantesAtencion.ts): si se cambia uno, cambiar el otro.
export function faltantesDeAtencion(a: {
  diagnosticos: { principal: boolean }[]; notas: unknown[]; procedimientos: unknown[];
  marcasPodograma: unknown[]; imagenesPodograma: unknown[]; recetas: { estado?: string }[];
  dibujosSilueta?: { vista?: string; anotaciones: unknown }[]; dibujado?: boolean; motivoConsulta?: string | null;
  fisio?: boolean; // 24-nov-2026: Fisioterapia no emite receta ni usa el podograma como registro principal
  sinEscala?: number; // Fisioterapia: hallazgos del mapa corporal sin su escala (si no viene, se cuenta de dibujosSilueta)
}): string[] {
  const f: string[] = [];
  if (a.motivoConsulta !== undefined && !(a.motivoConsulta ?? '').trim()) f.push('Falta el motivo de consulta');
  if (!a.diagnosticos.length) f.push('Sin diagnóstico');
  else if (!a.diagnosticos.some((d) => d.principal)) f.push('Sin diagnóstico principal');
  if (!a.notas.length) f.push('Sin nota de evolución');
  if (!a.procedimientos.length) f.push('Sin procedimiento (si hubo tratamiento)');
  const dibujado = a.dibujado ?? (a.dibujosSilueta ?? []).some((d) => Array.isArray(d.anotaciones) && d.anotaciones.length > 0);
  if (a.fisio) {
    if (!dibujado) f.push('Mapa corporal sin marcar');
    // La escala va por punto: se avisa de los hallazgos que quedaron sin su escala (EVA / intensidad).
    const sinEscala = a.sinEscala ?? (a.dibujosSilueta ?? []).filter((d) => d.vista === VISTA_CUERPO_3D)
      .flatMap((d) => (Array.isArray(d.anotaciones) ? d.anotaciones : [])).filter((m) => (m as { intensidad?: number | null } | null)?.intensidad == null).length;
    if (sinEscala) f.push(sinEscala === 1 ? '1 hallazgo del mapa corporal sin escala' : `${sinEscala} hallazgos del mapa corporal sin escala`);
    return f;
  }
  if (!a.marcasPodograma.length && !a.imagenesPodograma.length && !dibujado) f.push('Podograma vacío');
  // Una receta anulada no cuenta como receta.
  if (!a.recetas.some((r) => r.estado === undefined || r.estado === 'emitida')) f.push('Sin receta ni indicaciones');
  return f;
}

export async function bandejaDelDia(p: { sedeIds: string[] | null; profesionalId?: string | null; diasSinVolver?: number }) {
  const porSede = p.sedeIds ? { sedeId: { in: p.sedeIds } } : {};
  const abiertas = await prisma.atencionClinica.findMany({
    where: { estado: 'abierta', ...porSede, ...(p.profesionalId ? { profesionalId: p.profesionalId } : {}) },
    orderBy: [{ fecha: 'desc' }, { creadoEn: 'desc' }],
    take: 200,
    include: {
      paciente: { select: { id: true, nombres: true, apellidoPaterno: true, apellidoMaterno: true, numeroDocumento: true } },
      cita: { select: { id: true, horaInicio: true, estado: true } },
      servicio: { select: { nombre: true, color: true } },
      sede: { select: { nombre: true } },
      profesional: { select: { nombres: true, apellidos: true, tipo: true } },
      notas: { where: { deletedAt: null }, select: { id: true } },
      diagnosticos: { where: { deletedAt: null }, select: { principal: true } },
      procedimientos: { where: { deletedAt: null }, select: { id: true } },
      marcasPodograma: { where: { deletedAt: null }, select: { id: true } },
      imagenesPodograma: { where: { deletedAt: null }, select: { id: true } },
      recetas: { select: { id: true, estado: true } },
    },
  });
  // Dibujos NO vacíos de esas atenciones: solo los ids (sin traer los trazos, que pesan).
  const idsAbiertas = abiertas.map((a) => a.id);
  const conDibujo = new Set(
    idsAbiertas.length
      ? (await prisma.$queryRaw<{ atencionId: string }[]>`
          SELECT DISTINCT "atencionId" FROM dibujos_silueta
          WHERE "atencionId" = ANY(${idsAbiertas}::uuid[]) AND "deletedAt" IS NULL AND jsonb_array_length(anotaciones) > 0`
        ).map((r) => r.atencionId)
      : [],
  );
  // Fisioterapia: hallazgos del mapa corporal que quedaron sin su escala (se cuentan en la base, sin traer lo pintado).
  const sinEscalaPor = new Map(
    idsAbiertas.length
      ? (await prisma.$queryRaw<{ atencionId: string; n: number }[]>`
          SELECT d."atencionId", count(*)::int AS n FROM dibujos_silueta d, jsonb_array_elements(d.anotaciones) m
          WHERE d."atencionId" = ANY(${idsAbiertas}::uuid[]) AND d."deletedAt" IS NULL AND d.vista = ${VISTA_CUERPO_3D}
            AND (m->>'intensidad') IS NULL
          GROUP BY d."atencionId"`
        ).map((r) => [r.atencionId, r.n] as const)
      : [],
  );

  // Abandono: paquete activo con sesiones pendientes, última cita completada hace > N días y sin cita futura.
  // «Hoy» y el límite se cuentan en fechas de Lima (las citas guardan la fecha de calendario).
  const dias = p.diasSinVolver ?? 45;
  const hoyStr = hoyLimaStr();
  const hoy = fechaDb(hoyStr);
  const limite = new Date(hoy.getTime() - dias * 86_400_000);
  const paquetes = await prisma.paquetePaciente.findMany({
    where: { activo: true, estado: 'ACTIVO', ...porSede, sesionesUsadas: { lt: prisma.paquetePaciente.fields.sesionesTotal } },
    select: {
      id: true, sesionesTotal: true, sesionesUsadas: true, pacienteId: true, paquete: { select: { nombre: true } },
      paciente: { select: { id: true, nombres: true, apellidoPaterno: true, apellidoMaterno: true, telefono: true } },
    },
    take: 2000,
  });
  const ids = [...new Set(paquetes.map((q) => q.pacienteId))];
  const [ultimas, futuras] = ids.length
    ? await Promise.all([
        prisma.cita.groupBy({ by: ['pacienteId'], where: { pacienteId: { in: ids }, deletedAt: null, estado: 'completada' }, _max: { fecha: true } }),
        prisma.cita.findMany({ where: { pacienteId: { in: ids }, deletedAt: null, fecha: { gte: hoy }, estado: { in: ['agendada', 'confirmada'] } }, select: { pacienteId: true }, distinct: ['pacienteId'] }),
      ])
    : [[], []];
  const conFutura = new Set(futuras.map((c) => c.pacienteId));
  const ultimaPor = new Map(ultimas.map((u) => [u.pacienteId, u._max.fecha]));
  const sinVolver = paquetes
    .filter((q) => { const u = ultimaPor.get(q.pacienteId); return !!u && u < limite && !conFutura.has(q.pacienteId); })
    .map((q) => {
      const u = ultimaPor.get(q.pacienteId) as Date;
      return { paquetePacienteId: q.id, paquete: q.paquete?.nombre ?? 'Paquete', paciente: q.paciente, sesionesRestantes: q.sesionesTotal - q.sesionesUsadas, ultimaCita: u, diasSinVenir: Math.round((hoy.getTime() - u.getTime()) / 86_400_000) };
    })
    .sort((a, b) => b.diasSinVenir - a.diasSinVenir)
    .slice(0, 100);

  return {
    diasSinVolver: dias,
    abiertas: abiertas.map((a) => ({
      id: a.id, fecha: a.fecha, citaId: a.cita.id, horaInicio: a.cita.horaInicio, motivoConsulta: a.motivoConsulta,
      paciente: a.paciente, servicio: a.servicio, sede: a.sede, profesional: a.profesional,
      totales: { notas: a.notas.length, diagnosticos: a.diagnosticos.length, procedimientos: a.procedimientos.length, recetas: a.recetas.filter((r) => r.estado === 'emitida').length },
      faltantes: faltantesDeAtencion({ ...a, dibujado: conDibujo.has(a.id), fisio: a.profesional?.tipo === 'fisioterapeuta', sinEscala: sinEscalaPor.get(a.id) ?? 0 }),
    })),
    sinVolver,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 1.8 · Fotos clínicas por atención y zona + antes/después por paciente (1.9, parte 1)
// Archivo fuera del alcance público, entrega por endpoint autenticado, borrado suave.
// ─────────────────────────────────────────────────────────────────────────────
const CATEGORIAS_FOTO = ['lesion', 'calzado', 'otro'] as const;
export interface CamposFoto { pie?: string | null; zona?: string | null; categoria?: string | null; descripcion?: string | null; tomadaEn?: string | null }
function assertCategoriaFoto(c?: string | null): string {
  const v = limpiar(c)?.toLowerCase() ?? 'lesion';
  if (!CATEGORIAS_FOTO.includes(v as (typeof CATEGORIAS_FOTO)[number])) throw new AppError(`Categoría de foto no válida: ${c}`, 400, 'FOTO_CATEGORIA_INVALIDA');
  return v;
}
const fotoSelect = { id: true, atencionId: true, pie: true, zona: true, categoria: true, descripcion: true, mime: true, tamano: true, tomadaEn: true, subidoEtiqueta: true, creadoEn: true } as const;

export async function registrarFotoClinica(p: Ctx & CamposFoto & { atencionId: string; archivo: ArchivoSubido }) {
  const at = await atencionOr404(p.atencionId);
  exigirAbierta(at);
  const etiqueta = await etiquetaUsuario(prisma, p.usuarioId);
  const ruta = rutaRelativaUpload(p.archivo.path);
  const tomada = p.tomadaEn ? new Date(p.tomadaEn) : new Date();
  await prisma.$transaction(async (tx) => {
    const row = await tx.fotoClinica.create({
      data: {
        atencionId: at.id, pacienteId: at.pacienteId, pie: assertPie(p.pie), zona: limpiar(p.zona), categoria: assertCategoriaFoto(p.categoria),
        descripcion: limpiar(p.descripcion), ruta, mime: p.archivo.mimetype, tamano: p.archivo.size,
        tomadaEn: Number.isNaN(tomada.getTime()) ? new Date() : tomada, subidoPorUsuarioId: p.usuarioId ?? null, subidoEtiqueta: etiqueta,
      },
    });
    await auditEnTx(tx, { ...ctxAudit(p), citaId: at.citaId, accion: 'subir_foto_clinica', entidad: 'foto_clinica', entidadId: row.id, sedeId: at.sedeId, despues: { zona: row.zona, pie: row.pie, categoria: row.categoria, tamano: row.tamano } });
  });
  return getAtencionCompleta(at.id);
}

/** Bytes de una foto clínica (para servirla). */
export async function archivoFotoClinica(fotoId: string) {
  const f = await prisma.fotoClinica.findFirst({ where: { id: fotoId, deletedAt: null }, select: { id: true, ruta: true, mime: true, atencion: { select: { id: true, sedeId: true, pacienteId: true } } } });
  if (!f) throw new AppError('Foto no encontrada', 404);
  const archivo = await leerArchivo(f.ruta);
  if (!archivo) throw new AppError('El archivo de la foto no está disponible', 404, 'ARCHIVO_NO_DISPONIBLE');
  return { ...f, mime: archivo.mime, datos: archivo.datos };
}

export async function editarFotoClinica(p: Ctx & CamposFoto & { fotoId: string }) {
  const f = await prisma.fotoClinica.findFirst({ where: { id: p.fotoId, deletedAt: null }, include: { atencion: atencionSelect } });
  if (!f) throw new AppError('Foto no encontrada', 404);
  exigirAbierta(f.atencion);
  const data: Prisma.FotoClinicaUpdateInput = {};
  if (p.pie !== undefined) data.pie = assertPie(p.pie);
  if (p.zona !== undefined) data.zona = limpiar(p.zona);
  if (p.categoria !== undefined) data.categoria = assertCategoriaFoto(p.categoria);
  if (p.descripcion !== undefined) data.descripcion = limpiar(p.descripcion);
  await prisma.$transaction(async (tx) => {
    const n = await tx.fotoClinica.update({ where: { id: f.id }, data });
    await auditEnTx(tx, {
      ...ctxAudit(p), citaId: f.atencion.citaId, accion: 'editar_foto_clinica', entidad: 'foto_clinica', entidadId: f.id, sedeId: f.atencion.sedeId,
      antes: { zona: f.zona, pie: f.pie, categoria: f.categoria, descripcion: f.descripcion }, despues: { zona: n.zona, pie: n.pie, categoria: n.categoria, descripcion: n.descripcion },
    });
  });
  return getAtencionCompleta(f.atencion.id);
}

export async function eliminarFotoClinica(p: Ctx & { fotoId: string }) {
  const f = await prisma.fotoClinica.findFirst({ where: { id: p.fotoId, deletedAt: null }, include: { atencion: atencionSelect } });
  if (!f) throw new AppError('Foto no encontrada', 404);
  exigirAbierta(f.atencion);
  await prisma.$transaction(async (tx) => {
    await tx.fotoClinica.update({ where: { id: f.id }, data: { deletedAt: new Date() } });
    await auditEnTx(tx, { ...ctxAudit(p), citaId: f.atencion.citaId, accion: 'eliminar_foto_clinica', entidad: 'foto_clinica', entidadId: f.id, sedeId: f.atencion.sedeId, antes: { zona: f.zona, pie: f.pie } });
  });
  return getAtencionCompleta(f.atencion.id);
}

/** Todas las fotos del paciente (cruza atenciones) para el antes/después; filtrable por zona. */
export async function fotosDePaciente(pacienteId: string, zona?: string | null) {
  return prisma.fotoClinica.findMany({
    where: { pacienteId, deletedAt: null, ...(zona ? { zona: { equals: zona, mode: 'insensitive' } } : {}) },
    orderBy: { tomadaEn: 'asc' },
    select: { ...fotoSelect, atencion: { select: { fecha: true, servicio: { select: { nombre: true } } } } },
  });
}

/** Borrado SUAVE: la fila y el archivo se conservan (retención de HC); deja de listarse. */
export async function eliminarImagenPodograma(p: Ctx & { imagenId: string }) {
  const img = await prisma.imagenPodograma.findFirst({ where: { id: p.imagenId, deletedAt: null }, include: { atencion: atencionSelect } });
  if (!img) throw new AppError('Imagen no encontrada', 404);
  exigirAbierta(img.atencion);
  await prisma.$transaction(async (tx) => {
    await tx.imagenPodograma.update({ where: { id: img.id }, data: { deletedAt: new Date() } });
    await auditEnTx(tx, { ...ctxAudit(p), citaId: img.atencion.citaId, accion: 'eliminar_imagen_podograma', entidad: 'imagen_podograma', entidadId: img.id, sedeId: img.atencion.sedeId, antes: { nombreArchivo: img.nombreArchivo } });
  });
  return getAtencionCompleta(img.atencion.id);
}
