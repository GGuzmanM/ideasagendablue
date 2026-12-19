/** Excel del Visor (auditor de médicos): sin Fisioterapia, solo Podología y Baropodometría (18-dic-2026). */
const findMany = jest.fn();
jest.mock('../src/db', () => ({ prisma: { cita: { findMany: (...a: unknown[]) => findMany(...a) }, consentimientoInformado: { findMany: async () => [] } } }));
import { generarExcelVisor, SIN_FISIOTERAPIA } from '../src/services/visorExcelService';

describe('Excel del Visor sin Fisioterapia', () => {
  it('la consulta deja fuera el área de Fisioterapia y a las fisioterapeutas', async () => {
    findMany.mockResolvedValue([]);
    await generarExcelVisor({ fecha: new Date('2026-12-18T00:00:00Z'), soloConProcedimiento: false, verRecetaMedica: true, periodo: 'Día 18/12/2026', sedeNombre: 'Todas las sedes', generadoPor: 'prueba' });
    const where = findMany.mock.calls[0][0].where;
    expect(where.NOT).toEqual(SIN_FISIOTERAPIA.NOT);
    expect(where.NOT).toEqual([
      { unidadNegocio: { nombre: { contains: 'fisioterap', mode: 'insensitive' } } },
      { profesional: { tipo: 'fisioterapeuta' } },
    ]);
  });
});
