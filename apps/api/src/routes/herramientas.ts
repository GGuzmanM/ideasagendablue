import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { requireAuth, requirePermiso, requireRol } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { enviarEmail, resendConfigurado, estadoDominio, DOMINIO_ENVIO } from '../services/emailService';
import { renderPlantillaPrueba } from '../services/emailTemplates';

const router = Router();

// ─── Helpers ──────────────────────────────────────────────────────────────────
// Config pública del remitente. NUNCA expone la API key de Resend ni el refreshToken.
async function configPublica() {
  const cfg = await prisma.mailConfig.findFirst({ where: { isActive: true }, orderBy: { actualizadoEn: 'desc' } });
  return {
    fromEmail: cfg?.fromEmail ?? process.env.MAIL_FROM_ADDRESS ?? '',
    fromName: cfg?.fromName ?? process.env.MAIL_FROM_NAME ?? 'Limablue Podología',
    provider: cfg?.provider ?? 'resend',
    isActive: cfg?.isActive ?? false,
    // "Conectado" con Resend = hay API key en el entorno. El estado del dominio
    // verificado (Resend GET domains) lo expone el endpoint de la CAPA 4.
    connected: resendConfigurado(),
    actualizadoEn: cfg?.actualizadoEn ?? null,
  };
}

// ─── GET /herramientas/mail-config ────────────────────────────────────────────
router.get('/mail-config', requireAuth, requirePermiso('config.editar'), async (_req, res) => {
  res.json(await configPublica());
});

// ─── PUT /herramientas/mail-config ────────────────────────────────────────────
// Guarda correo y nombre del remitente (se usan como From en Resend).
router.put('/mail-config', requireAuth, requirePermiso('config.editar'), async (req, res) => {
  const { fromEmail, fromName } = z
    .object({
      fromEmail: z
        .string()
        .email('Correo inválido')
        .refine(
          (e) => e.trim().toLowerCase().endsWith(`@${DOMINIO_ENVIO}`),
          `El correo remitente debe ser del dominio @${DOMINIO_ENVIO} (el único verificado en Resend).`,
        ),
      fromName: z.string().min(1).max(120),
    })
    .parse(req.body);

  const existente = await prisma.mailConfig.findFirst({ where: { isActive: true } });
  if (existente) {
    await prisma.mailConfig.update({ where: { id: existente.id }, data: { fromEmail, fromName } });
  } else {
    await prisma.mailConfig.create({ data: { fromEmail, fromName, isActive: true, creadoPor: req.user?.userId } });
  }

  res.json(await configPublica());
});

// ─── GET /herramientas/mail-config/dominio ────────────────────────────────────
// Estado del dominio de envío en Resend (verified/pending/failed) + región.
// Consulta Resend desde el backend con la API key del entorno; NUNCA la expone.
// Respuesta cacheada 5 min en memoria (ver emailService.estadoDominio).
router.get('/mail-config/dominio', requireAuth, requirePermiso('config.editar'), async (_req, res) => {
  if (!resendConfigurado()) {
    return res.json({ configurado: false, dominio: DOMINIO_ENVIO, estado: null, region: null });
  }
  try {
    const info = await estadoDominio();
    res.json({ configurado: true, ...info });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error consultando Resend';
    throw new AppError(`No se pudo consultar el estado del dominio en Resend: ${msg}`, 502, 'DOMINIO_ESTADO_FALLIDO');
  }
});

// ─── GET /herramientas/mail-config/oauth/url ──────────────────────────────────
// DEPRECADO - migrado a Resend [2026-07-07]. El flujo OAuth de Gmail ya no se usa
// (Resend usa una API key estática del entorno). Se conserva la ruta para no romper
// clientes viejos: responde 410 con un mensaje claro.
router.get('/mail-config/oauth/url', requireAuth, requirePermiso('config.editar'), () => {
  throw new AppError(
    'La conexión con Google (Gmail) fue reemplazada por Resend; ya no se conecta ninguna cuenta.',
    410,
    'GMAIL_DEPRECADO',
  );
});

