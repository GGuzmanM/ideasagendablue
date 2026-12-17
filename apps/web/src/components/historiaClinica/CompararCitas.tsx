// Antes y después por CITA (17-dic-2026): a cada lado se elige la cita (lista o flechas) y, debajo, una de sus fotos.
// Se usa a pantalla completa (VisorFoto, con zoom en cada lado) y en la pestaña Fotos (`onAmpliar`: tocar la abre en grande).
import { useState, type ReactNode } from 'react';
import type { FotoPaciente } from '../../api/historiaClinica';
import { useFotoUrl } from '../../services/historiaClinicaService';
import { masParecida, type CitaConFotos } from '../../utils/citasFotos';
import { fmtFechaDia } from '../../utils/fechas';
import { ComparadorFotos } from './ComparadorFotos';
import { etiquetaFoto } from './fotoEtiqueta';
import { LienzoFoto } from './LienzoFoto';

type Cita = CitaConFotos<FotoPaciente>;

function Miniatura({ foto, elegida, oscuro, onElegir }: { foto: FotoPaciente; elegida: boolean; oscuro: boolean; onElegir: () => void }) {
  const { url } = useFotoUrl(foto.id);
  return (
    <button type="button" onClick={onElegir} aria-pressed={elegida} title={etiquetaFoto(foto)} aria-label={etiquetaFoto(foto)} data-testid={`mini-foto-${foto.id}`}
      className={`w-16 h-12 rounded-lg overflow-hidden shrink-0 border-2 ${elegida ? 'border-sky-400' : oscuro ? 'border-white/20 opacity-60 hover:opacity-100' : 'border-outline-variant/40 hover:border-primary/50'}`}>
      {url && <img src={url} alt="" className="w-full h-full object-cover" />}
    </button>
  );
}

/** Elegir la cita (flechas o lista) y, si tiene varias, la foto. Al cambiar de cita se queda en la misma zona si la hay. */
export function SelectorCitaFoto({ citas, foto, onFoto, oscuro = false, rotulo }: { citas: Cita[]; foto: FotoPaciente; onFoto: (f: FotoPaciente) => void; oscuro?: boolean; rotulo: string }) {
  const n = citas.findIndex((c) => c.atencionId === foto.atencionId);
  const cita = citas[n];
  const irACita = (c: Cita | undefined) => { const f = c && masParecida(foto, c.fotos); if (f) onFoto(f); };
  const flecha = `material-symbols-outlined w-11 h-11 rounded-full shrink-0 flex items-center justify-center disabled:opacity-30 ${oscuro ? 'bg-white/10 text-white hover:bg-white/20' : 'border border-outline-variant/40 text-on-surface hover:bg-surface-container-low'}`;
  return (
    <div className="space-y-2 min-w-0">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => irACita(citas[n - 1])} disabled={n <= 0} aria-label={`${rotulo}: cita anterior`} className={flecha}>chevron_left</button>
        <select value={cita?.atencionId ?? ''} onChange={(e) => irACita(citas.find((c) => c.atencionId === e.target.value))} aria-label={`${rotulo}: cita`}
          className={`flex-1 min-w-0 h-11 rounded-xl px-3 text-sm font-semibold border ${oscuro ? 'bg-slate-800 text-white border-white/20' : 'bg-surface-container-low text-on-surface border-outline-variant'}`}>
          {citas.map((c) => <option key={c.atencionId} value={c.atencionId}>{fmtFechaDia(c.fecha)} · {c.servicio} ({c.fotos.length} {c.fotos.length === 1 ? 'foto' : 'fotos'})</option>)}
        </select>
        <button type="button" onClick={() => irACita(citas[n + 1])} disabled={n >= citas.length - 1} aria-label={`${rotulo}: cita siguiente`} className={flecha}>chevron_right</button>
      </div>
      {!!cita && cita.fotos.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
          {cita.fotos.map((f) => <Miniatura key={f.id} foto={f} elegida={f.id === foto.id} oscuro={oscuro} onElegir={() => onFoto(f)} />)}
        </div>
      )}
    </div>
  );
}

