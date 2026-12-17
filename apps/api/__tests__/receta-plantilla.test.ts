// 17-dic-2026 (reunión con los médicos): reglas de la receta por plantilla. La lógica vive en la pantalla (archivo puro).
import { esProcedimientoClinico,
  agregarPredeterminados, claveItem, claveTratamiento, estadoTratamiento, indicacionesDeTratamiento, marcarTratamiento, quitarDiagnostico, quitarItem,
  resumenDescartes, sinNotasInternas, type ContextoPlantilla, type ItemPlantilla, type TratamientoPlantilla,
} from '../../web/src/utils/recetaPlantilla';
import { PLANTILLAS_ESTANDAR_SEMILLA, SEPARACIONES_PLANTILLA } from '../src/services/plantillasRecetaService';

type Item = ItemPlantilla & { nombre: string; dosis?: string | null; frecuencia?: string | null; duracion?: string | null };
const t = (cie10Codigo: string, tratamiento: string, extra: Partial<TratamientoPlantilla> = {}): TratamientoPlantilla => ({
  id: `${cie10Codigo}/${tratamiento}`, cie10Codigo, tratamiento, regla: 'PREDETERMINADO', grupoSeleccion: null, grupoEtiqueta: null,
  formaFarmaceutica: null, indicaciones: null, dosis: null, frecuencia: null, duracion: null, medicamento: null, ...extra,
});
const uno = (g: string, etiqueta: string) => ({ regla: 'ELEGIR_UNO', grupoSeleccion: g, grupoEtiqueta: etiqueta });
const terbi = { id: 'terbinafina-250-mg-tableta', formaFarmaceutica: 'tableta' };
const B351 = [t('B35.1', 'Profilaxis'), t('B35.1', 'Clorhexidina 2 % solución (Hibiclen)'), t('B35.1', 'Kit Dr. Blue'), t('B35.1', 'Terbinafina 250 mg tableta', { ...uno('G1', 'Antimicótico oral'), medicamento: terbi, duracion: 'por 3 meses' })];
const B353 = [t('B35.3', 'Profilaxis'), t('B35.3', 'Clorhexidina 2 % solución (Hibiclen)'), t('B35.3', 'Kit Dr. Blue'), t('B35.3', 'Medidas preventivas'), t('B35.3', 'Terbinafina 250 mg tableta', { regla: 'CONDICIONAL', medicamento: terbi, duracion: 'por 30 días' })];
const L600 = [
  t('L60.0', 'Extracción parcial de lámina ungueal', uno('G1', 'Procedimiento')), t('L60.0', 'Matricectomía', uno('G1', 'Procedimiento')),
  t('L60.0', 'Ortonixia con Onyfix', uno('G1', 'Procedimiento')), t('L60.0', 'Ortonixia con hilos PTF', uno('G1', 'Procedimiento')),
  t('L60.0', 'Cefalexina 500 mg cápsula', uno('G2', 'Antibiótico')), t('L60.0', 'Ketorolaco 10 mg tableta', uno('G3', 'Analgésico')),
  t('L60.0', 'Suero fisiológico'), t('L60.0', 'Clorhexidina 2 % solución (Hibiclen)'), t('L60.0', 'Curaciones diarias'),
];
let n = 0;
const ctx = (cargadas: string[]): ContextoPlantilla<TratamientoPlantilla, Item> => ({
  plantillas: { 'B35.1': B351, 'B35.3': B353, 'L60.0': L600 }, cargadas, permitido: () => true,
  construir: (x, dx, e) => ({ key: `k${++n}`, nombre: x.tratamiento, medicamentoId: x.medicamento?.id ?? null, formaFarmaceutica: x.medicamento?.formaFarmaceutica ?? null, diagnosticoCie10Codigo: dx, tratamientoDiagnosticoId: x.id, grupoClave: e.grupoClave, duracion: x.duracion }),
});
const nombres = (xs: Item[]) => xs.map((x) => `${x.diagnosticoCie10Codigo}:${x.nombre}`);
const L = (nombre: string) => L600.find((x) => x.tratamiento === nombre)!;

