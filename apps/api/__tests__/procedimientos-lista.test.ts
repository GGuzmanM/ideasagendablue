// 03-dic-2026: lista de procedimientos de la historia (pedido del médico auditor) y lectura de la historia entre sedes.
import { TIPOS_PROCEDIMIENTO, TIPOS_PROCEDIMIENTO_RETIRADOS, etiquetaTipoProcedimiento } from '../src/services/bloque3Service';
import { assertLecturaClinica, puedeAccederPaciente } from '../src/services/historiaClinicaService';
import type { AuthPayload } from '../src/middleware/auth';
import { fotoConsentimiento } from '../src/services/visorExcelService';
// La pantalla repite la lista: esta prueba las mantiene iguales.
import { TIPO_PROCEDIMIENTO_LABEL, TIPOS_PROCEDIMIENTO_RETIRADOS as RETIRADOS_PANTALLA, TIPOS_PROCEDIMIENTO_FORMULARIO } from '../../web/src/api/tiposProcedimiento';

describe('lista de procedimientos', () => {
  it('lo que se ofrece para registrar: la lista que definieron los doctores (04-dic-2026), en su orden', () => {
    expect(TIPOS_PROCEDIMIENTO_FORMULARIO).toEqual(['matricectomia', 'retiro_lateral', 'retiro_lamina', 'cauterizacion_vph', 'ortonixia', 'extraccion_nucleo', 'infiltracion_heloma', 'otro']);
    expect(TIPOS_PROCEDIMIENTO_FORMULARIO.map((t) => TIPO_PROCEDIMIENTO_LABEL[t]))
      .toEqual(['Matricectomía', 'Retiro de lateral', 'Retiro de uña', 'Cauterización de VPH', 'Ortonixia', 'Extracción de núcleo', 'Infiltración de heloma dorsal', 'Otros']);
  });
  it('retirados: quiropodia, láser, onicotomía, debridación, curación e infiltración genérica; igual en la pantalla y en el servidor', () => {
    expect([...TIPOS_PROCEDIMIENTO_RETIRADOS].sort()).toEqual(['curacion', 'debridacion', 'infiltracion', 'laser', 'onicotomia', 'quiropodia']);
    expect([...RETIRADOS_PANTALLA].sort()).toEqual([...TIPOS_PROCEDIMIENTO_RETIRADOS].sort());
  });
  it('un retirado sigue siendo un tipo válido (lo ya guardado se ve y se edita) y conserva su nombre', () => {
    for (const t of TIPOS_PROCEDIMIENTO_RETIRADOS) {
      expect(TIPOS_PROCEDIMIENTO as readonly string[]).toContain(t);
      expect(TIPO_PROCEDIMIENTO_LABEL[t as keyof typeof TIPO_PROCEDIMIENTO_LABEL]).toBeTruthy();
    }
    expect(etiquetaTipoProcedimiento('laser')).toBe('Láser');
    // La infiltración ya registrada conserva su nombre: la nueva («de heloma dorsal») es otra clave.
    expect(TIPO_PROCEDIMIENTO_LABEL.infiltracion).toBe('Infiltración');
    expect(etiquetaTipoProcedimiento('infiltracion')).toBe('Infiltración');
  });
  it('el servidor acepta lo que la pantalla ofrece, con el mismo nombre', () => {
    for (const t of TIPOS_PROCEDIMIENTO_FORMULARIO) {
      expect(TIPOS_PROCEDIMIENTO as readonly string[]).toContain(t);
      if (t !== 'otro') expect(etiquetaTipoProcedimiento(t)).toBe(TIPO_PROCEDIMIENTO_LABEL[t]);
    }
  });
});

describe('leer la historia de un paciente desde otra sede', () => {
  const usuario = (rol: string, sedes: string[]): AuthPayload => ({ userId: 'u', email: 'x@x', rol, sedes, permisos: ['hc.ver'] } as unknown as AuthPayload);
  const pieza = { sedeId: 'lince', pacienteId: 'p1' }; // una receta emitida en Lince

  it('el médico de Paz Soldán lee la receta emitida en Lince', async () => {
    await expect(assertLecturaClinica({ user: usuario('medico', ['paz-soldan']) }, pieza)).resolves.toBeUndefined();
    await expect(puedeAccederPaciente(usuario('medico', ['paz-soldan']), 'p1')).resolves.toBe(true);
  });
  it('los roles que ven todas las sedes siguen igual', async () => {
    for (const rol of ['admin', 'coordinadora_sedes', 'recepcionista', 'medico_auditor']) {
      await expect(assertLecturaClinica({ user: usuario(rol, []) }, pieza)).resolves.toBeUndefined();
    }
  });
  it('quien no tiene ninguna sede ni es médico sigue sin pasar', async () => {
    await expect(assertLecturaClinica({ user: usuario('podologa', []) }, pieza)).rejects.toMatchObject({ statusCode: 403 });
    await expect(puedeAccederPaciente(usuario('podologa', []), 'p1')).resolves.toBe(false);
  });
  it('sin usuario no pasa; una integración con llave no se limita por sede', async () => {
    await expect(assertLecturaClinica({}, pieza)).rejects.toMatchObject({ statusCode: 401 });
    await expect(assertLecturaClinica({ apiKey: { id: 'k' } }, pieza)).resolves.toBeUndefined();
  });
});

describe('Excel del Visor: columna «Foto del consentimiento»', () => {
  it('Sí cuando alguno de sus consentimientos trae la foto del formato en papel', () => {
    expect(fotoConsentimiento([{ archivoRuta: 'consentimientos/a.jpg' }])).toBe('Sí');
    expect(fotoConsentimiento([{ archivoRuta: null }, { archivoRuta: 'consentimientos/b.jpg' }])).toBe('Sí');
  });
  it('No (firmado en tablet) cuando hay consentimiento pero sin foto; No cuando no hay ninguno', () => {
    expect(fotoConsentimiento([{ archivoRuta: null }])).toBe('No (firmado en tablet)');
    expect(fotoConsentimiento([])).toBe('No');
    expect(fotoConsentimiento(null)).toBe('No');
    expect(fotoConsentimiento(undefined)).toBe('No');
  });
});