function Lado({ rotulo, citas, foto, onFoto, oscuro, onAmpliar }: { rotulo: 'Antes' | 'Después'; citas: Cita[]; foto: FotoPaciente; onFoto: (f: FotoPaciente) => void; oscuro: boolean; onAmpliar?: () => void }) {
  const { url } = useFotoUrl(foto.id);
  const etiqueta: ReactNode = (
    <span className={`absolute left-2 top-2 z-10 px-2.5 py-1 rounded-full text-xs font-bold text-white pointer-events-none ${rotulo === 'Antes' ? 'bg-amber-600' : 'bg-emerald-600'}`}>{rotulo} · {fmtFechaDia(foto.atencion.fecha)}</span>
  );
  return (
    <div className="flex flex-col gap-2 min-w-0 min-h-0" data-testid={rotulo === 'Antes' ? 'lado-antes' : 'lado-despues'} data-foto={foto.id}>
      {onAmpliar ? (
        <button type="button" onClick={onAmpliar} title="Ver en grande" className="relative w-full h-[280px] lg:h-[340px] rounded-xl overflow-hidden bg-surface-container-low border border-outline-variant/30 cursor-zoom-in">
          {etiqueta}
          {url && <img src={url} alt={`${rotulo}: ${etiquetaFoto(foto)}`} className="w-full h-full object-contain" />}
        </button>
      ) : (
        <div className="relative flex-1 min-h-0 flex rounded-xl overflow-hidden bg-black border border-white/10">
          {etiqueta}
          <LienzoFoto key={foto.id} url={url} alt={`${rotulo}: ${etiquetaFoto(foto)}`} />
        </div>
      )}
      <p className={`text-xs truncate ${oscuro ? 'text-white/70' : 'text-on-surface-variant'}`}>{etiquetaFoto(foto)}{foto.descripcion ? ` · ${foto.descripcion}` : ''}</p>
      <SelectorCitaFoto citas={citas} foto={foto} onFoto={onFoto} oscuro={oscuro} rotulo={rotulo} />
    </div>
  );
}

function Encimadas({ antes, despues }: { antes: FotoPaciente; despues: FotoPaciente }) {
  const a = useFotoUrl(antes.id);
  const d = useFotoUrl(despues.id);
  return <ComparadorFotos urlAntes={a.url} urlDespues={d.url} etiquetaAntes={`Antes · ${fmtFechaDia(antes.atencion.fecha)}`} etiquetaDespues={`Después · ${fmtFechaDia(despues.atencion.fecha)}`} />;
}

export function CompararCitas({ citas, inicial, oscuro = false, onAmpliar }: {
  citas: Cita[]; inicial: { antes: FotoPaciente; despues: FotoPaciente }; oscuro?: boolean;
  /** En la pestaña Fotos: tocar una foto abre la comparación a pantalla completa con este mismo par. */
  onAmpliar?: (par: { antesId: string; despuesId: string }) => void;
}) {
  const [antes, setAntes] = useState(inicial.antes);
  const [despues, setDespues] = useState(inicial.despues);
  const [encimadas, setEncimadas] = useState(false);
  const ampliar = onAmpliar && (() => onAmpliar({ antesId: antes.id, despuesId: despues.id }));
  const boton = (activo: boolean) => `min-h-[40px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 ${activo ? 'bg-primary text-on-primary' : oscuro ? 'bg-white/10 text-white hover:bg-white/20' : 'border border-outline-variant/50 text-on-surface hover:bg-surface-container-low'}`;
  return (
    <div className={`flex flex-col gap-3 ${oscuro ? 'flex-1 min-h-0' : ''}`} data-testid="comparar-citas">
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!encimadas} onClick={() => setEncimadas(false)} className={boton(!encimadas)}><span className="material-symbols-outlined text-base">splitscreen_right</span>Lado a lado</button>
        <button type="button" aria-pressed={encimadas} onClick={() => setEncimadas(true)} className={boton(encimadas)}><span className="material-symbols-outlined text-base">compare</span>Encimadas</button>
        {ampliar && <button type="button" onClick={ampliar} className={`${boton(false)} ml-auto`} data-testid="comparar-en-grande"><span className="material-symbols-outlined text-base">fullscreen</span>Ver en grande</button>}
      </div>
      {citas.length < 2 && <p className={`text-xs ${oscuro ? 'text-amber-200' : 'text-amber-800'}`} data-testid="una-sola-cita">Por ahora solo hay fotos de una cita. Cuando haya de otra, la podrás elegir aquí.</p>}
      {encimadas ? (
        <div className={oscuro ? 'flex-1 min-h-0 overflow-y-auto text-white' : 'text-on-surface'}>
          <Encimadas antes={antes} despues={despues} />
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectorCitaFoto citas={citas} foto={antes} onFoto={setAntes} oscuro={oscuro} rotulo="Antes" />
            <SelectorCitaFoto citas={citas} foto={despues} onFoto={setDespues} oscuro={oscuro} rotulo="Después" />
          </div>
        </div>
      ) : (
        // A pantalla completa con la tablet en vertical van una sobre otra: se aprovecha mejor el alto.
        <div className={oscuro ? 'flex-1 min-h-0 grid gap-3 grid-cols-1 grid-rows-2 landscape:grid-cols-2 landscape:grid-rows-1' : 'grid grid-cols-1 sm:grid-cols-2 gap-3'}>
          <Lado rotulo="Antes" citas={citas} foto={antes} onFoto={setAntes} oscuro={oscuro} onAmpliar={ampliar} />
          <Lado rotulo="Después" citas={citas} foto={despues} onFoto={setDespues} oscuro={oscuro} onAmpliar={ampliar} />
        </div>
      )}
    </div>
  );
}
