import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { requireAuth, requirePermiso, requireRol, assertSede, puedeTodasLasSedes, AuthPayload } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { filtroFechaVisor, filtroSedeVisor, puedeTodasSedesVisor } from '../utils/rangoVisor';
import * as hc from '../services/historiaClinicaService';
import * as b3 from '../services/bloque3Service';
import * as fp from '../services/fichaPreviaService';
import * as pl from '../services/plantillasService';
import { subirImagenPodograma, validarImagenPodogramaReal, subirFotoClinica, validarFotoClinicaReal, rutaRelativaUpload } from '../middleware/uploadPodograma';
import { borrarArchivo } from '../services/almacenArchivos';
import { nuevoPdf } from '../services/pdfComun';
import * as resumen from '../services/resumenPacienteService';
import { escribirResumenPacientePdf } from '../services/resumenPacientePdf';
import { escribirHistoriaPdf, cargarFotosPdf } from '../services/historiaPdf';
import * as tf from '../services/tratamientoFisio';
import { escribirEvaluacionFisioPdf } from '../services/evaluacionFisioPdf';
import * as cs from '../services/consentimientoService';
import * as ctl from '../services/controlService';
import { enviarAvisoCoordinacion, enviarRecordatoriosPacientes } from '../services/avisosControles';
import { registrarAudit } from '../services/audit';
import { escribirConsentimientoPdf } from '../services/consentimientoPdf';
import * as cons from '../services/constanciaService';
import * as erp from '../services/historiaErpService';
import * as v2 from '../services/hcV2Service';
import { generarExcelVisor } from '../services/visorExcelService';
import { escribirConstanciaPdf } from '../services/constanciaPdf';
import { qrPng, urlVerificacionReceta } from '../services/pdfComun';
import { filtroRecetaMedica, ocultarRecetasMedicas, puedeVerRecetaMedica } from '../services/recetaVisibilidad';
import { esRolMedico } from '../utils/rolesMedico';

// ─── Historia clínica (Fase 1) ────────────────────────────────────────────────
// Todas las rutas exigen usuario + permiso (`requirePermiso`, nunca `requireAcceso`: las API keys
// no alcanzan datos clínicos). Lecturas de contenido clínico se AUDITAN (`ver_hc`); el
// `resumen` por cita no (no expone contenido). Escrituras devuelven la entidad completa.
const router = Router();
// La receta médica solo la ven admin, coordinación y médico: filtro en TODA respuesta del router.
router.use(filtroRecetaMedica);

// Un MÉDICO ve todas las historias, pero solo escribe en las atenciones de SUS citas (26-sep-2026): si la cita ya tiene
// otro médico, la atención es de solo lectura para él (notas, diagnósticos, procedimientos, escalas, podograma, fotos,
// consentimientos, constancias, cerrar/reabrir…). Sin médico en la cita, cualquiera puede (y al atender se la toma).
const UUID_RE = '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})';
const atencionDe = (buscar: (id: string) => Promise<{ atencionId: string | null } | null>) => async (id: string) => (await buscar(id))?.atencionId ?? null;
const RUTAS_DE_ATENCION: [RegExp, (id: string) => Promise<string | null>][] = [
  [new RegExp(`^/atenciones/${UUID_RE}(/|$)`, 'i'), async (id) => id],
  [new RegExp(`^/notas/${UUID_RE}$`, 'i'), atencionDe((id) => prisma.notaEvolucion.findUnique({ where: { id }, select: { atencionId: true } }))],
  [new RegExp(`^/diagnosticos/${UUID_RE}$`, 'i'), atencionDe((id) => prisma.diagnosticoAtencion.findUnique({ where: { id }, select: { atencionId: true } }))],
  [new RegExp(`^/procedimientos/${UUID_RE}$`, 'i'), atencionDe((id) => prisma.procedimientoAtencion.findUnique({ where: { id }, select: { atencionId: true } }))],
  [new RegExp(`^/escalas/${UUID_RE}$`, 'i'), atencionDe((id) => prisma.escalaClinica.findUnique({ where: { id }, select: { atencionId: true } }))],
  [new RegExp(`^/marcas/${UUID_RE}$`, 'i'), atencionDe((id) => prisma.marcaPodograma.findUnique({ where: { id }, select: { atencionId: true } }))],
  [new RegExp(`^/podograma/imagenes/${UUID_RE}(/|$)`, 'i'), atencionDe((id) => prisma.imagenPodograma.findUnique({ where: { id }, select: { atencionId: true } }))],
  [new RegExp(`^/fotos/${UUID_RE}$`, 'i'), atencionDe((id) => prisma.fotoClinica.findUnique({ where: { id }, select: { atencionId: true } }))],
  [new RegExp(`^/constancias/${UUID_RE}(/|$)`, 'i'), atencionDe((id) => prisma.constanciaClinica.findUnique({ where: { id }, select: { atencionId: true } }))],
  [new RegExp(`^/consentimientos/${UUID_RE}(/|$)`, 'i'), atencionDe((id) => prisma.consentimientoInformado.findUnique({ where: { id }, select: { atencionId: true } }))],
];
async function soloSusAtencionesSiEsMedico(req: Request, _res: Response, next: NextFunction) {
  try {
    const u = req.user as AuthPayload | undefined;
    if (!u || !esRolMedico(u.rol) || req.method === 'GET') return next();
    for (const [re, aAtencion] of RUTAS_DE_ATENCION) {
      const m = re.exec(req.path);
      if (!m) continue;
      const atencionId = await aAtencion(m[1]!);
      if (!atencionId) break;
      const at = await prisma.atencionClinica.findUnique({
        where: { id: atencionId },
        select: { cita: { select: { id: true, medicoId: true, medico: { select: { nombres: true, apellidos: true } } } } },
      });
      const medico = at?.cita.medicoId && at.cita.medicoId !== u.profesionalId ? at.cita.medico : null;
      if (medico) {
        throw new AppError(`Esta atención es de ${medico.nombres} ${medico.apellidos}: puedes verla, pero no modificarla`, 403, 'ATENCION_DE_OTRO_MEDICO');
      }
      // 10-oct-2026: el médico que registra en una atención cuya cita no tiene médico queda como su médico.
      if (at && !at.cita.medicoId) {
        const citaId = at.cita.id;
        await prisma.$transaction((tx) => hc.tomarMedicoAlAtenderEnTx(tx, { ...ctx(req), citaId }));
      }
      break;
    }
    next();
  } catch (e) {
    next(e);
  }
}

const verHc = [requireAuth, requirePermiso('hc.ver')];
const registrar = [requireAuth, requirePermiso('hc.registrar'), soloSusAtencionesSiEsMedico];
const anular = [requireAuth, requirePermiso('hc.anular')];

const ctx = (req: Request) => ({ usuarioId: req.user?.userId, ip: req.ip, userAgent: req.headers['user-agent'] as string | undefined });
const user = (req: Request) => req.user as AuthPayload;

const texto = (max: number) => z.string().trim().max(max).nullable().optional();
const uuid = z.string().uuid();

// GET /historia-clinica/paciente/:pacienteId/pdf?fotos=1 — COPIA COMPLETA de la historia (7.6).
// Mismo candado que ver la historia (hc.ver + acceso al paciente); se audita como `exportar_hc`.
router.get('/paciente/:pacienteId/pdf', ...verHc, async (req, res) => {
  const pacienteId = uuid.parse(req.params.pacienteId);
  await hc.assertAccesoPaciente(user(req), pacienteId);
  const crudo = await hc.historiaParaPdf(pacienteId);
  const datos = puedeVerRecetaMedica(req) ? crudo : ocultarRecetasMedicas(crudo);
  await hc.auditarLecturaHC({ ...ctx(req), pacienteId, origen: 'hc_pdf' });
  const conFotos = req.query.fotos === '1';
  const imagenes = conFotos ? await cargarFotosPdf(datos) : undefined;
  const doc = nuevoPdf(`Historia clínica ${String(datos.historia.numero).padStart(6, '0')}`);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="historia-clinica-${String(datos.historia.numero).padStart(6, '0')}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  doc.pipe(res);
  escribirHistoriaPdf(doc, datos, { fotos: conFotos, imagenes });
  doc.end();
});

