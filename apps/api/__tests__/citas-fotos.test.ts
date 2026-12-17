/** Antes y después de las fotos clínicas: agrupar por cita y elegir el par inicial. */
import { citasConFotos, masParecida, parejaInicial, type FotoDeCita } from '../../web/src/utils/citasFotos';

const foto = (id: string, cita: string, fecha: string, zona: string | null = null, pie: string | null = null, hora = '15:00'): FotoDeCita => ({
  id, atencionId: cita, zona, pie, tomadaEn: `${fecha}T${hora}:00.000Z`, atencion: { fecha: `${fecha}T12:00:00.000Z`, servicio: { nombre: `Servicio ${cita}` } },
});
const FOTOS = [
  foto('c1', 'C', '2026-11-01', 'Talón', 'derecho'),
  foto('a2', 'A', '2026-09-01', 'Uña 1', 'derecho', '15:05'),
  foto('a1', 'A', '2026-09-01', 'Talón', 'derecho'),
  foto('b1', 'B', '2026-10-01', 'uña 1 ', 'derecho'),
  foto('c2', 'C', '2026-11-01', 'Uña 1', 'derecho', '15:10'),
];

describe('fotos por cita', () => {
  const citas = citasConFotos(FOTOS);
  it('agrupa por cita, de la más antigua a la más reciente', () => {
    expect(citas.map((c) => [c.atencionId, c.fotos.map((f) => f.id)])).toEqual([['A', ['a1', 'a2']], ['B', ['b1']], ['C', ['c1', 'c2']]]);
  });
  it('la foto que se ve es el «después»; el «antes», la misma zona más antigua', () => {
    const p = parejaInicial(citas, 'c2')!;
    expect([p.antes.id, p.despues.id]).toEqual(['a2', 'c2']);
  });
  it('si se ve una foto de la primera cita, esa es el «antes»', () => {
    const p = parejaInicial(citas, 'a1')!;
    expect([p.antes.id, p.despues.id]).toEqual(['a1', 'c1']);
  });
  it('sin foto elegida usa la última; una zona nueva se compara con la primera cita', () => {
    expect(parejaInicial(citas)!.despues.id).toBe('c2');
    const p = parejaInicial(citasConFotos([...FOTOS, foto('d1', 'D', '2026-12-01', 'Planta', 'izquierdo')]), 'd1')!;
    expect([p.antes.id, p.despues.id]).toEqual(['a1', 'd1']);
  });
  it('una sola cita compara dos de sus fotos; una sola foto, nada', () => {
    const p = parejaInicial(citasConFotos(FOTOS.slice(1, 3)), 'a1')!;
    expect([p.antes.id, p.despues.id]).toEqual(['a1', 'a2']);
    expect(parejaInicial(citasConFotos(FOTOS.slice(0, 1)))).toBeNull();
  });
  it('al cambiar de cita propone la misma zona', () => {
    expect(masParecida(FOTOS[3]!, citas[2]!.fotos)!.id).toBe('c2');
    expect(masParecida(null, citas[2]!.fotos)!.id).toBe('c1');
  });
});
