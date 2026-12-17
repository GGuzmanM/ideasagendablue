import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useFotosDelPaciente, useFotoUrl } from '../../services/historiaClinicaService';
import { citasConFotos, parejaInicial } from '../../utils/citasFotos';
import { CompararCitas, SelectorCitaFoto } from './CompararCitas';
import { fotoParaVisor } from './fotoEtiqueta';
import { LienzoFoto, type ControlLienzo } from './LienzoFoto';

/** Foto para ver en grande: guardada (`id`) o aún sin subir (`url`). */
export interface FotoVisor { id?: string; url?: string; titulo?: string }

/**
 * Foto a pantalla completa con zoom (17-dic-2026, pedido de los médicos). Flechas = anterior / siguiente, Escape = cerrar.
 * Con `pacienteId` se puede cambiar de CITA sin salir y ver el antes y después (`comparar` = abrir ya comparando ese par).
 */
export function VisorFoto({ fotos, inicial = 0, pacienteId, comparar, onCerrar }: {
  fotos: FotoVisor[]; inicial?: number; pacienteId?: string; comparar?: { antesId: string; despuesId: string }; onCerrar: () => void;
}) {
  const [foto, setFoto] = useState<FotoVisor | undefined>(fotos[inicial] ?? fotos[0]);
  const [comparando, setComparando] = useState(!!comparar);
  const { data: delPaciente } = useFotosDelPaciente(pacienteId);
  const citas = useMemo(() => citasConFotos(delPaciente ?? []), [delPaciente]);
  const todas = useMemo(() => citas.flatMap((c) => c.fotos), [citas]);
  const actual = todas.find((x) => x.id === foto?.id) ?? null;
  // Las flechas recorren las fotos de la cita que se está viendo (o las que entregó la pantalla).
  const lista = useMemo<FotoVisor[]>(
    () => (actual ? citas.find((c) => c.atencionId === actual.atencionId)!.fotos.map(fotoParaVisor) : fotos),
    [actual, citas, fotos],
  );
  const i = lista.findIndex((x) => (foto?.id ? x.id === foto.id : x.url === foto?.url));
  const { url: urlGuardada } = useFotoUrl(foto?.url ? undefined : foto?.id);

  const par = useMemo(() => {
    const antes = todas.find((x) => x.id === comparar?.antesId);
    const despues = todas.find((x) => x.id === comparar?.despuesId);
    return antes && despues ? { antes, despues } : parejaInicial(citas, foto?.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [citas, todas, foto?.id]);

  const lienzo = useRef<ControlLienzo>(null);
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const ir = useCallback((paso: number) => { const x = lista[i + paso]; if (x) setFoto(x); }, [lista, i]);

  useEffect(() => { cerrarRef.current?.focus(); }, []);
  useEffect(() => {
    // En captura y cortando la tecla: si no, las flechas dispararían el pedal de «Tomar foto» de atrás.
    const tecla = (e: KeyboardEvent) => {
      const nada = () => undefined;
      const una = (f: () => void) => (comparando ? nada : f);
      const acciones: Record<string, () => void> = {
        Escape: onCerrar, ArrowLeft: una(() => ir(-1)), ArrowRight: una(() => ir(1)), PageUp: una(() => ir(-1)), PageDown: una(() => ir(1)), ArrowUp: nada, ArrowDown: nada,
        '+': una(() => lienzo.current?.zoom(1.5)), '=': una(() => lienzo.current?.zoom(1.5)), '-': una(() => lienzo.current?.zoom(1 / 1.5)), '0': una(() => lienzo.current?.completa()),
      };
      const accion = acciones[e.key];
      if (!accion || e.ctrlKey || e.metaKey) return;
      // En la lista de citas y en el deslizador las flechas son suyas.
      if (e.key !== 'Escape' && (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement)) { e.stopImmediatePropagation(); return; }
      e.preventDefault(); e.stopImmediatePropagation();
      accion();
    };
    window.addEventListener('keydown', tecla, true);
    return () => window.removeEventListener('keydown', tecla, true);
  }, [ir, onCerrar, comparando]);

  if (!foto && !comparar) return null;
  const titulo = comparando ? 'Antes y después' : foto?.titulo ?? (actual ? fotoParaVisor(actual).titulo : 'Foto clínica');
  const boton = 'w-11 h-11 rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-30 flex items-center justify-center material-symbols-outlined shrink-0';
  return createPortal(
    <div className="fixed inset-0 z-[200] bg-slate-950 flex flex-col" role="dialog" aria-modal="true" aria-label={titulo} data-testid="visor-foto" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-2 p-3 text-white">
        <p className="flex-1 min-w-0 truncate text-sm font-semibold">{titulo}{!comparando && lista.length > 1 && i >= 0 && <span className="font-normal text-white/60"> · {i + 1} de {lista.length}</span>}</p>
        {par && (foto || !comparando) && (
          <button type="button" onClick={() => setComparando(!comparando)} data-testid="visor-comparar"
            className={`min-h-[44px] px-4 rounded-full text-sm font-bold flex items-center gap-1.5 shrink-0 ${comparando ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-primary text-on-primary hover:opacity-90'}`}>
            <span className="material-symbols-outlined text-base">{comparando ? 'image' : 'compare'}</span>{comparando ? 'Ver una foto' : 'Antes y después'}
          </button>
        )}
        <button ref={cerrarRef} type="button" onClick={onCerrar} aria-label="Cerrar" className={boton}>close</button>
      </div>
      {comparando ? (
        par
          ? <div className="flex-1 min-h-0 flex flex-col px-3 pb-3"><CompararCitas citas={citas} inicial={par} oscuro /></div>
          : <p className="flex-1 flex items-center justify-center text-white/70 text-sm">Cargando fotos…</p>
      ) : (
        <>
          <div className="relative flex-1 min-h-0 flex"><LienzoFoto key={foto!.id ?? foto!.url} ref={lienzo} url={foto!.url ?? urlGuardada} alt={titulo ?? 'Foto clínica'} /></div>
          {actual && todas.length > 1 ? (
            <div className="p-3 w-full max-w-2xl mx-auto"><SelectorCitaFoto citas={citas} foto={actual} onFoto={(x) => setFoto(fotoParaVisor(x))} oscuro rotulo="Foto" /></div>
          ) : lista.length > 1 && (
            <div className="flex items-center justify-center gap-4 p-3">
              <button type="button" onClick={() => ir(-1)} disabled={i <= 0} aria-label="Foto anterior" className={boton}>chevron_left</button>
              <button type="button" onClick={() => ir(1)} disabled={i >= lista.length - 1} aria-label="Foto siguiente" className={boton}>chevron_right</button>
            </div>
          )}
        </>
      )}
    </div>,
    document.body,
  );
}

/** Envuelve una miniatura: al tocarla se abre en grande. `fotos` = las que se pueden recorrer con las flechas. */
export function FotoAmpliable({ foto, fotos, pacienteId, className = '', children }: { foto: FotoVisor; fotos?: FotoVisor[]; pacienteId?: string; className?: string; children: ReactNode }) {
  const [abierta, setAbierta] = useState(false);
  const lista = fotos?.length ? fotos : [foto];
  const cerrar = useCallback(() => setAbierta(false), []);
  return (
    <>
      <button type="button" onClick={() => setAbierta(true)} title="Ver en grande" aria-label={`Ver en grande${foto.titulo ? `: ${foto.titulo}` : ''}`} data-testid="ampliar-foto" className={`cursor-zoom-in ${className}`}>{children}</button>
      {abierta && <VisorFoto fotos={lista} inicial={Math.max(0, lista.findIndex((x) => (foto.id ? x.id === foto.id : x.url === foto.url)))} pacienteId={pacienteId} onCerrar={cerrar} />}
    </>
  );
}