const abrirSchema = z.object({
  citaId: uuid,
  motivoConsulta: z.string().trim().max(500).optional(), // 26-sep-2026: opcional al abrir (se llena después)
  profesionalId: uuid.nullable().optional(),
});
const editarAtencionSchema = z.object({
  motivoConsulta: z.string().trim().max(500).optional(),
  anamnesis: z.string().trim().max(5000).nullable().optional(),
  profesionalId: uuid.nullable().optional(),
});
const notaSchema = z.object({
  tipo: z.enum(['evolucion', 'procedimiento', 'indicacion', 'observacion', 'procedimiento_preventivo']).optional(),
  subjetivo: texto(5000), objetivo: texto(5000), apreciacion: texto(5000), plan: texto(5000), texto: texto(5000),
  profesionalId: uuid.nullable().optional(),
});
const dxSchema = z.object({
  cie10Codigo: z.string().trim().min(3).max(10),
  tipo: z.enum(['presuntivo', 'definitivo']).optional(),
  principal: z.boolean().optional(),
  observacion: texto(500),
});
const dxEditarSchema = dxSchema.partial();
const antecedenteSchema = z.object({
  tipo: z.enum(['patologico', 'quirurgico', 'familiar', 'farmacologico', 'habito', 'otro']),
  descripcion: z.string().trim().min(2).max(1000),
  sedeId: uuid.nullable().optional(),
});
const antecedenteEditarSchema = z.object({
  tipo: z.enum(['patologico', 'quirurgico', 'familiar', 'farmacologico', 'habito', 'otro']).optional(),
  descripcion: z.string().trim().min(2).max(1000).optional(),
  activo: z.boolean().optional(),
});
const alergiaSchema = z.object({
  sustancia: z.string().trim().min(2).max(200),
  reaccion: texto(500),
  severidad: z.enum(['leve', 'moderada', 'severa']).optional(),
  sedeId: uuid.nullable().optional(),
});
const alergiaEditarSchema = z.object({
  sustancia: z.string().trim().min(2).max(200).optional(),
  reaccion: texto(500),
  severidad: z.enum(['leve', 'moderada', 'severa']).optional(),
  activa: z.boolean().optional(),
});

async function sedeDeAtencion(atencionId: string): Promise<{ sedeId: string; pacienteId: string }> {
  const at = await prisma.atencionClinica.findUnique({ where: { id: atencionId }, select: { sedeId: true, pacienteId: true } });
  if (!at) throw new AppError('Atención no encontrada', 404);
  return at;
}
async function sedeDeNota(notaId: string) {
  const n = await prisma.notaEvolucion.findUnique({ where: { id: notaId }, select: { atencion: { select: { sedeId: true } } } });
  if (!n) throw new AppError('Nota no encontrada', 404);
  return n.atencion.sedeId;
}
async function sedeDeDx(id: string) {
  const d = await prisma.diagnosticoAtencion.findUnique({ where: { id }, select: { atencion: { select: { sedeId: true } } } });
  if (!d) throw new AppError('Diagnóstico no encontrado', 404);
  return d.atencion.sedeId;
}
async function pacienteDeAntecedente(id: string) {
  const a = await prisma.antecedentePaciente.findUnique({ where: { id }, select: { historiaClinica: { select: { pacienteId: true } } } });
  if (!a) throw new AppError('Antecedente no encontrado', 404);
  return a.historiaClinica.pacienteId;
}
async function pacienteDeAlergia(id: string) {
  const a = await prisma.alergiaPaciente.findUnique({ where: { id }, select: { historiaClinica: { select: { pacienteId: true } } } });
  if (!a) throw new AppError('Alergia no encontrada', 404);
  return a.historiaClinica.pacienteId;
}

// ─── Lecturas ─────────────────────────────────────────────────────────────────
// GET /historia-clinica/paciente/:pacienteId — HC completa (audita ver_hc)
router.get('/paciente/:pacienteId', ...verHc, async (req, res) => {
  const { pacienteId } = req.params;
  await hc.assertAccesoPaciente(user(req), pacienteId);
  const data = await hc.getHistoriaCompleta(pacienteId);
  await hc.auditarLecturaHC({ ...ctx(req), pacienteId, origen: 'ficha' });
  res.json(data);
});

// GET /historia-clinica/paciente/:pacienteId/erp — notas clínicas del ERP anterior (congeladas, solo lectura).
router.get('/paciente/:pacienteId/erp', ...verHc, async (req, res) => {
  const { pacienteId } = req.params;
  await hc.assertAccesoPaciente(user(req), pacienteId);
  res.json(await erp.listarNotasErp(pacienteId));
});

// GET /historia-clinica/atenciones/:id — una atención completa (audita ver_hc).
// LECTURA: la historia es una sola por paciente; quien puede abrirla (paciente de sus sedes) lee todas
// sus atenciones, también las de otra sede. ESCRITURA: solo sobre atenciones de la propia sede (assertSede).
router.get('/atenciones/:id', ...verHc, async (req, res) => {
  const at = await hc.getAtencionCompleta(req.params.id);
  await hc.assertAccesoPaciente(user(req), at.pacienteId);
  await hc.auditarLecturaHC({ ...ctx(req), pacienteId: at.pacienteId, origen: 'atencion', atencionId: at.id, sedeId: at.sedeId });
  res.json(at);
});

// GET /historia-clinica/atencion/por-cita/:citaId/resumen — liviano, SIN auditar (modal de cita)
router.get('/atencion/por-cita/:citaId/resumen', ...verHc, async (req, res) => {
  const cita = await prisma.cita.findFirst({ where: { id: req.params.citaId, deletedAt: null }, select: { sedeId: true, pacienteId: true } });
  if (!cita) throw new AppError('Cita no encontrada', 404);
  await hc.assertLecturaClinica(req, cita);
  res.json(await hc.resumenAtencionPorCita(req.params.citaId));
});

// GET /historia-clinica/atenciones/:id/anteriores — dx y nota previos ("copiar anterior" / "traer última nota")
router.get('/atenciones/:id/anteriores', ...verHc, async (req, res) => {
  const { sedeId, pacienteId } = await sedeDeAtencion(req.params.id);
  await hc.assertLecturaClinica(req, { sedeId, pacienteId });
  const [diagnosticos, nota] = await Promise.all([hc.diagnosticosAnteriores(req.params.id), hc.notaAnterior(req.params.id)]);
  if (nota) await hc.auditarLecturaHC({ ...ctx(req), pacienteId, origen: 'anteriores', atencionId: req.params.id, sedeId });
  res.json({ diagnosticos, nota });
});

// GET /historia-clinica/notas/:id/versiones — historial interno (solo hc.anular)
router.get('/notas/:id/versiones', ...anular, async (req, res) => {
  const n = await prisma.notaEvolucion.findUnique({ where: { id: req.params.id }, select: { atencion: { select: { id: true, sedeId: true, pacienteId: true } } } });
  if (!n) throw new AppError('Nota no encontrada', 404);
  await hc.assertLecturaClinica(req, n.atencion);
  await hc.auditarLecturaHC({ ...ctx(req), pacienteId: n.atencion.pacienteId, origen: 'versiones', atencionId: n.atencion.id, sedeId: n.atencion.sedeId });
  res.json(await hc.versionesDeNota(req.params.id));
});

// ─── Atención ─────────────────────────────────────────────────────────────────
// POST /historia-clinica/atenciones — abrir atención desde una cita atendida
router.post('/atenciones', ...registrar, async (req, res) => {
  const data = abrirSchema.parse(req.body);
  const cita = await prisma.cita.findFirst({ where: { id: data.citaId, deletedAt: null }, select: { sedeId: true } });
  if (!cita) throw new AppError('Cita no encontrada', 404);
  assertSede(req, cita.sedeId);
  res.status(201).json(await hc.abrirAtencion({ ...ctx(req), ...data }));
});

router.patch('/atenciones/:id', ...registrar, async (req, res) => {
  const data = editarAtencionSchema.parse(req.body);
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.json(await hc.editarAtencion({ ...ctx(req), atencionId: req.params.id, ...data }));
});

