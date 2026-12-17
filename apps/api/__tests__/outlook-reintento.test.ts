// 17-dic-2026: los registros del servidor mostraban «incr is not a function» en cada aviso y el reintentador con
// 50 fallidas de 50 en cada vuelta. Sin Redis (COLA_MODO="db") las invitaciones deben salir igual y lo que no tiene nada
// que sincronizar no debe quedarse en la cola.
process.env.COLA_MODO = 'db';
process.env.AZURE_TENANT_ID = process.env.AZURE_CLIENT_ID = process.env.AZURE_CLIENT_SECRET = 'prueba';

const citaFindUnique = jest.fn();
const citaFindMany = jest.fn();
const citaUpdate = jest.fn();
const bloqueoFindMany = jest.fn();
const enviarEmail = jest.fn();
jest.mock('../src/db', () => ({
  prisma: {
    cita: { findUnique: (a: unknown) => citaFindUnique(a), findMany: (a: unknown) => citaFindMany(a), update: (a: unknown) => citaUpdate(a) },
    bloqueoAgenda: { findMany: (a: unknown) => bloqueoFindMany(a), findUnique: jest.fn(), update: jest.fn() },
    profesional: { findMany: async () => [] },
  },
}));
jest.mock('../src/services/emailService', () => ({
  enviarEmail: (a: unknown) => enviarEmail(a), resendConfigurado: () => true, getRemitenteEmail: async () => 'agenda@prueba.pe',
}));

import { reintentarOutlookFallidos, sincronizarCitaOutlook } from '../src/services/outlookCalendarService';
import { siguienteSequence } from '../src/services/agendaGmailProfesional';
import { fechaDb, hoyLimaStr } from '../src/utils/fechaLima';

let cita: Record<string, unknown>;
const base = (extra: Record<string, unknown>) => ({
  id: 'c1', estado: 'agendada', fecha: fechaDb('2027-01-15'), horaInicio: '10:00', duracionMinutos: 30,
  outlookEventId: null, outlookSyncError: 'Graph 503', solicitadoProfesional: null,
  profesional: { nombres: 'Ana', apellidos: 'Prueba', emailAgenda: null },
  paciente: { nombres: 'Luis', apellidoPaterno: 'Prueba' }, sede: { nombre: 'One', direccion: 'Av. 1' },
  servicio: { nombre: 'Podología', duracionMinutos: 30 }, ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  citaFindUnique.mockImplementation(async () => ({ ...cita }));
  citaUpdate.mockImplementation(async ({ data }: { data: object }) => Object.assign(cita, data));
  citaFindMany.mockImplementation(async () => [{ id: 'c1', estado: cita.estado }]);
  bloqueoFindMany.mockResolvedValue([]);
  enviarEmail.mockResolvedValue(undefined);
});

describe('aviso por invitación de correo, sin Redis', () => {
  it('la invitación de una cita nueva sale y no queda error', async () => {
    cita = base({ outlookSyncError: null, profesional: { nombres: 'Ana', apellidos: 'Prueba', emailAgenda: 'ana@gmail.com' } });
    await sincronizarCitaOutlook('crear', 'c1'); // cita nueva
    expect(enviarEmail).toHaveBeenCalledTimes(1);
    expect(enviarEmail.mock.calls[0][0].ics.contenido).toMatch(/SEQUENCE:\d+/);
    expect(cita.outlookSyncError).toBeNull();
  });
  it('si el correo falla, el error queda guardado para reintentar', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    cita = base({ outlookSyncError: null, profesional: { nombres: 'Ana', apellidos: 'Prueba', emailAgenda: 'ana@gmail.com' } });
    enviarEmail.mockRejectedValueOnce(new Error('sin conexión'));
    await sincronizarCitaOutlook('crear', 'c1');
    expect(cita.outlookSyncError).toBe('sin conexión');
    log.mockRestore();
  });
  it('el número de versión crece con el tiempo, supera a los contadores viejos y cabe en un entero de iCalendar', () => {
    const a = siguienteSequence(new Date('2026-12-17T10:00:00Z'));
    expect(siguienteSequence(new Date('2026-12-17T10:00:05Z'))).toBe(a + 5);
    expect(a).toBeGreaterThan(1_000_000);
    expect(siguienteSequence(new Date('2060-01-01T00:00:00Z'))).toBeLessThan(2_147_483_647);
  });
});

describe('reintentador: nada se queda trabado en la cola', () => {
  it.each([
    ['cancelada que nunca tuvo evento', { estado: 'cancelada', profesional: { nombres: 'Daniel', apellidos: 'Doy', emailAgenda: null } }],
    ['profesional sin buzón', {}],
    ['cita sin profesional', { profesional: null }],
  ])('%s: se da por resuelta', async (_n, extra) => {
    cita = base(extra);
    expect(await reintentarOutlookFallidos()).toEqual({ intentadas: 1, ok: 1, fallidas: 0 });
    expect(cita.outlookSyncError).toBeNull();
    expect(enviarEmail).not.toHaveBeenCalled();
  });
  it('solo toma citas y reuniones de hoy en adelante', async () => {
    cita = base({});
    await reintentarOutlookFallidos();
    const hoy = fechaDb(hoyLimaStr());
    expect(citaFindMany.mock.calls[0][0].where.fecha).toEqual({ gte: hoy });
    expect(bloqueoFindMany.mock.calls[0][0].where.fechaInicio).toEqual({ gte: hoy });
  });
});

describe('avisos que nunca salieron por la falta de Redis: se quedan así (decisión del dueño)', () => {
  const atrasada = { outlookSyncError: 'Fe.incr is not a function', profesional: { nombres: 'Ana', apellidos: 'Prueba', emailAgenda: 'ana@gmail.com' } };
  it('el reintentador no los toma', async () => {
    cita = base({});
    await reintentarOutlookFallidos();
    const NOT = { outlookSyncError: { contains: 'incr is not a function' } };
    expect(citaFindMany.mock.calls[0][0].where).toMatchObject({ outlookSyncError: { not: null }, NOT });
    expect(bloqueoFindMany.mock.calls[0][0].where).toMatchObject({ outlookSyncError: { not: null }, NOT });
  });
  it('si el paciente confirma una de esas citas, o se cancela, no sale ningún correo', async () => {
    cita = base(atrasada);
    await sincronizarCitaOutlook('crear', 'c1'); // «confirmada» sincroniza con 'crear'
    await sincronizarCitaOutlook('cancelar', 'c1');
    expect(enviarEmail).not.toHaveBeenCalled();
    expect(cita.outlookSyncError).toBe('Fe.incr is not a function');
  });
  it('si se reprograma desde ahora, ese cambio sí se avisa', async () => {
    cita = base(atrasada);
    await sincronizarCitaOutlook('actualizar', 'c1');
    expect(enviarEmail).toHaveBeenCalledTimes(1);
    expect(cita.outlookSyncError).toBeNull();
  });
});
