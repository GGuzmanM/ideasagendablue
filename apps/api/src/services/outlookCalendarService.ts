/**
 * Sincronización de la agenda de las profesionales Doy. Punto único de entrada:
 * `sincronizarCitaOutlook` decide el canal según la profesional:
 *   - Daniel Doy  → buzón Outlook (Microsoft Graph) en danieldoy@limablue.com.
 *   - Yasica Doy  → su Gmail personal por correo con invitación (.ics), porque
 *                   Graph no puede escribir en un buzón externo (ver
 *                   agendaGmailProfesional).
 * Es NO BLOQUEANTE: si falla, la cita igual queda en BD y se registra el error en
 * `cita.outlookSyncError` para que el reintentador lo reprocese (cualquier canal).
 *
 * El canal Outlook requiere una app registrada en Azure AD / Entra ID con permiso
 * de APLICACIÓN `Calendars.ReadWrite` (con consentimiento de admin) y estas
 * variables de entorno: AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET.
 * Si faltan, el canal Outlook queda inerte (no rompe nada).
 */
import { prisma } from '../db';
import { notificarCitaGmailProfesional, notificarReunionGmailProfesional } from './agendaGmailProfesional';
import { fechaDb, hoyLimaStr } from '../utils/fechaLima';

const TZ = 'America/Lima';
const tenantId = () => process.env.AZURE_TENANT_ID;
const clientId = () => process.env.AZURE_CLIENT_ID;
const clientSecret = () => process.env.AZURE_CLIENT_SECRET;

export function outlookConfigurado(): boolean {
  return !!(tenantId() && clientId() && clientSecret());
}

// ── Mapeo profesional → buzón Outlook (solo Daniel Doy) ────────────────────────
// Yasica Doy se notifica por Gmail (ver agendaGmailProfesional), no por Graph.
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

export function emailOutlookDeProfesional(nombres: string, apellidos: string): string | null {
  const n = norm(`${nombres} ${apellidos}`);
  if (n.includes('doy') && n.includes('daniel')) return 'danieldoy@limablue.com';
  return null;
}

// ── Token (client credentials), cacheado ~1h ───────────────────────────────────
let cachedToken: { value: string; exp: number } | null = null;