// Cerrar: opcionalmente con los controles sugeridos elegidos en el diálogo (4.1).
const controlSchema = z.object({
  fechaSugerida: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  motivo: z.string().trim().min(3).max(300),
  origen: z.enum(['iwgdf', 'indicacion', 'manual']),
  servicioId: uuid.nullable().optional(),
});
router.patch('/atenciones/:id/cerrar', ...registrar, async (req, res) => {
  const { controles } = z.object({ controles: z.array(controlSchema).max(6).optional() }).parse(req.body ?? {});
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.json(await hc.cerrarAtencion({ ...ctx(req), atencionId: req.params.id, controles }));
});

// ─── Controles sugeridos (4.1) y su alerta (4.2) ─────────────────────────────
router.get('/atenciones/:id/controles-sugeridos', ...registrar, async (req, res) => {
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.json(await ctl.sugerirControles(req.params.id));
});
// Alcance igual que la bandeja: sedes del usuario; el médico ve los de sus atenciones.
const alcanceControles = (req: Request) => {
  const u = user(req);
  return { sedeIds: puedeTodasLasSedes(u) ? null : u.sedes, profesionalId: esRolMedico(u.rol) ? u.profesionalId ?? null : null };
};
router.get('/controles', ...verHc, async (req, res) => {
  const horizonteDias = Math.min(90, Math.max(0, Number(req.query.dias) || 14));
  res.json(await ctl.listarControles({ ...alcanceControles(req), horizonteDias }));
});
router.get('/controles/contador', ...verHc, async (req, res) => {
  res.json(await ctl.contarControles(alcanceControles(req)));
});
// Disparo manual de los avisos del día (2.9): coordinación y pacientes. Con `forzar` repite el de
// coordinación aunque ya haya salido hoy; el del paciente nunca se repite por control.
router.post('/controles/avisos', ...anular, async (req, res) => {
  const { forzar } = z.object({ forzar: z.boolean().optional() }).parse(req.body ?? {});
  const [coordinacion, pacientes] = [await enviarAvisoCoordinacion({ forzar }), await enviarRecordatoriosPacientes()];
  await registrarAudit({ ...ctx(req), accion: 'disparar_avisos_controles', entidad: 'control_sugerido', entidadId: '00000000-0000-0000-0000-000000000000', despues: { coordinacion, pacientes } });
  res.json({ coordinacion, pacientes });
});
router.patch('/controles/:id', ...registrar, async (req, res) => {
  const data = z.object({
    accion: z.enum(['agendar', 'descartar']),
    citaId: uuid.nullable().optional(),
    motivo: z.string().trim().max(300).nullable().optional(),
  }).parse(req.body);
  const id = uuid.parse(req.params.id);
  assertSede(req, await ctl.sedeDeControl(id));
  res.json(await ctl.resolverControl({ ...ctx(req), id, ...data }));
});

// Reabrir: hc.anular siempre; hc.registrar solo dentro de las 24 h del cierre (lo decide el servicio).
router.patch('/atenciones/:id/reabrir', ...registrar, async (req, res) => {
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.json(await hc.reabrirAtencion({ ...ctx(req), atencionId: req.params.id, user: user(req) }));
});

// ─── Consentimiento informado (5.1 + formato oficial 18-sep) ─────────────────
// Se firma EN CUALQUIER MOMENTO (desde la cita, la atención o el paciente); inmutable: se corrige
// REVOCANDO, que es un derecho del paciente (sin motivo obligatorio; no hace falta hc.anular).
const consentimientoSchema = z.object({
  plantillaId: uuid.nullable().optional(),
  procedimiento: z.string().trim().max(300).nullable().optional(),
  texto: z.string().trim().max(20000).nullable().optional(),
  firmanteNombre: z.string().trim().min(3).max(200),
  firmanteDocumento: z.string().trim().max(20).nullable().optional(),
  firmanteRelacion: z.enum(['paciente', 'apoderado']),
  firma: z.array(z.unknown()).max(300),
  firmaAspecto: z.number().min(0.5).max(8),
  datos: z.record(z.unknown()).nullable().optional(),
  firmaProfesional: z.array(z.unknown()).max(300).nullable().optional(),
  firmaTestigo: z.array(z.unknown()).max(300).nullable().optional(),
});
const origenSchema = z.object({ citaId: uuid.nullable().optional(), pacienteId: uuid.nullable().optional(), sedeId: uuid.nullable().optional(), atencionId: uuid.nullable().optional() });

/** Sede y paciente del origen (cita, atención o paciente + sede) para el candado de sede. */
async function autorizarOrigen(req: Request, o: z.infer<typeof origenSchema>) {
  if (o.atencionId) { const { sedeId } = await sedeDeAtencion(o.atencionId); assertSede(req, sedeId); return; }
  if (o.citaId) {
    const c = await prisma.cita.findFirst({ where: { id: o.citaId, deletedAt: null }, select: { sedeId: true } });
    if (!c) throw new AppError('Cita no encontrada', 404);
    assertSede(req, c.sedeId); return;
  }
  if (!o.pacienteId || !o.sedeId) throw new AppError('Indica la cita, la atención o el paciente y la sede', 400, 'FALTA_ORIGEN');
  assertSede(req, o.sedeId);
  await hc.assertAccesoPaciente(user(req), o.pacienteId);
}

router.post('/atenciones/:id/consentimientos', ...registrar, async (req, res) => {
  const data = consentimientoSchema.parse(req.body);
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.status(201).json(await cs.crearConsentimiento({ ...ctx(req), atencionId: req.params.id, ...data }));
});

// Firmar desde la cita (antes de que exista la atención) o solo con paciente + sede.
router.post('/consentimientos', ...registrar, async (req, res) => {
  const data = consentimientoSchema.merge(origenSchema).parse(req.body);
  await autorizarOrigen(req, data);
  res.status(201).json(await cs.crearConsentimiento({ ...ctx(req), ...data }));
});

// Lo que la pantalla necesita para firmar (plantillas que exige el servicio primero, riesgos sugeridos).
router.get('/consentimientos/contexto', ...verHc, async (req, res) => {
  const o = origenSchema.parse(req.query);
  await autorizarOrigen(req, o);
  res.json(await cs.contextoFirma(o));
});

// Consentimientos que FALTAN para una cita (aviso en el detalle de la cita y en la atención).
router.get('/citas/:citaId/consentimientos-pendientes', ...verHc, async (req, res) => {
  const citaId = uuid.parse(req.params.citaId);
  // LECTURA: también el médico de otra sede que puede abrir la historia del paciente (firmar sigue pidiendo la sede).
  const cita = await prisma.cita.findFirst({ where: { id: citaId, deletedAt: null }, select: { sedeId: true, pacienteId: true } });
  if (!cita) throw new AppError('Cita no encontrada', 404);
  await hc.assertLecturaClinica(req, cita);
  res.json(await cs.pendientesDeCita(citaId));
});

// Todos los consentimientos del paciente (de cualquier atención o firmados antes de ella).
router.get('/pacientes/:pacienteId/consentimientos', ...verHc, async (req, res) => {
  const pacienteId = uuid.parse(req.params.pacienteId);
  await hc.assertAccesoPaciente(user(req), pacienteId);
  res.json(await cs.consentimientosDelPaciente(pacienteId));
});

// ── Resumen de la atención PARA EL PACIENTE (4.4) ────────────────────────────
// Verlo o descargarlo: `hc.ver` (también con la atención cerrada, que es cuando más se pide).
router.get('/atenciones/:id/resumen-paciente.pdf', ...verHc, async (req, res) => {
  const id = uuid.parse(req.params.id);
  const { resumen: r, at } = await resumen.resumenDeAtencion(id);
  await hc.assertLecturaClinica(req, at);
  await hc.auditarLecturaHC({ ...ctx(req), pacienteId: at.pacienteId, origen: 'resumen_paciente', atencionId: at.id, sedeId: at.sedeId });
  const doc = nuevoPdf('Resumen de tu atención');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="resumen-atencion-${new Date(at.fecha).toISOString().slice(0, 10)}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  doc.pipe(res);
  escribirResumenPacientePdf(doc, r);
  doc.end();
});