describe('productos repetidos entre diagnósticos', () => {
  it('reconoce el mismo producto aunque el nombre varíe, y no confunde formas de un mismo fármaco', () => {
    expect(claveTratamiento(t('a', 'Kit Dr. Blue: desinfectante de calzado + limpiador'))).toBe(claveTratamiento(t('b', 'Kit Dr. Blue')));
    expect(claveTratamiento(t('a', 'Profilaxis mensual'))).toBe(claveItem({ key: 'x', nombre: 'Profilaxis' }));
    expect(claveTratamiento(t('a', 'Plantillas ortopédicas personalizadas (Baroflex)'))).toBe(claveTratamiento(t('b', 'Plantilla ortopédica personalizada (Baroflex)')));
    const crema = { id: 'terbinafina-1-crema', formaFarmaceutica: 'crema' };
    expect(claveTratamiento(t('a', 'Terbinafina spray', { medicamento: crema, formaFarmaceutica: 'spray' }))).not.toBe(claveTratamiento(t('a', 'Terbinafina 1 % crema', { medicamento: crema })));
  });
  it('onicomicosis + tiña: profilaxis, clorhexidina y kit van una sola vez', () => {
    const a = agregarPredeterminados<TratamientoPlantilla, Item>([], 'B35.1', ctx(['B35.1']));
    const b = agregarPredeterminados(a.items, 'B35.3', ctx(['B35.1', 'B35.3']));
    expect(nombres(b.items)).toEqual(['B35.1:Profilaxis', 'B35.1:Clorhexidina 2 % solución (Hibiclen)', 'B35.1:Kit Dr. Blue', 'B35.3:Medidas preventivas']);
    expect(b.cubiertos).toHaveLength(3);
    expect(resumenDescartes(b.items, ctx(['B35.1', 'B35.3']))).toEqual({ total: 7, quitados: [] }); // lo cubierto no cuenta como descarte
    // Volver a marcar no duplica nada.
    expect(agregarPredeterminados(b.items, 'B35.3', ctx(['B35.1', 'B35.3'])).items).toHaveLength(4);
  });
  it('marcar algo que ya va por otro diagnóstico no lo repite y avisa si la duración es distinta', () => {
    const c = ctx(['B35.1']);
    const con = marcarTratamiento([], B351[3]!, c).items;
    const r = marcarTratamiento(con, B353[4]!, c);
    expect(r).toMatchObject({ tipo: 'repetido', porDx: 'B35.1', distintaPosologia: true });
    expect(r.items).toHaveLength(1);
  });
  it('dos filas del mismo producto en un diagnóstico: solo se ve marcada la elegida, y tocar la otra la cambia', () => {
    const c = ctx(['B35.3']);
    const larga = { ...t('B35.3', 'Medidas preventivas', { regla: 'CONDICIONAL' }), id: 'larga' };
    const base = agregarPredeterminados<TratamientoPlantilla, Item>([], 'B35.3', c).items;
    expect(estadoTratamiento(larga, base)).toEqual({ marcada: false, porOtroDx: null });
    const r = marcarTratamiento(base, larga, c);
    expect(r.tipo).toBe('agregado');
    expect(r.items.filter((i) => i.nombre === 'Medidas preventivas').map((i) => i.tratamientoDiagnosticoId)).toEqual(['larga']);
  });
  it('basurero: quita todo el diagnóstico, pero lo compartido queda bajo el otro', () => {
    const c = ctx(['B35.1', 'B35.3']);
    const dos = agregarPredeterminados(agregarPredeterminados<TratamientoPlantilla, Item>([], 'B35.1', c).items, 'B35.3', c).items;
    const queda = quitarDiagnostico(dos, 'B35.1', ctx(['B35.3']));
    expect(nombres(queda).sort()).toEqual(['B35.3:Clorhexidina 2 % solución (Hibiclen)', 'B35.3:Kit Dr. Blue', 'B35.3:Medidas preventivas', 'B35.3:Profilaxis']);
    expect(quitarDiagnostico(queda, 'B35.3', ctx([]))).toEqual([]);
    expect(resumenDescartes([], ctx([]))).toEqual({ total: null, quitados: [] }); // un diagnóstico borrado no cuenta
  });
  it('basurero de «Sin diagnóstico»: solo lo agregado a mano', () => {
    const items: Item[] = [{ key: 'a', nombre: 'Gasas', diagnosticoCie10Codigo: null }, { key: 'b', nombre: 'Suero', diagnosticoCie10Codigo: 'L60.0' }];
    expect(quitarDiagnostico(items, null, ctx([])).map((i) => i.key)).toEqual(['b']);
  });
});