async function obtenerToken(): Promise<string> {
  if (cachedToken && cachedToken.exp > Date.now() + 60_000) return cachedToken.value;
  const url = `https://login.microsoftonline.com/${tenantId()}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: clientId()!,
    client_secret: clientSecret()!,
    grant_type: 'client_credentials',
    scope: 'https://graph.microsoft.com/.default',
  });
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  if (!res.ok) throw new Error(`Token Graph ${res.status}: ${await res.text()}`);
  const data = await res.json() as { access_token: string; expires_in?: number };
  cachedToken = { value: data.access_token, exp: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return cachedToken.value;
}

async function graph(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, payload?: unknown): Promise<any> {
  const token = await obtenerToken();
  const res = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  if (!res.ok) throw new Error(`Graph ${method} ${path} → ${res.status}: ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

// ── Lectura del calendario (sincronización INVERSA: Outlook → Limablue) ─────────
// Buzón del tenant a leer para un profesional: su emailAgenda si es @limablue.com, o el
// mapeo por nombre (Daniel). Graph solo puede leer buzones DENTRO del tenant; un Gmail/
// Hotmail externo (p.ej. Yasica) devuelve null → no se lee (no se puede).
export function emailTenantDeProfesional(nombres: string, apellidos: string, emailAgenda: string | null): string | null {
  if (emailAgenda && /@limablue\.com$/i.test(emailAgenda.trim())) return emailAgenda.trim();
  return emailOutlookDeProfesional(nombres, apellidos); // Daniel Doy (aunque no tenga emailAgenda)
}

export interface EventoCalendarioExterno {
  id: string;
  subject: string;
  inicioUtc: Date;
  finUtc: Date;
  isAllDay: boolean;
  showAs: string; // free | tentative | busy | oof | workingElsewhere | unknown
}

// Lee los eventos del calendario del buzón en [inicioIso, finIso). Usa `calendarView`, que
// EXPANDE las recurrencias en instancias concretas (a diferencia de /events). Devuelve tiempos
// en UTC. Sigue `@odata.nextLink` hasta un tope de páginas por seguridad.
export async function listarEventosCalendario(userEmail: string, inicioIso: string, finIso: string): Promise<EventoCalendarioExterno[]> {
  const base = `/users/${encodeURIComponent(userEmail)}/calendarView`
    + `?startDateTime=${encodeURIComponent(inicioIso)}&endDateTime=${encodeURIComponent(finIso)}`
    + `&$select=id,subject,start,end,isAllDay,showAs&$top=200&$orderby=start/dateTime`;
  const out: EventoCalendarioExterno[] = [];
  let path: string | null = base;
  for (let pagina = 0; path && pagina < 10; pagina++) {
    // El nextLink viene como URL absoluta; graph() antepone el host → recortarlo.
    const rel: string = path.startsWith('http') ? path.replace('https://graph.microsoft.com/v1.0', '') : path;
    const data = await graph('GET', rel);
    for (const e of (data?.value ?? []) as any[]) {
      // start/end.dateTime vienen en UTC sin sufijo 'Z' → se lo añadimos para parsear.
      out.push({
        id: e.id,
        subject: e.subject ?? '',
        inicioUtc: new Date(`${e.start.dateTime}Z`),
        finUtc: new Date(`${e.end.dateTime}Z`),
        isAllDay: !!e.isAllDay,
        showAs: e.showAs ?? 'unknown',
      });
    }
    path = (data?.['@odata.nextLink'] as string | undefined) ?? null;
  }
  return out;
}

// ── Construcción del evento Graph ───────────────────────────────────────────────
export interface CitaParaOutlook {
  pacienteNombre: string;
  servicioNombre: string;
  sedeNombre: string;
  fecha: string;          // YYYY-MM-DD
  horaInicio: string;     // HH:mm
  duracionMinutos: number;
}

function sumarMinutos(hhmm: string, mins: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const t = h * 60 + m + mins;
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

function eventoPayload(c: CitaParaOutlook) {
  return {
    subject: `Cita: ${c.pacienteNombre} — ${c.servicioNombre}`,
    body: { contentType: 'HTML', content: `Sede: ${c.sedeNombre}` },
    start: { dateTime: `${c.fecha}T${c.horaInicio}:00`, timeZone: TZ },
    end: { dateTime: `${c.fecha}T${sumarMinutos(c.horaInicio, c.duracionMinutos)}:00`, timeZone: TZ },
    location: { displayName: c.sedeNombre },
    reminderMinutesBeforeStart: 30,
    isReminderOn: true,
  };
}

// ── CRUD de eventos ─────────────────────────────────────────────────────────────
export async function crearEvento(userEmail: string, citaData: CitaParaOutlook): Promise<string> {
  const ev = await graph('POST', `/users/${encodeURIComponent(userEmail)}/events`, eventoPayload(citaData));
  return ev.id as string;
}

export async function actualizarEvento(userEmail: string, eventId: string, citaData: CitaParaOutlook): Promise<void> {
  await graph('PATCH', `/users/${encodeURIComponent(userEmail)}/events/${eventId}`, eventoPayload(citaData));
}

export async function eliminarEvento(userEmail: string, eventId: string): Promise<void> {
  await graph('DELETE', `/users/${encodeURIComponent(userEmail)}/events/${eventId}`);
}

/** ¿El evento está en ESE buzón? 404 (o 400: id de otro buzón) = no; cualquier otro error se propaga (no se borra nada a ciegas). */
async function existeEvento(userEmail: string, eventId: string): Promise<boolean> {
  try {
    await graph('GET', `/users/${encodeURIComponent(userEmail)}/events/${eventId}?$select=id`);
    return true;
  } catch (e) {
    if (e instanceof Error && /→ (400|404):/.test(e.message)) return false;
    throw e;
  }
}

/** Buzones del tenant que la Agenda escribe (profesionales con emailAgenda @limablue.com + Daniel por nombre). */
async function buzonesTenant(): Promise<string[]> {
  const profs = await prisma.profesional.findMany({
    where: { deletedAt: null, OR: [{ emailAgenda: { endsWith: '@limablue.com', mode: 'insensitive' } }, { apellidos: { contains: 'Doy', mode: 'insensitive' } }] },
    select: { nombres: true, apellidos: true, emailAgenda: true },
  });
  const set = new Set<string>();
  for (const p of profs) {
    const e = emailTenantDeProfesional(p.nombres, p.apellidos, p.emailAgenda);
    if (e) set.add(e.toLowerCase());
  }
  return [...set];
}

/**
 * 01-oct-2026: la cita cambió de persona (p. ej. la agenda automática la puso con Yasica y luego pasó a Doris): su
 * evento seguía en el Outlook de Yasica y la sincronización inversa lo traía como «Ocupado (Outlook)», tapando su
 * agenda. Si el evento no está en el buzón de quien atiende AHORA, se quita del buzón donde quedó y se olvida el id.
 */
async function soltarEventoDeOtroBuzon(citaId: string, eventId: string, buzonActual: string | null): Promise<void> {
  if (buzonActual && await existeEvento(buzonActual, eventId)) return; // sigue en su buzón: nada que hacer
  for (const b of await buzonesTenant()) {
    if (buzonActual && b === buzonActual.toLowerCase()) continue;
    if (await existeEvento(b, eventId)) { await eliminarEvento(b, eventId); break; }
  }
  await prisma.cita.update({ where: { id: citaId }, data: { outlookEventId: null } });
}

// ── Orquestador no bloqueante usado por las rutas ───────────────────────────────
type Accion = 'crear' | 'actualizar' | 'cancelar';

/**
 * Invitaciones por correo que nunca salieron porque el servidor no tiene Redis («…incr is not a function», hasta dic-2026).
 * Decisión del dueño (17-dic-2026): se quedan así. No se mandan atrasadas al corregir el error: solo se avisa de las citas
 * nuevas y de los cambios que se hagan de aquí en adelante. Se reconocen por el texto del error guardado (sin migración).
 */
const ERROR_SIN_REDIS = 'incr is not a function';
const avisoNuncaEnviado = (error: string | null) => !!error && error.includes(ERROR_SIN_REDIS);

export async function sincronizarCitaOutlook(accion: Accion, citaId: string): Promise<void> {
  try {
    const cita = await prisma.cita.findUnique({
      where: { id: citaId },
      include: { profesional: true, solicitadoProfesional: true, paciente: true, sede: true, servicio: true },
    });
    if (!cita) return;
    // Nada que sincronizar (sin profesional, sin buzón, o cancelada que nunca tuvo evento): se limpia el error anterior.
    // Antes quedaba puesto para siempre y esas citas llenaban el lote del reintentador (50 de 50 fallidas, 17-dic-2026).
    const nadaQueHacer = async () => {
      if (cita.outlookSyncError) await prisma.cita.update({ where: { id: citaId }, data: { outlookSyncError: null } });
    };
    if (!cita.profesional) return await nadaQueHacer();

    // Persona REAL que atiende: en baro "Solo X" la cita vive en una MÁQUINA (profesionalId =
    // "Baro 1") y el médico pedido va en solicitadoProfesional — el calendario es el de ESA
    // persona. Sin esto, las baro "Solo Daniel/Yasica" nunca llegaban a su celular.
    const persona = cita.solicitadoProfesional ?? cita.profesional;

    // Ruteo del canal según el buzón de la persona (Profesional.emailAgenda):
    //  - Buzón del tenant (@limablue.com) + Azure configurado → Microsoft Graph
    //    (escritura DIRECTA al calendario, aparece en 1-3 s). Es el canal rápido.
    //  - Buzón externo (Gmail/Hotmail), o Azure sin configurar → invitación .ics por
    //    correo (Graph no puede escribir un buzón fuera del tenant). Canal lento pero
    //    universal; también el fallback si aún no hay credenciales Azure.
    const destinoAgenda = persona.emailAgenda;
    const esBuzonTenant = !!destinoAgenda && /@limablue\.com$/i.test(destinoAgenda);

    // Evento que quedó en el Outlook de OTRA persona (la cita cambió de profesional) → se quita de ahí.
    if (cita.outlookEventId && outlookConfigurado()) {
      const buzonActual = esBuzonTenant ? destinoAgenda! : emailOutlookDeProfesional(persona.nombres, persona.apellidos);
      await soltarEventoDeOtroBuzon(citaId, cita.outlookEventId, buzonActual);
      const fresca = await prisma.cita.findUnique({ where: { id: citaId }, select: { outlookEventId: true } });
      cita.outlookEventId = fresca?.outlookEventId ?? null;
    }

    if (destinoAgenda && !(esBuzonTenant && outlookConfigurado())) {
      // Confirmarla o cancelarla no la «revive»: solo un cambio de día, hora o profesional ('actualizar') se avisa.
      if (accion !== 'actualizar' && avisoNuncaEnviado(cita.outlookSyncError)) return;
      await notificarCitaGmailProfesional(accion, cita, destinoAgenda);
      return;
    }

    // Canal Graph (requiere credenciales Azure). Buzón a escribir: el emailAgenda del
    // tenant si lo hay, o el mapeo por nombre (compat. Daniel Doy sin emailAgenda).
    if (!outlookConfigurado()) return; // inerte si no hay credenciales Azure
    const email = esBuzonTenant ? destinoAgenda! : emailOutlookDeProfesional(persona.nombres, persona.apellidos);
    if (!email) return await nadaQueHacer();

    // Cancelar: borrar el evento si existe y limpiar el id.
    if (accion === 'cancelar') {
      if (cita.outlookEventId) {
        await eliminarEvento(email, cita.outlookEventId);
        await prisma.cita.update({ where: { id: citaId }, data: { outlookEventId: null, outlookSyncError: null } });
      } else await nadaQueHacer();
      return;
    }

    const citaData: CitaParaOutlook = {
      pacienteNombre: `${cita.paciente.nombres} ${cita.paciente.apellidoPaterno}`.trim(),
      servicioNombre: cita.servicio.nombre,
      sedeNombre: cita.sede.nombre,
      fecha: cita.fecha.toISOString().slice(0, 10),
      horaInicio: cita.horaInicio,
      duracionMinutos: cita.duracionMinutos,
    };

    // Idempotente: si ya hay evento, se ACTUALIZA (no se duplica); si no, se crea.
    if (cita.outlookEventId) {
      await actualizarEvento(email, cita.outlookEventId, citaData);
      if (cita.outlookSyncError) await prisma.cita.update({ where: { id: citaId }, data: { outlookSyncError: null } });
    } else {
      const eventId = await crearEvento(email, citaData);
      await prisma.cita.update({ where: { id: citaId }, data: { outlookEventId: eventId, outlookSyncError: null } });
    }
  } catch (e) {
    // No bloquear el flujo; registrar el fallo para reintento posterior.
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[outlook] sync ${accion} cita ${citaId} falló:`, msg);
    try { await prisma.cita.update({ where: { id: citaId }, data: { outlookSyncError: msg.slice(0, 500) } }); } catch { /* noop */ }
  }
}

// ── Reuniones administrativas (BloqueoAgenda esReunion) → agenda del profesional ──
export interface ReunionParaOutlook {
  motivo: string;
  fecha: string;       // YYYY-MM-DD
  horaInicio: string;  // HH:mm
  horaFin: string;     // HH:mm
}

function eventoReunionPayload(r: ReunionParaOutlook) {
  return {
    subject: `Reunión: ${r.motivo}`,
    body: { contentType: 'HTML', content: 'Reunión administrativa · Limablue' },
    start: { dateTime: `${r.fecha}T${r.horaInicio}:00`, timeZone: TZ },
    end: { dateTime: `${r.fecha}T${r.horaFin}:00`, timeZone: TZ },
    location: { displayName: 'Limablue' },
    showAs: 'busy',
    reminderMinutesBeforeStart: 15,
    isReminderOn: true,
  };
}

/**
 * Sincroniza una REUNIÓN (BloqueoAgenda con esReunion=true) con la agenda del profesional:
 * Daniel Doy → su buzón Outlook (Graph); Yasica Doy → su Gmail (.ics). NO bloqueante: si
 * falla, deja `bloqueoAgenda.outlookSyncError` para el reintentador. Solo actúa sobre reuniones.
 */
export async function sincronizarReunionOutlook(accion: Accion, bloqueoId: string): Promise<void> {
  try {
    const b = await prisma.bloqueoAgenda.findUnique({ where: { id: bloqueoId }, include: { profesional: true } });
    if (!b) return;
    const nadaQueHacer = async () => { // igual que en las citas: sin esto el error queda puesto para siempre
      if (b.outlookSyncError) await prisma.bloqueoAgenda.update({ where: { id: bloqueoId }, data: { outlookSyncError: null } });
    };
    if (!b.esReunion) return; // en los bloqueos importados `outlookSyncError` guarda marcas propias: no tocarlas
    if (!b.profesional || !b.horaInicio || !b.horaFin) return await nadaQueHacer();
    const fecha = b.fechaInicio.toISOString().slice(0, 10);

    // Mismo ruteo que las citas: buzón del tenant + Azure → Graph directo; externo o
    // sin Azure → invitación .ics por correo.
    const destinoAgenda = b.profesional.emailAgenda;
    const esBuzonTenant = !!destinoAgenda && /@limablue\.com$/i.test(destinoAgenda);
    if (destinoAgenda && !(esBuzonTenant && outlookConfigurado())) {
      if (accion !== 'actualizar' && avisoNuncaEnviado(b.outlookSyncError)) return; // igual que en las citas
      await notificarReunionGmailProfesional(accion, { id: b.id, fechaInicio: b.fechaInicio, horaInicio: b.horaInicio, horaFin: b.horaFin, motivo: b.motivo }, destinoAgenda);
      return;
    }

    // Canal Graph (requiere credenciales Azure).
    if (!outlookConfigurado()) return;
    const email = esBuzonTenant ? destinoAgenda! : emailOutlookDeProfesional(b.profesional.nombres, b.profesional.apellidos);
    if (!email) return await nadaQueHacer();
    const r: ReunionParaOutlook = { motivo: b.motivo, fecha, horaInicio: b.horaInicio, horaFin: b.horaFin };

    if (accion === 'cancelar') {
      if (b.outlookEventId) {
        await eliminarEvento(email, b.outlookEventId);
        await prisma.bloqueoAgenda.update({ where: { id: bloqueoId }, data: { outlookEventId: null, outlookSyncError: null } });
      } else await nadaQueHacer();
      return;
    }

    // Idempotente: si ya hay evento, se ACTUALIZA; si no, se crea.
    if (b.outlookEventId) {
      await graph('PATCH', `/users/${encodeURIComponent(email)}/events/${b.outlookEventId}`, eventoReunionPayload(r));
      if (b.outlookSyncError) await prisma.bloqueoAgenda.update({ where: { id: bloqueoId }, data: { outlookSyncError: null } });
    } else {
      const ev = await graph('POST', `/users/${encodeURIComponent(email)}/events`, eventoReunionPayload(r));
      await prisma.bloqueoAgenda.update({ where: { id: bloqueoId }, data: { outlookEventId: ev.id as string, outlookSyncError: null } });
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[outlook] sync ${accion} reunión ${bloqueoId} falló:`, msg);
    try { await prisma.bloqueoAgenda.update({ where: { id: bloqueoId }, data: { outlookSyncError: msg.slice(0, 500) } }); } catch { /* noop */ }
  }
}

const ESTADOS_CANCELADOS = ['cancelada', 'no_show', 'reprogramada'];

/**
 * Reprocesa las citas cuya última sincronización con Outlook falló
 * (`outlookSyncError != null`). Elige la acción según el estado actual de la cita:
 * cancelada/no-show/reprogramada → borra el evento; el resto → crea/actualiza.
 * `sincronizarCitaOutlook` limpia `outlookSyncError` cuando tiene éxito.
 * Solo de HOY en adelante, y sin los avisos que nunca salieron por la falta de Redis (`ERROR_SIN_REDIS`): no se mandan atrasados.
 */
export async function reintentarOutlookFallidos(limite = 50): Promise<{ intentadas: number; ok: number; fallidas: number }> {
  if (!outlookConfigurado()) return { intentadas: 0, ok: 0, fallidas: 0 };

  const hoy = fechaDb(hoyLimaStr());
  const citas = await prisma.cita.findMany({
    where: { outlookSyncError: { not: null }, deletedAt: null, fecha: { gte: hoy }, NOT: { outlookSyncError: { contains: ERROR_SIN_REDIS } } },
    select: { id: true, estado: true },
    orderBy: { actualizadoEn: 'asc' },
    take: limite,
  });

  let ok = 0, fallidas = 0;
  for (const c of citas) {
    const accion: Accion = ESTADOS_CANCELADOS.includes(c.estado) ? 'cancelar' : 'crear';
    await sincronizarCitaOutlook(accion, c.id);
    const tras = await prisma.cita.findUnique({ where: { id: c.id }, select: { outlookSyncError: true } });
    if (tras?.outlookSyncError) fallidas++; else ok++;
  }

  // Reuniones (BloqueoAgenda) cuya sincronización falló: reintentar crear/actualizar.
  const reuniones = await prisma.bloqueoAgenda.findMany({
    where: { esReunion: true, outlookSyncError: { not: null }, deletedAt: null, fechaInicio: { gte: hoy }, NOT: { outlookSyncError: { contains: ERROR_SIN_REDIS } } },
    select: { id: true },
    orderBy: { actualizadoEn: 'asc' },
    take: limite,
  });
  for (const b of reuniones) {
    await sincronizarReunionOutlook('crear', b.id);
    const tras = await prisma.bloqueoAgenda.findUnique({ where: { id: b.id }, select: { outlookSyncError: true } });
    if (tras?.outlookSyncError) fallidas++; else ok++;
  }

  return { intentadas: citas.length + reuniones.length, ok, fallidas };
}