// Qué se le va a mandar y si se puede (para que la pantalla avise ANTES de intentarlo).
router.get('/atenciones/:id/resumen-paciente', ...verHc, async (req, res) => {
  const id = uuid.parse(req.params.id);
  const { resumen: r, at } = await resumen.resumenDeAtencion(id);
  await hc.assertLecturaClinica(req, at);
  res.json({
    resumen: r,
    correo: at.paciente.email ?? null,
    motivoNoEnviable: resumen.motivoNoEnviable(at),
    ultimoEnvio: await resumen.ultimoEnvioResumen(id),
  });
});

// Enviarlo por correo con el PDF adjunto: escribe (queda en la auditoría), así que pide `hc.registrar`.
router.post('/atenciones/:id/resumen-paciente/enviar', ...registrar, async (req, res) => {
  const id = uuid.parse(req.params.id);
  const at = await hc.atencionOr404(id);
  assertSede(req, at.sedeId);
  res.json(await resumen.enviarResumenPaciente({ ...ctx(req), atencionId: id }));
});

router.get('/consentimientos/:id/pdf', ...verHc, async (req, res) => {
  const c = await cs.consentimientoParaPdf(uuid.parse(req.params.id));
  await hc.assertLecturaClinica(req, c);
  await hc.auditarLecturaHC({ ...ctx(req), pacienteId: c.pacienteId, origen: 'consentimiento', atencionId: c.atencionId ?? undefined, sedeId: c.sedeId });
  const doc = nuevoPdf(`Consentimiento informado ${String(c.numero).padStart(5, '0')}`);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="consentimiento-${String(c.numero).padStart(5, '0')}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  doc.pipe(res);
  // Formato oficial: por duplicado (historia clínica y paciente); ?copias=1 → solo el de la historia.
  escribirConsentimientoPdf(doc, c, { copias: req.query.copias === '1' ? 1 : 2 });
  doc.end();
});

// ─── Dictado de la consulta (1.6): la transcripción cruda ────────────────────
// El front la autoguarda mientras se dicta (texto completo acumulado) para que nada se pierda si
// se cierra la tablet. `aplicado: true` marca que ya se repartió a los campos.
router.put('/atenciones/:id/dictado', ...registrar, async (req, res) => {
  const { texto, aplicado } = z.object({ texto: z.string().max(50_000), aplicado: z.boolean().optional() }).parse(req.body);
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.json(await hc.guardarDictado({ ...ctx(req), atencionId: req.params.id, texto, aplicado }));
});
router.delete('/atenciones/:id/dictado', ...registrar, async (req, res) => {
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.json(await hc.limpiarDictado({ ...ctx(req), atencionId: req.params.id }));
});

// ─── Constancias y descansos médicos (5.4) ───────────────────────────────────
// Constancia de atención: hc.registrar (la firma quien atendió). Descanso médico: además receta.emitir
// y ficha de médico con CMP (lo valida el servicio). Se emiten aunque la atención esté cerrada.
const constanciaSchema = z.object({
  tipo: z.enum(['constancia_atencion', 'descanso_medico']),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  dias: z.number().int().min(1).max(cons.MAX_DIAS_DESCANSO).nullable().optional(),
  diagnosticoCie10Codigo: z.string().trim().max(10).nullable().optional(),
  observacion: texto(1000),
  horaDesde: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  horaHasta: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
});
router.post('/atenciones/:id/constancias', ...registrar, async (req, res) => {
  const data = constanciaSchema.parse(req.body);
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  if (data.tipo === 'descanso_medico' && !user(req).permisos.includes('receta.emitir')) throw new AppError('El descanso médico lo emite un médico colegiado', 403, 'SOLO_MEDICO');
  res.status(201).json(await cons.emitirConstancia({ ...ctx(req), user: user(req), atencionId: req.params.id, ...data }));
});
router.get('/constancias/:id/pdf', ...verHc, async (req, res) => {
  const meta = await cons.metaConstancia(req.params.id);
  await hc.assertLecturaClinica(req, meta);
  await hc.auditarLecturaHC({ ...ctx(req), pacienteId: meta.pacienteId, origen: 'constancia', atencionId: meta.atencionId, sedeId: meta.sedeId });
  const c = await cons.constanciaParaPdf(req.params.id);
  const qr = await qrPng(urlVerificacionReceta(c.codigoVerificacion)).catch(() => null);
  const prefijo = c.tipo === 'descanso_medico' ? 'descanso-medico' : 'constancia';
  const doc = nuevoPdf(`${prefijo} ${String(c.numero).padStart(5, '0')}`);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${prefijo}-${String(c.numero).padStart(5, '0')}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  doc.pipe(res);
  escribirConstanciaPdf(doc, c, qr);
  doc.end();
});
// Eliminar (26-oct-2026): SOLO administración, borrado lógico con motivo; queda en la auditoría (ver eliminarConstancia).
router.patch('/constancias/:id/eliminar', requireAuth, requireRol('admin'), async (req, res) => {
  const { motivo } = z.object({ motivo: z.string().trim().min(5).max(500) }).parse(req.body);
  const meta = await cons.metaConstancia(req.params.id);
  assertSede(req, meta.sedeId);
  await cons.eliminarConstancia({ ...ctx(req), user: user(req), id: req.params.id, motivo });
  res.json({ ok: true });
});
router.patch('/constancias/:id/anular', ...registrar, async (req, res) => {
  const { motivo } = z.object({ motivo: z.string().trim().min(5).max(500) }).parse(req.body);
  const meta = await cons.metaConstancia(req.params.id);
  assertSede(req, meta.sedeId);
  await cons.anularConstancia({ ...ctx(req), user: user(req), id: req.params.id, motivo });
  res.json({ ok: true });
});

// Revocar: el paciente NO está obligado a expresar el motivo (queda «sin expresar motivo»).
router.patch('/consentimientos/:id/revocar', ...registrar, async (req, res) => {
  const { motivo } = z.object({ motivo: z.string().trim().max(500).nullable().optional() }).parse(req.body ?? {});
  const c = await prisma.consentimientoInformado.findUnique({ where: { id: uuid.parse(req.params.id) }, select: { sedeId: true } });
  if (!c) throw new AppError('Consentimiento no encontrado', 404);
  assertSede(req, c.sedeId);
  await cs.revocarConsentimiento({ ...ctx(req), id: req.params.id, motivo });
  res.json({ ok: true });
});

// ─── Notas ────────────────────────────────────────────────────────────────────
router.post('/atenciones/:id/notas', ...registrar, async (req, res) => {
  const data = notaSchema.parse(req.body);
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.status(201).json(await hc.agregarNota({ ...ctx(req), atencionId: req.params.id, ...data }));
});

router.patch('/notas/:id', ...registrar, async (req, res) => {
  const data = notaSchema.parse(req.body);
  assertSede(req, await sedeDeNota(req.params.id));
  res.json(await hc.editarNota({ ...ctx(req), notaId: req.params.id, ...data }));
});

// Eliminar nota / diagnóstico: el motivo que escribe la pantalla queda en la auditoría.
const motivoOpc = z.object({ motivo: texto(500) }).partial();
router.delete('/notas/:id', ...anular, async (req, res) => {
  const { motivo } = motivoOpc.parse(req.body ?? {});
  assertSede(req, await sedeDeNota(req.params.id));
  res.json(await hc.eliminarNota({ ...ctx(req), notaId: req.params.id, motivo }));
});

// ─── Diagnósticos ─────────────────────────────────────────────────────────────
router.post('/atenciones/:id/diagnosticos', ...registrar, async (req, res) => {
  const data = dxSchema.parse(req.body);
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.status(201).json(await hc.agregarDiagnostico({ ...ctx(req), atencionId: req.params.id, ...data }));
});

router.patch('/diagnosticos/:id', ...registrar, async (req, res) => {
  const data = dxEditarSchema.parse(req.body);
  assertSede(req, await sedeDeDx(req.params.id));
  res.json(await hc.editarDiagnostico({ ...ctx(req), diagnosticoId: req.params.id, ...data }));
});

router.delete('/diagnosticos/:id', ...registrar, async (req, res) => {
  const { motivo } = motivoOpc.parse(req.body ?? {});
  assertSede(req, await sedeDeDx(req.params.id));
  res.json(await hc.eliminarDiagnostico({ ...ctx(req), diagnosticoId: req.params.id, motivo }));
});