// ─── GET /herramientas/mail-config/oauth/callback ─────────────────────────────
// DEPRECADO - migrado a Resend [2026-07-07]. Página inerte por si Google aún redirige.
router.get('/mail-config/oauth/callback', (_req, res) => {
  res.status(410).send(`<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"/><title>Limablue · Correo</title></head>
<body style="font-family:Arial,Helvetica,sans-serif;background:#eef2f7;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
  <div style="background:#fff;border-radius:16px;padding:40px;text-align:center;max-width:380px;box-shadow:0 1px 6px rgba(15,23,42,.1);">
    <div style="font-size:40px;margin-bottom:8px;">✉️</div>
    <h1 style="color:#0f172a;font-size:18px;margin:0 0 8px;">Ya no es necesario conectar Gmail</h1>
    <p style="color:#475569;font-size:14px;line-height:1.6;margin:0;">El envío de correos ahora usa Resend. Puedes cerrar esta ventana.</p>
  </div>
</body></html>`);
});

// ─── POST /herramientas/mail-config/test ──────────────────────────────────────
// Envía un correo de prueba vía Resend al destinatario indicado por el admin.
router.post('/mail-config/test', requireAuth, requirePermiso('config.editar'), async (req, res) => {
  const { to } = z.object({ to: z.string().email('Correo de destino inválido') }).parse(req.body);

  if (!resendConfigurado()) {
    throw new AppError(
      'RESEND_API_KEY ausente — envío omitido. Configura la API key de Resend en el entorno del servidor.',
      400,
      'RESEND_NO_CONFIGURADO',
    );
  }

  try {
    const enviado = await enviarEmail({
      to,
      subject: 'Correo de prueba · Limablue Agenda',
      html: renderPlantillaPrueba(),
    });
    res.json({ ok: true, to, id: enviado?.id ?? null });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error al enviar';
    throw new AppError(`No se pudo enviar el correo de prueba: ${msg}`, 502, 'ENVIO_FALLIDO');
  }
});

// =============================================================================
// LOGS DEL SERVIDOR (SOLO ADMIN)
// Permite listar, previsualizar filtrando fallos/lentos, descargar y limpiar
// archivos diarios agenda-AAAA-MM-DD.log (y respaldos.log) sin entrar por RDP.
// =============================================================================

const RE_LOG_AGENDA = /^agenda-(\d{4}-\d{2}-\d{2})\.log$/;
const RE_LOG_ERROR = /Error no manejado|El API se detuvo|ERROR|Error:|Exception|Unhandled|PrismaClient|ECONNREFUSED|ETIMEDOUT|FATAL|HTTP\/[\d.]+" 5\d{2} /i;
const RE_LOG_5XX = /HTTP\/[\d.]+" 5\d{2} /;
const RE_LOG_LENTO = /\[LENTO\]/;

function obtenerDirLogs(): string {
  if (process.env.LOGS_DIR) return path.resolve(process.env.LOGS_DIR);
  const base = process.env.LIMABLUE_DATOS
    || path.join(process.env.ProgramData || 'C:\\ProgramData', 'Limablue Agenda');
  return path.resolve(base, 'logs');
}

function obtenerRutaRespaldosLog(): string {
  if (process.env.RESPALDOS_LOG) return path.resolve(process.env.RESPALDOS_LOG);
  const base = process.env.LIMABLUE_DATOS
    || path.join(process.env.ProgramData || 'C:\\ProgramData', 'Limablue Agenda');
  return path.resolve(base, 'respaldos', 'respaldos.log');
}

function resolverArchivoLog(nombre: string): { ruta: string; nombreSeguro: string; tipo: 'agenda' | 'respaldos' } {
  if (nombre === 'respaldos.log') {
    const ruta = obtenerRutaRespaldosLog();
    if (!fs.existsSync(ruta)) throw new AppError('El archivo de respaldos no existe todavía.', 404, 'LOG_NO_ENCONTRADO');
    return { ruta, nombreSeguro: 'respaldos.log', tipo: 'respaldos' };
  }
  if (!RE_LOG_AGENDA.test(nombre)) {
    throw new AppError('Nombre de archivo de log no permitido.', 400, 'LOG_NOMBRE_INVALIDO');
  }
  const dir = obtenerDirLogs();
  const ruta = path.resolve(dir, nombre);
  if (path.dirname(ruta) !== dir) {
    throw new AppError('Ruta de log inválida.', 400, 'LOG_RUTA_INVALIDA');
  }
  if (!fs.existsSync(ruta)) {
    throw new AppError('No se encontró el archivo de log solicitado.', 404, 'LOG_NO_ENCONTRADO');
  }
  return { ruta, nombreSeguro: nombre, tipo: 'agenda' };
}

