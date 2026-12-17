// Receta médica · plantilla del diagnóstico como PREGUNTAS (17-dic-2026, pedido del dueño: «más dinámico y fácil de entender»):
// lo habitual (interruptores: azul = va, gris = no va) → ¿antibiótico?, ¿analgésico?… (botones, con «Ninguno»)
// → opcionales. Los procedimientos no se ofrecen aquí (`esProcedimientoClinico`). Cada toque cambia la lista de ítems al instante. Vista pura: las reglas viven en utils/recetaPlantilla.ts.
import type { ReactNode } from 'react';
import type { TratamientoDiagnostico } from '../../api/catalogos';
import { lineaPosologia } from '../../utils/posologiaTexto';
import {
  claveTratamiento, estadoTratamiento, itemQueCubre, predeterminadosDe, sinNotasInternas, type ItemPlantilla,
} from '../../utils/recetaPlantilla';

const PREGUNTAS: [RegExp, string, string][] = [
  [/antibi[oó]tico/i, '¿Lleva antibiótico?', 'pill'],
  [/analg[eé]sico/i, '¿Lleva analgésico?', 'healing'],
  [/antiinflamatorio/i, '¿Lleva antiinflamatorio?', 'healing'],
  [/oral/i, '¿Lleva tratamiento oral?', 'pill'],
  [/antitranspirante/i, '¿Qué antitranspirante?', 'water_drop'],
  [/protecci[oó]n/i, '¿Lleva protección?', 'shield'],
];
const pregunta = (etiqueta: string): [string, string] => {
  const p = PREGUNTAS.find(([re]) => re.test(etiqueta));
  return p ? [p[1], p[2]] : [etiqueta.replace(/\(.*\)/, '').trim(), 'checklist'];
};
/** «Cómo se usa» en una línea, sin las notas internas de la plantilla. */
const usoDe = (t: TratamientoDiagnostico) => lineaPosologia({
  tipo: t.tipo, formaFarmaceutica: t.formaFarmaceutica ?? t.medicamento?.formaFarmaceutica,
  dosis: t.dosis, via: t.via ?? t.medicamento?.viaAdministracion, frecuencia: t.frecuencia, duracion: t.duracion,
}) || sinNotasInternas(t.indicaciones) || '';

function Bloque({ icono, titulo, estado, listo, accion, testid, children }: {
  icono: string; titulo: string; estado?: string; listo?: boolean; accion?: ReactNode; testid?: string; children: ReactNode;
}) {
  return (
    <section className="px-4 py-3.5" data-testid={testid}>
      <div className="flex items-center gap-2 mb-2.5 flex-wrap">
        <span className={`material-symbols-outlined text-[18px] w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${listo ? 'bg-emerald-100 text-emerald-700' : 'bg-[#0044ab]/10 text-[#0044ab]'}`}>{listo ? 'check' : icono}</span>
        <h5 className="text-sm font-bold text-slate-800">{titulo}</h5>
        {estado && <span className={`text-xs ${listo ? 'text-emerald-700 font-semibold' : 'text-slate-500'}`}>{estado}</span>}
        {accion && <span className="ml-auto">{accion}</span>}
      </div>
      {children}
    </section>
  );
}

/** Botón redondeado: un toque lo elige, otro lo quita. */
function Pastilla({ texto, marcada, porOtroDx, ok = true, unica, icono, title, testid, onClick }: {
  texto: string; marcada: boolean; porOtroDx?: string | null; ok?: boolean; unica?: boolean; icono?: string; title?: string; testid?: string; onClick: () => void;
}) {
  const activa = marcada && !porOtroDx;
  return (
    <button type="button" role={unica ? 'radio' : 'checkbox'} aria-checked={marcada} disabled={!ok} onClick={onClick} title={title} data-testid={testid}
      className={`min-h-[44px] px-3.5 py-2 rounded-full border-2 text-[13px] font-semibold text-left inline-flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-40 ${
        activa ? 'bg-[#0044ab] border-[#0044ab] text-white shadow-md shadow-[#0044ab]/25'
          : porOtroDx ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
            : 'bg-white border-slate-200 text-slate-700 hover:border-[#0044ab]/50 hover:bg-[#0044ab]/[0.03]'}`}>
      <span className="material-symbols-outlined text-[18px] shrink-0">{marcada ? 'check' : icono ?? 'add'}</span>
      <span>{texto}{porOtroDx && <span className="font-normal"> · ya va por {porOtroDx}</span>}</span>
    </button>
  );
}