// ─── Antecedentes y alergias (por paciente, sin cita) ────────────────────────
// La sede que manda la pantalla (para la auditoría y la apertura de la HC) debe ser una del usuario.
router.post('/paciente/:pacienteId/antecedentes', ...registrar, async (req, res) => {
  const data = antecedenteSchema.parse(req.body);
  await hc.assertAccesoPaciente(user(req), req.params.pacienteId);
  if (data.sedeId) assertSede(req, data.sedeId);
  res.status(201).json(await hc.registrarAntecedente({ ...ctx(req), pacienteId: req.params.pacienteId, ...data }));
});
router.patch('/antecedentes/:id', ...registrar, async (req, res) => {
  const data = antecedenteEditarSchema.parse(req.body);
  await hc.assertAccesoPaciente(user(req), await pacienteDeAntecedente(req.params.id));
  res.json(await hc.editarAntecedente({ ...ctx(req), antecedenteId: req.params.id, ...data }));
});
router.delete('/antecedentes/:id', ...anular, async (req, res) => {
  await hc.assertAccesoPaciente(user(req), await pacienteDeAntecedente(req.params.id));
  res.json(await hc.eliminarAntecedente({ ...ctx(req), antecedenteId: req.params.id }));
});

router.post('/paciente/:pacienteId/alergias', ...registrar, async (req, res) => {
  const data = alergiaSchema.parse(req.body);
  await hc.assertAccesoPaciente(user(req), req.params.pacienteId);
  if (data.sedeId) assertSede(req, data.sedeId);
  res.status(201).json(await hc.registrarAlergia({ ...ctx(req), pacienteId: req.params.pacienteId, ...data }));
});
router.patch('/alergias/:id', ...registrar, async (req, res) => {
  const data = alergiaEditarSchema.parse(req.body);
  await hc.assertAccesoPaciente(user(req), await pacienteDeAlergia(req.params.id));
  res.json(await hc.editarAlergia({ ...ctx(req), alergiaId: req.params.id, ...data }));
});
router.delete('/alergias/:id', ...anular, async (req, res) => {
  await hc.assertAccesoPaciente(user(req), await pacienteDeAlergia(req.params.id));
  res.json(await hc.eliminarAlergia({ ...ctx(req), alergiaId: req.params.id }));
});

// ─── HC v2 (02-oct-2026): «Niega», notas para doctores, precarga, resumen del día, consentimiento por foto ───
// PUT /paciente/:pacienteId/negaciones { categoria, activa } — marca o quita «Niega alergias / Niega <tipo>».
router.put('/paciente/:pacienteId/negaciones', ...registrar, async (req, res) => {
  const pacienteId = uuid.parse(req.params.pacienteId);
  const data = z.object({ categoria: z.enum(v2.CATEGORIAS_NIEGA), activa: z.boolean(), sedeId: uuid.nullable().optional() }).parse(req.body);
  await hc.assertAccesoPaciente(user(req), pacienteId);
  if (data.sedeId) assertSede(req, data.sedeId);
  res.json(await v2.marcarNegacion({ ...ctx(req), pacienteId, ...data }));
});

// Notas para doctores: solo médicos (y el auditor), administración y coordinación. Se auditan como lectura de la HC.
const exigirNotasMedico = (req: Request) => {
  if (!v2.puedeNotasMedico(user(req))) throw new AppError('Las notas para doctores son solo del equipo médico', 403, 'SIN_PERMISO');
};
router.get('/paciente/:pacienteId/notas-medico', ...verHc, async (req, res) => {
  const pacienteId = uuid.parse(req.params.pacienteId);
  exigirNotasMedico(req);
  await hc.assertAccesoPaciente(user(req), pacienteId);
  res.json(await v2.listarNotasMedico(pacienteId));
});
router.post('/paciente/:pacienteId/notas-medico', ...registrar, async (req, res) => {
  const pacienteId = uuid.parse(req.params.pacienteId);
  const data = z.object({ texto: z.string().trim().min(3).max(2000), sedeId: uuid.nullable().optional() }).parse(req.body);
  exigirNotasMedico(req);
  await hc.assertAccesoPaciente(user(req), pacienteId);
  if (data.sedeId) assertSede(req, data.sedeId);
  res.status(201).json(await v2.crearNotaMedico({ ...ctx(req), pacienteId, ...data }));
});
router.delete('/notas-medico/:id', ...registrar, async (req, res) => {
  exigirNotasMedico(req);
  const n = await prisma.notaMedicoPaciente.findUnique({ where: { id: uuid.parse(req.params.id) }, select: { historiaClinica: { select: { pacienteId: true } } } });
  if (!n) throw new AppError('Nota no encontrada', 404);
  await hc.assertAccesoPaciente(user(req), n.historiaClinica.pacienteId);
  res.json(await v2.eliminarNotaMedico({ ...ctx(req), user: user(req), notaId: req.params.id }));
});

// POST /atenciones/:id/precargar-anterior — deja puestos (editables) los dx y la anamnesis de la consulta anterior.
router.post('/atenciones/:id/precargar-anterior', ...registrar, async (req, res) => {
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.json(await v2.precargarAnterior({ ...ctx(req), atencionId: req.params.id }));
});

// GET /resumen-del-dia?sedeId&fecha — por cita: atención completada y si tiene procedimiento (Visor). Solo banderas.
router.get('/resumen-del-dia', ...verHc, async (req, res) => {
  const q = z.object({ sedeId: uuid.optional(), fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hasta: z.string().optional() }).parse(req.query);
  res.json(await v2.resumenClinicoDelDia(filtroSedeVisor(req, q.sedeId), filtroFechaVisor(req, q.fecha, q.hasta)));
});