function redactarLineaSensible(linea: string): string {
  return linea
    .replace(/([?&](?:token|sig|access_token|apikey|api_key|key|password|secret)=)[^&#\s]*/gi, '$1***')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi, '$1***')
    .replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+(@)/gi, '$1***$2');
}

function fechaHoyLima(): string {
  return new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10);
}

// ─── GET /herramientas/logs-servidor ──────────────────────────────────────────
router.get('/logs-servidor', requireAuth, requireRol('admin'), async (_req, res) => {
  const dir = obtenerDirLogs();
  const retencionDias = process.env.LOGS_RETENCION_DIAS !== undefined
    ? Math.max(0, Number(process.env.LOGS_RETENCION_DIAS) || 0)
    : 20;
  const maxMb = process.env.LOGS_MAX_MB !== undefined
    ? Math.max(0, Number(process.env.LOGS_MAX_MB) || 0)
    : 500;

  const archivos: Array<{
    nombre: string;
    fecha: string | null;
    tamanoBytes: number;
    modificadoEn: string;
    tipo: 'agenda' | 'respaldos';
  }> = [];

  const directorioExiste = fs.existsSync(dir);
  if (directorioExiste) {
    for (const nombre of fs.readdirSync(dir)) {
      const m = RE_LOG_AGENDA.exec(nombre);
      if (!m) continue;
      const ruta = path.join(dir, nombre);
      try {
        const st = fs.statSync(ruta);
        if (!st.isFile()) continue;
        archivos.push({
          nombre,
          fecha: m[1],
          tamanoBytes: st.size,
          modificadoEn: st.mtime.toISOString(),
          tipo: 'agenda',
        });
      } catch { /* ignorar archivo inaccesible */ }
    }
  }

  archivos.sort((a, b) => (b.fecha ?? '').localeCompare(a.fecha ?? ''));

  const rutaResp = obtenerRutaRespaldosLog();
  if (fs.existsSync(rutaResp)) {
    try {
      const st = fs.statSync(rutaResp);
      if (st.isFile()) {
        archivos.push({
          nombre: 'respaldos.log',
          fecha: null,
          tamanoBytes: st.size,
          modificadoEn: st.mtime.toISOString(),
          tipo: 'respaldos',
        });
      }
    } catch { /* ignorar */ }
  }

  const totalBytes = archivos.reduce((acc, a) => acc + a.tamanoBytes, 0);
  res.json({
    directorioExiste,
    retencionDias,
    maxMb,
    totalBytes,
    archivos,
  });
});