/** Interruptor: azul = va en la receta; gris = no va. */
function Interruptor({ t, marcada, porOtroDx, ok, onClick }: { t: TratamientoDiagnostico; marcada: boolean; porOtroDx: string | null; ok: boolean; onClick: () => void }) {
  const uso = usoDe(t);
  return (
    <button type="button" role="switch" aria-checked={marcada} disabled={!ok} onClick={onClick} title={t.indicaciones ?? undefined} data-testid={`tratamiento-dx-${t.id}`}
      className={`w-full min-h-[52px] text-left rounded-xl border px-3 py-2 flex items-center gap-3 transition-all active:scale-[0.99] ${
        marcada ? 'bg-white border-[#0044ab]/30 shadow-sm' : 'bg-slate-50 border-slate-200 border-dashed'} ${ok ? '' : 'opacity-45 cursor-not-allowed'}`}>
      <span className="min-w-0 flex-1">
        <span className={`block text-[13px] font-semibold leading-snug ${marcada ? 'text-slate-900' : 'text-slate-500'}`}>{t.tratamiento}{t.marca && !t.tratamiento.includes(t.marca) && <span className="font-normal"> {t.marca}</span>}</span>
        {porOtroDx ? <span className="block text-[11px] text-emerald-700">Ya va por {porOtroDx}, no se repite</span>
          : !marcada ? <span className="block text-[11px] text-slate-500">No va en la receta</span>
            : uso && <span className="text-[11px] text-slate-500 line-clamp-1">{uso}</span>}
      </span>
      <span aria-hidden className={`relative shrink-0 w-11 h-6 rounded-full transition-colors duration-200 ${porOtroDx ? 'bg-emerald-500' : marcada ? 'bg-[#0044ab]' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${marcada ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  );
}

export function PlantillaGuiada({ codigo, tratamientos, items, permitido, onAlternar, onMarcarPredeterminados }: {
  codigo: string; tratamientos: TratamientoDiagnostico[]; items: ItemPlantilla[]; permitido: (t: TratamientoDiagnostico) => boolean;
  onAlternar: (t: TratamientoDiagnostico) => void; onMarcarPredeterminados: () => void;
}) {
  const estado = (t: TratamientoDiagnostico) => estadoTratamiento(t, items);
  const predeterminados = tratamientos.filter((t) => t.regla === 'PREDETERMINADO');
  // La lista antigua del ERP repite algunos de lo habitual («Medidas preventivas»): no se ofrecen dos veces.
  const habituales = new Set(predeterminados.map(claveTratamiento));
  const opcionales = tratamientos.filter((t) => t.regla === 'CONDICIONAL' && (!habituales.has(claveTratamiento(t)) || estado(t).marcada));
  const grupos: { clave: string; etiqueta: string; opciones: TratamientoDiagnostico[] }[] = [];
  for (const t of tratamientos) {
    if ((t.regla !== 'ELEGIR_UNO' && t.regla !== 'OPCIONAL_ELEGIR_UNO') || t.esVarianteSinTratamiento) continue;
    const clave = t.grupoSeleccion || 'G1';
    const g = grupos.find((x) => x.clave === clave);
    if (g) g.opciones.push(t); else grupos.push({ clave, etiqueta: t.grupoEtiqueta || clave, opciones: [t] });
  }
  const faltan = predeterminadosDe(tratamientos, items, permitido).filter((t) => !itemQueCubre(t, items)).length;
  const encendidos = predeterminados.filter((t) => itemQueCubre(t, items)).length;

  const pastilla = (t: TratamientoDiagnostico, unica = false) => (
    <Pastilla key={t.id} texto={t.tratamiento} {...estado(t)} unica={unica} icono={unica ? 'radio_button_unchecked' : 'add'} ok={permitido(t)}
      title={t.indicaciones ?? undefined} testid={`tratamiento-dx-${t.id}`} onClick={() => onAlternar(t)} />
  );
  const grupo = (g: (typeof grupos)[number]) => {
    const [titulo, icono] = pregunta(g.etiqueta);
    const elegida = g.opciones.find((t) => { const e = estado(t); return e.marcada && !e.porOtroDx; });
    const marcada = g.opciones.some((t) => estado(t).marcada);
    const uso = elegida ? usoDe(elegida) : '';
    return (
      <Bloque key={g.clave} icono={icono} titulo={titulo} listo={marcada} estado={marcada ? undefined : 'Elige una, o ninguna'} testid={`grupo-elegir-${codigo}-${g.clave}`}>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={titulo}>
          {g.opciones.map((t) => pastilla(t, true))}
          {elegida && (
            <button type="button" onClick={() => onAlternar(elegida)} data-testid={`ninguno-${codigo}-${g.clave}`}
              className="min-h-[44px] px-3 text-[13px] font-semibold text-slate-600 hover:text-slate-900 hover:underline">Ninguno</button>
          )}
        </div>
        {uso && <p key={elegida!.id} className="receta-entra mt-2 text-xs text-slate-600"><b>{elegida!.tratamiento}:</b> {uso}</p>}
      </Bloque>
    );
  };

  return (
    <div className="divide-y divide-slate-100">
      {predeterminados.length > 0 && (
        <Bloque icono="inventory_2" titulo="Lo habitual" listo={encendidos > 0} testid="plantilla-predeterminados"
          estado={encendidos ? `${encendidos} de ${predeterminados.length} en la receta` : 'Enciende lo que va en la receta'}
          accion={faltan > 0 && (
            <button type="button" onClick={onMarcarPredeterminados} data-testid="marcar-predeterminados"
              className="min-h-[40px] px-3.5 rounded-full bg-[#0044ab] text-white text-xs font-bold inline-flex items-center gap-1 hover:bg-[#00368a] active:scale-95 transition-all">
              <span className="material-symbols-outlined text-[16px]">done_all</span>{encendidos ? `Agregar ${faltan === 1 ? 'el que falta' : `los ${faltan} que faltan`}` : 'Agregar todo lo habitual'}
            </button>
          )}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {predeterminados.map((t) => <Interruptor key={t.id} t={t} {...estado(t)} ok={permitido(t)} onClick={() => onAlternar(t)} />)}
          </div>
        </Bloque>
      )}
      {grupos.map(grupo)}
      {opcionales.length > 0 && (
        <Bloque icono="add_circle" titulo="¿Algo más?" estado="Solo si el paciente lo necesita" testid="plantilla-opcionales">
          <div className="flex flex-wrap gap-2">{opcionales.map((t) => pastilla(t))}</div>
        </Bloque>
      )}
    </div>
  );
}