// GET /visor/excel?sedeId&fecha&hasta&conProcedimiento=1&medicoId — Excel del Visor de Pacientes (23-oct-2026): visitas del periodo con
// médico que atendió, diagnósticos, procedimientos y recetas. Solo administración y el auditor de médicos; sin sede = todas.
// Cada exportación queda en la auditoría (filtros y cantidad de filas).
router.get('/visor/excel', ...verHc, async (req, res) => {
  if (!puedeTodasSedesVisor(req)) throw new AppError('Solo administración y el auditor de médicos pueden exportar el Visor', 403, 'SIN_PERMISO');
  const q = z.object({
    sedeId: uuid.optional(),
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    hasta: z.string().optional(),
    conProcedimiento: z.enum(['0', '1']).optional(),
    medicoId: uuid.optional(), // médico de la cita (rotan entre sedes: el filtro es independiente de la sede)
  }).parse(req.query);
  const sedeId = filtroSedeVisor(req, q.sedeId);
  const fecha = filtroFechaVisor(req, q.fecha, q.hasta);
  const hasta = q.hasta && q.hasta !== q.fecha ? q.hasta : null;
  const dmy = (iso: string) => iso.split('-').reverse().join('/');
  const [sede, quien] = await Promise.all([
    sedeId ? prisma.sede.findUnique({ where: { id: sedeId }, select: { nombre: true } }) : Promise.resolve(null),
    prisma.usuario.findUnique({ where: { id: user(req).userId }, select: { nombre: true } }),
  ]);
  const soloConProcedimiento = q.conProcedimiento === '1';
  const medico = q.medicoId ? await prisma.profesional.findUnique({ where: { id: q.medicoId }, select: { nombres: true, apellidos: true } }) : null;
  if (q.medicoId && !medico) throw new AppError('Médico no encontrado', 404, 'MEDICO_NO_ENCONTRADO');
  const medicoNombre = medico ? `${medico.nombres} ${medico.apellidos}`.replace(/\s+/g, ' ').trim() : undefined;
  const { wb, visitas, procedimientos } = await generarExcelVisor({
    sedeId, medicoId: q.medicoId, medicoNombre, fecha, soloConProcedimiento, verRecetaMedica: puedeVerRecetaMedica(req),
    periodo: hasta ? `Del ${dmy(q.fecha)} al ${dmy(hasta)}` : `Día ${dmy(q.fecha)}`,
    sedeNombre: sede?.nombre ?? 'Todas las sedes',
    generadoPor: quien?.nombre ?? 'usuario del sistema',
  });
  void registrarAudit({
    ...ctx(req), accion: 'exportar_visor', entidad: 'visor_pacientes', entidadId: user(req).userId, sedeId,
    despues: { sede: sede?.nombre ?? 'Todas las sedes', desde: q.fecha, hasta: hasta ?? q.fecha, medico: medicoNombre ?? null, soloConProcedimiento, visitas, procedimientos },
  });
  const archivo = `visor-pacientes-${hasta ? `${q.fecha}_a_${hasta}` : q.fecha}-${(sede?.nombre ?? 'todas-las-sedes').toLowerCase().replace(/\s+/g, '-')}${medicoNombre ? `-${medicoNombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-')}` : ''}${soloConProcedimiento ? '-con-procedimiento' : ''}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(archivo)}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  await wb.xlsx.write(res);
  res.end();
});

// POST /atenciones/:id/consentimientos-foto (multipart: foto, procedimiento?, plantillaId?) — formato en papel firmado.
router.post(
  '/atenciones/:id/consentimientos-foto',
  ...registrar,
  async (req, _res, next) => {
    try { const { sedeId } = await sedeDeAtencion(req.params.id); assertSede(req, sedeId); next(); } catch (e) { next(e); }
  },
  subirFotoClinica,
  validarFotoClinicaReal,
  async (req, res) => {
    const archivo = req.file;
    if (!archivo) throw new AppError('Adjunta la foto en el campo "foto"', 400, 'ARCHIVO_REQUERIDO');
    try {
      const data = z.object({ procedimiento: z.string().trim().max(200).optional(), plantillaId: uuid.optional().or(z.literal('').transform(() => undefined)) }).parse(req.body ?? {});
      res.status(201).json(await v2.crearConsentimientoFoto({ ...ctx(req), atencionId: req.params.id, archivo, ...data }));
    } catch (e) {
      void borrarArchivo(rutaRelativaUpload(archivo.path)); // sin huérfanos si falló el registro
      throw e;
    }
  },
);
router.get('/consentimientos/:id/archivo', ...verHc, async (req, res) => {
  const c = await v2.archivoConsentimiento(uuid.parse(req.params.id));
  await hc.assertLecturaClinica(req, c);
  await hc.auditarLecturaHC({ ...ctx(req), pacienteId: c.pacienteId, origen: 'consentimiento', atencionId: c.atencionId ?? undefined, sedeId: c.sedeId });
  res.setHeader('Cache-Control', 'private, no-store');
  res.type(c.mime);
  res.send(c.datos);
});

// ─── Bloque 3 · Procedimientos, escalas y podograma ──────────────────────────
// Datos de trabajo clínico EDITABLES (decisión médica "editable sin tachones"): añadir,
// editar y quitar van bajo hc.registrar (el borrado es suave + auditado, no una anulación
// legal como en notas/dx). Todo cuelga de la atención → assertSede por su sede.
const pieOpc = z.enum(['izquierdo', 'derecho', 'ambos']).nullable().optional();
const procedimientoSchema = z.object({
  tipo: z.enum(b3.TIPOS_PROCEDIMIENTO), // los retirados los rechaza el servicio al registrar (los ya guardados se siguen editando)
  nombre: z.string().trim().max(200).optional(),
  pie: pieOpc,
  ubicacion: texto(200),
  detalle: texto(2000),
  parametros: z.record(z.any()).nullable().optional(),
  anestesia: texto(200),
  paquetePacienteId: uuid.nullable().optional(),
  sesionNumero: z.number().int().min(1).max(200).nullable().optional(),
  profesionalId: uuid.nullable().optional(),
});
const procedimientoEditarSchema = procedimientoSchema.partial();
const escalaSchema = z.object({
  tipo: z.enum(['eva', 'wagner', 'texas', 'iwgdf', 'monofilamento', 'termometria', 'ulcera', 'itb', 'osi', 'manchester', 'examen']),
  datos: z.record(z.any()),
  pie: pieOpc,
});
const escalaEditarSchema = z.object({ datos: z.record(z.any()).optional(), pie: pieOpc });
const marcaSchema = z.object({
  pie: z.enum(['izquierdo', 'derecho']),
  vista: z.enum(['plantar', 'dorsal']).optional(),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  zona: texto(120),
  tipoLesion: z.enum(['hiperqueratosis', 'heloma', 'onicocriptosis', 'ulcera', 'fisura', 'micosis', 'ampolla', 'verruga', 'dolor', 'inflamacion', 'cirugia', 'riesgo', 'otro']),
  nota: texto(500),
});
const marcaEditarSchema = marcaSchema.partial();

async function sedeDeProcedimiento(id: string) {
  const r = await prisma.procedimientoAtencion.findUnique({ where: { id }, select: { atencion: { select: { sedeId: true } } } });
  if (!r) throw new AppError('Procedimiento no encontrado', 404);
  return r.atencion.sedeId;
}
async function sedeDeEscala(id: string) {
  const r = await prisma.escalaClinica.findUnique({ where: { id }, select: { atencion: { select: { sedeId: true } } } });
  if (!r) throw new AppError('Escala no encontrada', 404);
  return r.atencion.sedeId;
}
async function sedeDeMarca(id: string) {
  const r = await prisma.marcaPodograma.findUnique({ where: { id }, select: { atencion: { select: { sedeId: true } } } });
  if (!r) throw new AppError('Marca no encontrada', 404);
  return r.atencion.sedeId;
}

// Bandeja del día (ronda del médico): atenciones abiertas con lo que les falta, para revisar y
// cerrar en lote, + pacientes con sesiones pendientes que no vuelven hace N días (abandono).
// Alcance: las sedes del usuario (todas para admin/coordinadora); un médico ve solo las suyas.
router.get('/bandeja', ...verHc, async (req, res) => {
  const u = user(req);
  const dias = Math.min(365, Math.max(7, Number(req.query.dias) || 45));
  res.json(await b3.bandejaDelDia({
    sedeIds: puedeTodasLasSedes(u) ? null : u.sedes,
    profesionalId: esRolMedico(u.rol) ? u.profesionalId ?? null : null,
    diasSinVolver: dias,
  }));
});

// Ficha previa "de 10 segundos" (2.8): banderas de riesgo + lo último del paciente, para el modal de
// la cita y la ficha. Es contenido clínico → se audita como lectura (origen ficha_previa).
router.get('/paciente/:pacienteId/ficha-previa', ...verHc, async (req, res) => {
  const { pacienteId } = req.params;
  await hc.assertAccesoPaciente(user(req), pacienteId);
  const ficha = await fp.fichaPrevia(pacienteId);
  if (ficha.tieneHistoria) await hc.auditarLecturaHC({ ...ctx(req), pacienteId, origen: 'ficha_previa' });
  res.json(ficha);
});

// Estado de la HC (A3): activa ↔ pasiva (archivo; norma: activa 5 años, pasiva 15). Paso manual de
// administración / coordinación (hc.anular); al registrar una nueva atención vuelve sola a activa.
const estadoHcSchema = z.object({ estado: z.enum(['activa', 'pasiva']), motivo: texto(300) });
router.patch('/paciente/:pacienteId/estado', ...anular, async (req, res) => {
  const data = estadoHcSchema.parse(req.body);
  await hc.assertAccesoPaciente(user(req), req.params.pacienteId);
  res.json(await hc.cambiarEstadoHistoria({ ...ctx(req), pacienteId: req.params.pacienteId, estado: data.estado, motivo: data.motivo ?? null }));
});

// Escalas del paciente a lo largo de sus atenciones (comparar visitas, curva de úlceras)
router.get('/paciente/:pacienteId/escalas', ...verHc, async (req, res) => {
  await hc.assertAccesoPaciente(user(req), req.params.pacienteId);
  const tipo = typeof req.query.tipo === 'string' ? req.query.tipo : undefined;
  const escalas = await fp.escalasDePaciente(req.params.pacienteId, tipo);
  if (escalas.length) await hc.auditarLecturaHC({ ...ctx(req), pacienteId: req.params.pacienteId, origen: 'escalas' });
  res.json(escalas);
});

// Historial del podograma por zona: todo lo registrado en el pie del paciente, atención por atención
router.get('/paciente/:pacienteId/podograma-historial', ...verHc, async (req, res) => {
  const { pacienteId } = req.params;
  await hc.assertAccesoPaciente(user(req), pacienteId);
  const historial = await fp.historialPodograma(pacienteId);
  if (historial.length) await hc.auditarLecturaHC({ ...ctx(req), pacienteId, origen: 'historial_podograma' });
  res.json(historial);
});

// Mapa corporal (Fisioterapia): la escala de cada punto en las atenciones del paciente, para comparar con la sesión anterior
router.get('/paciente/:pacienteId/mapa-corporal-historial', ...verHc, async (req, res) => {
  const { pacienteId } = req.params;
  await hc.assertAccesoPaciente(user(req), pacienteId);
  const historial = await fp.historialMapaCorporal(pacienteId);
  if (historial.length) await hc.auditarLecturaHC({ ...ctx(req), pacienteId, origen: 'escalas' });
  res.json(historial);
});

// Plantillas de nota por diagnóstico (1.1) y autotextos (1.2): las lee cualquiera con hc.ver;
// las gestionan administración, coordinación y médicos.
const plantillaSchema = z.object({
  tipo: z.enum(['nota', 'autotexto', 'consentimiento']),
  clave: z.string().trim().max(40).nullable().optional(),
  nombre: z.string().trim().min(2).max(120),
  contenido: z.record(z.any()),
  activa: z.boolean().optional(),
});
// 03-oct-2026: plantillas de nota, autotextos y textos de consentimiento los ESTANDARIZA el médico auditor (y admin);
// los demás médicos solo los usan (aplicar plantilla, escribir el atajo, firmar el consentimiento).
const ROLES_PLANTILLAS = ['admin', 'medico_auditor'];
const gestionaPlantillas = (req: Request, _res: Response, next: NextFunction) => {
  if (!ROLES_PLANTILLAS.includes(user(req).rol)) throw new AppError('Solo el médico auditor o administración modifican plantillas y autotextos', 403, 'SIN_PERMISO');
  next();
};
router.get('/plantillas', ...verHc, async (req, res) => {
  res.json(await pl.listarPlantillas(typeof req.query.tipo === 'string' ? req.query.tipo : undefined));
});
router.post('/plantillas', ...registrar, gestionaPlantillas, async (req, res) => {
  const data = plantillaSchema.parse(req.body);
  res.status(201).json(await pl.crearPlantilla({ ...ctx(req), ...data }));
});
router.put('/plantillas/:id', ...registrar, gestionaPlantillas, async (req, res) => {
  const data = plantillaSchema.partial().parse(req.body);
  res.json(await pl.editarPlantilla({ ...ctx(req), id: req.params.id, ...data }));
});
router.delete('/plantillas/:id', ...registrar, gestionaPlantillas, async (req, res) => {
  res.json(await pl.eliminarPlantilla({ ...ctx(req), id: req.params.id }));
});

// Membresías/paquetes de láser vivos del paciente (para ligar un procedimiento láser, 1.12)
router.get('/paciente/:pacienteId/paquetes-laser', ...verHc, async (req, res) => {
  await hc.assertAccesoPaciente(user(req), req.params.pacienteId);
  res.json(await b3.paquetesLaserVivos(req.params.pacienteId));
});

// Procedimientos (1.11 / 1.12)
router.post('/atenciones/:id/procedimientos', ...registrar, async (req, res) => {
  const data = procedimientoSchema.parse(req.body);
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.status(201).json(await b3.agregarProcedimiento({ ...ctx(req), atencionId: req.params.id, ...data }));
});
router.patch('/procedimientos/:id', ...registrar, async (req, res) => {
  const data = procedimientoEditarSchema.parse(req.body);
  assertSede(req, await sedeDeProcedimiento(req.params.id));
  res.json(await b3.editarProcedimiento({ ...ctx(req), procedimientoId: req.params.id, ...data }));
});
router.delete('/procedimientos/:id', ...registrar, async (req, res) => {
  assertSede(req, await sedeDeProcedimiento(req.params.id));
  res.json(await b3.eliminarProcedimiento({ ...ctx(req), procedimientoId: req.params.id }));
});

// Escalas (2.1 EVA · 2.2 Wagner/Texas · 2.3 IWGDF · 2.5 monofilamento)
router.post('/atenciones/:id/escalas', ...registrar, async (req, res) => {
  const data = escalaSchema.parse(req.body);
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.status(201).json(await b3.guardarEscala({ ...ctx(req), atencionId: req.params.id, ...data }));
});
router.patch('/escalas/:id', ...registrar, async (req, res) => {
  const data = escalaEditarSchema.parse(req.body);
  assertSede(req, await sedeDeEscala(req.params.id));
  res.json(await b3.editarEscala({ ...ctx(req), escalaId: req.params.id, ...data }));
});
router.delete('/escalas/:id', ...registrar, async (req, res) => {
  assertSede(req, await sedeDeEscala(req.params.id));
  res.json(await b3.eliminarEscala({ ...ctx(req), escalaId: req.params.id }));
});

// Podograma (1.3)
router.post('/atenciones/:id/marcas', ...registrar, async (req, res) => {
  const data = marcaSchema.parse(req.body);
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.status(201).json(await b3.agregarMarca({ ...ctx(req), atencionId: req.params.id, ...data }));
});
router.patch('/marcas/:id', ...registrar, async (req, res) => {
  const data = marcaEditarSchema.parse(req.body);
  assertSede(req, await sedeDeMarca(req.params.id));
  res.json(await b3.editarMarca({ ...ctx(req), marcaId: req.params.id, ...data }));
});
router.delete('/marcas/:id', ...registrar, async (req, res) => {
  assertSede(req, await sedeDeMarca(req.params.id));
  res.json(await b3.eliminarMarca({ ...ctx(req), marcaId: req.params.id }));
});

// ─── Imágenes del podograma (1.3b) ───────────────────────────────────────────
// Subida multipart (campo "imagen"); el archivo se entrega SOLO por GET autenticado con hc.ver
// + sede (nunca por /uploads firmado). Anotaciones = capa vectorial editable, auditada.
const anotacionesSchema = z.object({ anotaciones: z.array(z.unknown()).max(3000) });
const subirImagenSchema = z.object({
  descripcion: z.string().trim().max(300).optional(),
  // Las 4 vistas fijas de la Baro; sin vista = imagen suelta (compatibilidad).
  vista: z.enum(['frontal_izquierdo', 'frontal_derecho', 'posterior_izquierdo', 'posterior_derecho']).optional(),
});

async function sedeDeImagenPodograma(id: string) {
  const r = await prisma.imagenPodograma.findUnique({ where: { id }, select: { atencion: { select: { sedeId: true } } } });
  if (!r) throw new AppError('Imagen no encontrada', 404);
  return r.atencion.sedeId;
}

router.post(
  '/atenciones/:id/podograma/imagenes',
  ...registrar,
  // Autorización ANTES de aceptar bytes: si la sede no corresponde, no se escribe nada en disco.
  async (req, _res, next) => {
    try { const { sedeId } = await sedeDeAtencion(req.params.id); assertSede(req, sedeId); next(); } catch (e) { next(e); }
  },
  subirImagenPodograma,
  validarImagenPodogramaReal,
  async (req, res) => {
    const archivo = req.file;
    if (!archivo) throw new AppError('Adjunta la imagen en el campo "imagen"', 400, 'ARCHIVO_REQUERIDO');
    try {
      const { descripcion, vista } = subirImagenSchema.parse(req.body ?? {});
      res.status(201).json(await b3.registrarImagenPodograma({ ...ctx(req), atencionId: req.params.id, archivo, descripcion, vista }));
    } catch (e) {
      void borrarArchivo(rutaRelativaUpload(archivo.path)); // sin huérfanos si falló el registro
      throw e;
    }
  },
);

router.get('/podograma/imagenes/:id', ...verHc, async (req, res) => {
  const img = await b3.archivoImagenPodograma(req.params.id);
  await hc.assertLecturaClinica(req, img.atencion);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', `inline; filename="${img.nombreArchivo.replace(/[^\w.\-]+/g, '_')}"`);
  res.type(img.mime);
  res.send(img.datos);
});

// Modo "Pintar" de la silueta: reemplaza la capa de trazos de un pie en una vista
const dibujoSiluetaSchema = z.object({
  vista: z.enum(['plantar', 'dorsal']),
  pie: z.enum(['izquierdo', 'derecho']),
  anotaciones: z.array(z.unknown()).max(3000),
});
router.put('/atenciones/:id/dibujos', ...registrar, async (req, res) => {
  const data = dibujoSiluetaSchema.parse(req.body);
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.json(await b3.guardarDibujoSilueta({ ...ctx(req), atencionId: req.params.id, ...data }));
});

// Mapa corporal 3D (Fisioterapia, 24-nov-2026): reemplaza la lista de zonas marcadas de la atención.
const mapaCorporalSchema = z.object({
  marcas: z.array(z.object({
    zona: z.string().trim().regex(/^[a-z0-9_]{2,40}$/),
    tipo: z.enum(b3.TIPOS_MARCA_CORPORAL),
    intensidad: z.number().int().min(0).max(10).nullable().optional(),
    nota: z.string().max(300).nullable().optional(),
    // Pintado con el pincel: x, y, z, radio (mm), de cuatro en cuatro. Hasta 500 toques por hallazgo.
    puntos: z.array(z.number().int().min(-2000).max(3000)).max(2000).refine((p) => p.length % 4 === 0, 'puntos va de cuatro en cuatro').nullable().optional(),
    // Capa de músculos y huesos (26-nov-2026): los puntos son de ese modelo; `estructuras` = lo que tocó el pincel.
    capa: z.enum(['musculos']).nullable().optional(),
    estructuras: z.array(z.string().trim().min(1).max(80)).max(8).nullable().optional(),
  })).max(300),
});
router.put('/atenciones/:id/mapa-corporal', ...registrar, async (req, res) => {
  const { marcas } = mapaCorporalSchema.parse(req.body);
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.json(await b3.guardarMapaCorporal({ ...ctx(req), atencionId: req.params.id, marcas }));
});

// Tratamiento de Fisioterapia (25-nov-2026): la tabla «TRATAMIENTO» de la hoja de evaluación. Deja la atención con exactamente
// los tratamientos enviados, UN comentario general y las sesiones recomendadas. Se guardan como procedimientos.
const tratamientoFisioSchema = z.object({
  tratamientos: z.array(z.enum(tf.CLAVES_TRATAMIENTO_FISIO)).max(40),
  comentario: z.string().max(tf.MAX_COMENTARIO_FISIO).nullable().optional(),
  // Patologías de la hoja impresa: códigos CIE-10 que se AGREGAN (del historial del paciente) y los de esta atención que se QUITAN.
  patologias: z.object({
    incluir: z.array(z.string().trim().min(1).max(12)).max(tf.MAX_PATOLOGIAS_HOJA).optional(),
    excluir: z.array(z.string().trim().min(1).max(12)).max(30).optional(),
  }).nullable().optional(),
  sesiones: z.number().int().min(1).max(99).nullable().optional(),
});
router.put('/atenciones/:id/tratamiento-fisio', ...registrar, async (req, res) => {
  const data = tratamientoFisioSchema.parse(req.body);
  const { sedeId } = await sedeDeAtencion(req.params.id);
  assertSede(req, sedeId);
  res.json(await tf.guardarTratamientoFisio({ ...ctx(req), atencionId: req.params.id, ...data }));
});
// Lo marcado en la atención de fisio anterior del paciente, para ofrecer «usar el mismo».
router.get('/atenciones/:id/tratamiento-fisio/anterior', ...verHc, async (req, res) => {
  const at = await hc.atencionOr404(uuid.parse(req.params.id));
  await hc.assertAccesoPaciente(user(req), at.pacienteId);
  res.json(await tf.tratamientoFisioAnterior(at.id));
});
// Hoja imprimible «Evaluación fisioterapéutica» (mismo candado que ver la historia).
router.get('/atenciones/:id/evaluacion-fisio.pdf', ...verHc, async (req, res) => {
  const datos = await tf.evaluacionFisioParaPdf(uuid.parse(req.params.id));
  await hc.assertAccesoPaciente(user(req), datos.pacienteId);
  await hc.auditarLecturaHC({ ...ctx(req), pacienteId: datos.pacienteId, origen: 'pdf', atencionId: datos.atencionId, sedeId: datos.sedeId });
  const doc = nuevoPdf('Evaluación fisioterapéutica');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="evaluacion-fisioterapeutica-${new Date(datos.fecha).toISOString().slice(0, 10)}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  doc.pipe(res);
  escribirEvaluacionFisioPdf(doc, datos);
  doc.end();
});

router.patch('/podograma/imagenes/:id/anotaciones', ...registrar, async (req, res) => {
  const { anotaciones } = anotacionesSchema.parse(req.body);
  assertSede(req, await sedeDeImagenPodograma(req.params.id));
  res.json(await b3.guardarAnotacionesPodograma({ ...ctx(req), imagenId: req.params.id, anotaciones }));
});

router.delete('/podograma/imagenes/:id', ...registrar, async (req, res) => {
  assertSede(req, await sedeDeImagenPodograma(req.params.id));
  res.json(await b3.eliminarImagenPodograma({ ...ctx(req), imagenId: req.params.id }));
});

// ─── Fotos clínicas (1.8) + antes/después por paciente (1.9) ─────────────────
// Subida multipart (campo "foto"); el archivo se entrega SOLO por GET autenticado con hc.ver + sede.
const fotoSchema = z.object({
  pie: pieOpc,
  zona: texto(120),
  categoria: z.enum(['lesion', 'calzado', 'otro']).optional(),
  descripcion: texto(300),
  tomadaEn: z.string().datetime({ offset: true }).optional(), // la tablet puede mandar «…-05:00»
});
async function sedeDeFoto(id: string) {
  const r = await prisma.fotoClinica.findUnique({ where: { id }, select: { atencion: { select: { sedeId: true } } } });
  if (!r) throw new AppError('Foto no encontrada', 404);
  return r.atencion.sedeId;
}

router.post(
  '/atenciones/:id/fotos',
  ...registrar,
  async (req, _res, next) => {
    try { const { sedeId } = await sedeDeAtencion(req.params.id); assertSede(req, sedeId); next(); } catch (e) { next(e); }
  },
  subirFotoClinica,
  validarFotoClinicaReal,
  async (req, res) => {
    const archivo = req.file;
    if (!archivo) throw new AppError('Adjunta la foto en el campo "foto"', 400, 'ARCHIVO_REQUERIDO');
    try {
      const data = fotoSchema.parse(req.body ?? {});
      res.status(201).json(await b3.registrarFotoClinica({ ...ctx(req), atencionId: req.params.id, archivo, ...data }));
    } catch (e) {
      void borrarArchivo(rutaRelativaUpload(archivo.path)); // sin huérfanos si falló el registro
      throw e;
    }
  },
);

router.get('/fotos/:id', ...verHc, async (req, res) => {
  const f = await b3.archivoFotoClinica(req.params.id);
  await hc.assertLecturaClinica(req, f.atencion);
  res.setHeader('Cache-Control', 'private, no-store');
  res.type(f.mime);
  res.send(f.datos);
});

router.patch('/fotos/:id', ...registrar, async (req, res) => {
  const data = fotoSchema.partial().parse(req.body);
  assertSede(req, await sedeDeFoto(req.params.id));
  res.json(await b3.editarFotoClinica({ ...ctx(req), fotoId: req.params.id, ...data }));
});

router.delete('/fotos/:id', ...registrar, async (req, res) => {
  assertSede(req, await sedeDeFoto(req.params.id));
  res.json(await b3.eliminarFotoClinica({ ...ctx(req), fotoId: req.params.id }));
});

// Todas las fotos del paciente (para el antes/después), opcionalmente por zona
router.get('/paciente/:pacienteId/fotos', ...verHc, async (req, res) => {
  await hc.assertAccesoPaciente(user(req), req.params.pacienteId);
  const fotos = await b3.fotosDePaciente(req.params.pacienteId, (req.query.zona as string | undefined) || null);
  if (fotos.length) await hc.auditarLecturaHC({ ...ctx(req), pacienteId: req.params.pacienteId, origen: 'fotos' });
  res.json(fotos);
});

export default router;