// ─── GET /herramientas/logs-servidor/:nombre/preview ──────────────────────────
router.get('/logs-servidor/:nombre/preview', requireAuth, requireRol('admin'), async (req, res) => {
  const { ruta, nombreSeguro } = resolverArchivoLog(req.params.nombre);
  const filtroRaw = String(req.query.filtro || 'errores');
  const filtro = filtroRaw === 'lentos' || filtroRaw === 'todos' ? filtroRaw : 'errores';
  const q = String(req.query.q || '').trim().toLowerCase();
  const maxLineas = Math.min(800, Math.max(50, Number(req.query.lineas) || 300));

  let totalLineasArchivo = 0;
  let totalCoincidencias = 0;
  let errores5xx = 0;
  let noManejados = 0;
  let reinicios = 0;
  let lentos = 0;
  let erroresGenerales = 0;

  // Ring buffer simple de las últimas N coincidencias para no saturar memoria
  const ultimas: string[] = [];

  const rl = readline.createInterface({
    input: fs.createReadStream(ruta, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  for await (const raw of rl) {
    totalLineasArchivo += 1;
    const es5xx = RE_LOG_5XX.test(raw);
    const esNoManejado = raw.includes('Error no manejado');
    const esReinicio = raw.includes('El API se detuvo');
    const esLento = RE_LOG_LENTO.test(raw);
    const esError = es5xx || esNoManejado || esReinicio || RE_LOG_ERROR.test(raw);

    if (es5xx) errores5xx += 1;
    if (esNoManejado) noManejados += 1;
    if (esReinicio) reinicios += 1;
    if (esLento) lentos += 1;
    if (esError) erroresGenerales += 1;

    let pasa = true;
    if (filtro === 'errores') pasa = esError;
    else if (filtro === 'lentos') pasa = esLento;
    if (pasa && q && !raw.toLowerCase().includes(q)) pasa = false;

    if (pasa) {
      totalCoincidencias += 1;
      if (ultimas.length >= maxLineas) ultimas.shift();
      ultimas.push(redactarLineaSensible(raw));
    }
  }

  res.json({
    nombre: nombreSeguro,
    filtro,
    totalLineasArchivo,
    totalCoincidencias,
    truncado: totalCoincidencias > ultimas.length,
    resumen: {
      errores: erroresGenerales,
      errores5xx,
      noManejados,
      reinicios,
      lentos,
    },
    lineas: ultimas,
  });
});

// ─── GET /herramientas/logs-servidor/:nombre/descargar ────────────────────────
router.get('/logs-servidor/:nombre/descargar', requireAuth, requireRol('admin'), async (req, res) => {
  const { ruta, nombreSeguro } = resolverArchivoLog(req.params.nombre);
  const soloFallos = req.query.soloFallos === '1' || req.query.soloFallos === 'true';
  const nombreDescarga = soloFallos ? `fallos-${nombreSeguro}` : nombreSeguro;

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${nombreDescarga}"`);
  res.setHeader('Cache-Control', 'no-store');

  const rl = readline.createInterface({
    input: fs.createReadStream(ruta, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let escritas = 0;
  for await (const raw of rl) {
    if (soloFallos && !RE_LOG_ERROR.test(raw) && !RE_LOG_LENTO.test(raw)) continue;
    res.write(`${redactarLineaSensible(raw)}\n`);
    escritas += 1;
  }

  if (soloFallos && escritas === 0) {
    res.write(`# Sin errores ni peticiones lentas registrados en ${nombreSeguro}\n`);
  }
  res.end();
});

// ─── POST /herramientas/logs-servidor/limpiar ─────────────────────────────────
router.post('/logs-servidor/limpiar', requireAuth, requireRol('admin'), async (_req, res) => {
  const dir = obtenerDirLogs();
  const retencionDias = process.env.LOGS_RETENCION_DIAS !== undefined
    ? Math.max(0, Number(process.env.LOGS_RETENCION_DIAS) || 0)
    : 20;

  if (retencionDias === 0 || !fs.existsSync(dir)) {
    return res.json({ borrados: 0, bytesLiberados: 0, retencionDias });
  }

  const hoyStr = fechaHoyLima();
  const limiteMs = Date.parse(`${hoyStr}T00:00:00Z`) - retencionDias * 86_400_000;
  let borrados = 0;
  let bytesLiberados = 0;

  for (const nombre of fs.readdirSync(dir)) {
    const m = /^agenda-(\d{4}-\d{2}-\d{2})\.log(?:\.gz)?$/.exec(nombre);
    if (!m) continue;
    if (m[1] >= hoyStr) continue;
    const fechaMs = Date.parse(`${m[1]}T00:00:00Z`);
    if (fechaMs >= limiteMs) continue;
    const ruta = path.join(dir, nombre);
    try {
      const st = fs.statSync(ruta);
      fs.unlinkSync(ruta);
      borrados += 1;
      bytesLiberados += st.size;
    } catch { /* ocupado */ }
  }

  res.json({ borrados, bytesLiberados, retencionDias });
});

export default router;