describe('uña encarnada: el procedimiento manda', () => {
  const c = ctx(['L60.0']);
  const base = () => agregarPredeterminados<TratamientoPlantilla, Item>([], 'L60.0', c).items;
  const conPastillas = () => marcarTratamiento(marcarTratamiento(base(), L('Cefalexina 500 mg cápsula'), c).items, L('Ketorolaco 10 mg tableta'), c).items;
  it('ortonixia: queda sola; al quitarla vuelven los predeterminados', () => {
    const r = marcarTratamiento(conPastillas(), L('Ortonixia con Onyfix'), c).items;
    expect(nombres(r)).toEqual(['L60.0:Ortonixia con Onyfix']);
    expect(resumenDescartes(r, c)).toEqual({ total: 0, quitados: [] });
    expect(nombres(quitarItem(r, r[0]!.key, c))).toEqual(nombres(base()));
    expect(nombres(marcarTratamiento(r, L('Ortonixia con Onyfix'), c).items)).toEqual(nombres(base()));
  });
  it('matricectomía: solo antibiótico y analgésico', () => {
    expect(nombres(marcarTratamiento(conPastillas(), L('Matricectomía'), c).items)).toEqual(['L60.0:Cefalexina 500 mg cápsula', 'L60.0:Ketorolaco 10 mg tableta', 'L60.0:Matricectomía']);
  });
  it('extracción parcial: conserva todo, y reemplaza al procedimiento anterior', () => {
    const r = marcarTratamiento(marcarTratamiento(base(), L('Matricectomía'), c).items, L('Extracción parcial de lámina ungueal'), c).items;
    expect(nombres(r).sort()).toEqual([...nombres(base()), 'L60.0:Extracción parcial de lámina ungueal'].sort());
  });
  it('lo que el procedimiento sacó se puede volver a marcar a mano, y lo agregado a mano no se toca', () => {
    const manual: Item = { key: 'm', nombre: 'Gasas estériles', diagnosticoCie10Codigo: 'L60.0' };
    const r = marcarTratamiento([...base(), manual], L('Ortonixia con hilos PTF'), c).items;
    expect(nombres(r)).toEqual(['L60.0:Gasas estériles', 'L60.0:Ortonixia con hilos PTF']);
    expect(nombres(marcarTratamiento(r, L('Suero fisiológico'), c).items)).toContain('L60.0:Suero fisiológico');
  });
  it('quitar un predeterminado cuenta como descarte, sin pedir motivo', () => {
    const r = marcarTratamiento(base(), L('Suero fisiológico'), c);
    expect(r.tipo).toBe('quitado');
    expect(resumenDescartes(r.items, c).quitados.map((x) => x.tratamiento)).toEqual(['Suero fisiológico']);
  });
});

describe('indicaciones que se imprimen', () => {
  it('las notas internas de la plantilla no salen', () => {
    expect(sinNotasInternas('Posología a definir por el médico.')).toBeNull();
    expect(sinNotasInternas('Tomar con alimentos. Posología a definir por el médico.')).toBe('Tomar con alimentos.');
    expect(sinNotasInternas('Aplicar 2 veces al día. Lavar antes.')).toBe('Aplicar 2 veces al día. Lavar antes.');
  });
  it('sin posología en la plantilla: propone la del vademécum o avisa que falta', () => {
    const m = { id: 'x', formaFarmaceutica: 'cápsula', posologiaSugerida: '1 cápsula cada 8 horas' };
    expect(indicacionesDeTratamiento(t('a', 'x', { medicamento: m }), true)).toEqual({ texto: '1 cápsula cada 8 horas', origen: 'vademecum' });
    expect(indicacionesDeTratamiento(t('a', 'x', { medicamento: m, formaFarmaceutica: 'spray' }), true).origen).toBe('falta');
    expect(indicacionesDeTratamiento(t('a', 'Ketoprofeno'), true)).toEqual({ texto: null, origen: 'falta' });
    expect(indicacionesDeTratamiento(t('a', 'Curaciones'), false)).toEqual({ texto: null, origen: 'plantilla' });
  });
  it('ningún ítem de las plantillas del servidor imprime una nota interna', () => {
    for (const p of PLANTILLAS_ESTANDAR_SEMILLA) for (const i of p.items) {
      expect(sinNotasInternas(i.indicaciones) ?? '').not.toMatch(/a definir|criterio del m|^alternativa/i);
    }
  });
});

describe('opciones que venían juntas', () => {
  it('cada separación apunta a un ítem que existe con ese nombre en la plantilla de L60.0, y no ofrece «botones»', () => {
    const l60 = PLANTILLAS_ESTANDAR_SEMILLA.find((p) => p.codigo === 'L60.0')!;
    for (const s of SEPARACIONES_PLANTILLA) expect(l60.items.map((i) => i.tratamiento)).toContain(s.nombreOriginal);
    const opciones = SEPARACIONES_PLANTILLA.flatMap((s) => s.opciones.map((o) => o.tratamiento));
    expect(opciones).toHaveLength(9);
    expect(opciones.join(' ')).not.toMatch(/bot[oó]n| o /i);
  });
});

describe('procedimientos fuera de la receta', () => {
  const t = (tratamiento: string, tipo = 'SERVICIO', grupoEtiqueta: string | null = null) => ({ tratamiento, tipo, grupoEtiqueta });
  it('no se ofrecen los procedimientos de consultorio', () => {
    for (const n of ['Matricectomía', 'Ortonixia con Onyfix', 'Extracción parcial de lámina ungueal', 'Extracción de núcleo', 'CAUTERIZACION DE VERRUGA', 'Infiltración de triamcinolona al 1 %']) expect(esProcedimientoClinico(t(n))).toBe(true);
    expect(esProcedimientoClinico(t('Otro', 'SERVICIO', 'Procedimiento'))).toBe(true);
  });
  it('lo demás sí: profilaxis, láser, curaciones y medicamentos', () => {
    for (const n of ['Profilaxis', 'Láser de alta (laserterapia)', 'Curaciones diarias']) expect(esProcedimientoClinico(t(n))).toBe(false);
    expect(esProcedimientoClinico(t('Ketoprofeno', 'MEDICAMENTO_RX'))).toBe(false);
  });
});
