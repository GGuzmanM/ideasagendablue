import { useCallback, useEffect, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useFotoUrl } from '../../services/historiaClinicaService';

/** Foto para ver en grande: guardada (`id`) o aún sin subir (`url`). */
export interface FotoVisor { id?: string; url?: string; titulo?: string }

const ZOOM_MAX = 6;
const limitar = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
interface Vista { z: number; x: number; y: number }
const SIN_ZOOM: Vista = { z: 1, x: 0, y: 0 };

/**
 * Foto a pantalla completa con zoom (17-dic-2026, pedido de los médicos): pellizcar, rueda, doble toque o los botones;
 * con zoom se arrastra. Flechas = anterior / siguiente, Escape = cerrar.
 */
export function VisorFoto({ fotos, inicial = 0, onCerrar }: { fotos: FotoVisor[]; inicial?: number; onCerrar: () => void }) {
  const [i, setI] = useState(limitar(inicial, 0, Math.max(0, fotos.length - 1)));
  const foto = fotos[i];
  const { url: urlGuardada } = useFotoUrl(foto?.url ? undefined : foto?.id);
  const url = foto?.url ?? urlGuardada;
  const [v, setV] = useState<Vista>(SIN_ZOOM);
  const areaRef = useRef<HTMLDivElement>(null);
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const movido = useRef(false);

  const ir = useCallback((paso: number) => { setI((n) => limitar(n + paso, 0, fotos.length - 1)); setV(SIN_ZOOM); }, [fotos.length]);
  /** Zoom manteniendo quieto el punto (cx, cy) de la pantalla; sin punto, el centro. */
  const zoom = useCallback((factor: number, cx?: number, cy?: number) => {
    const r = areaRef.current?.getBoundingClientRect();
    if (!r) return;
    const px = cx === undefined ? 0 : cx - r.left - r.width / 2;
    const py = cy === undefined ? 0 : cy - r.top - r.height / 2;
    setV((a) => {
      const z = limitar(a.z * factor, 1, ZOOM_MAX);
      if (z === 1) return SIN_ZOOM;
      const k = z / a.z;
      return encuadrar({ z, x: px - (px - a.x) * k, y: py - (py - a.y) * k }, r);
    });
  }, []);

  useEffect(() => {
    cerrarRef.current?.focus();
    // En captura y cortando la tecla: si no, las flechas dispararían el pedal de «Tomar foto» de atrás.
    const tecla = (e: KeyboardEvent) => {
      const acciones: Record<string, () => void> = {
        Escape: onCerrar, ArrowLeft: () => ir(-1), ArrowRight: () => ir(1), '+': () => zoom(1.5), '=': () => zoom(1.5), '-': () => zoom(1 / 1.5), '0': () => setV(SIN_ZOOM),
        PageUp: () => ir(-1), PageDown: () => ir(1), ArrowUp: () => undefined, ArrowDown: () => undefined,
      };
      const accion = acciones[e.key];
      if (!accion || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); e.stopImmediatePropagation();
      accion();
    };
    window.addEventListener('keydown', tecla, true);
    return () => window.removeEventListener('keydown', tecla, true);
  }, [ir, onCerrar, zoom]);

  // La rueda con preventDefault exige un listener no pasivo.
  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const rueda = (e: WheelEvent) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY); };
    area.addEventListener('wheel', rueda, { passive: false });
    return () => area.removeEventListener('wheel', rueda);
  }, [zoom]);

  const bajar = (e: PE) => {
    if (dedos.current.size === 0) movido.current = false;
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    areaRef.current?.setPointerCapture(e.pointerId);
  };
  const mover = (e: PE) => {
    const antes = dedos.current.get(e.pointerId);
    if (!antes) return;
    const ahora = { x: e.clientX, y: e.clientY };
    const otro = [...dedos.current.entries()].find(([id]) => id !== e.pointerId)?.[1];
    if (Math.hypot(ahora.x - antes.x, ahora.y - antes.y) < 3 && !otro && !movido.current) return; // temblor del dedo: sigue siendo un toque
    movido.current = true;
    dedos.current.set(e.pointerId, ahora);
    if (otro) {
      const d0 = Math.hypot(antes.x - otro.x, antes.y - otro.y);
      const d1 = Math.hypot(ahora.x - otro.x, ahora.y - otro.y);
      if (d0 > 0) zoom(d1 / d0, (ahora.x + otro.x) / 2, (ahora.y + otro.y) / 2);
    } else {
      const r = areaRef.current!.getBoundingClientRect();
      setV((a) => (a.z === 1 ? a : encuadrar({ ...a, x: a.x + ahora.x - antes.x, y: a.y + ahora.y - antes.y }, r)));
    }
  };
  const soltar = (e: PE) => { dedos.current.delete(e.pointerId); };

  if (!foto) return null;
  const boton = 'w-11 h-11 rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-30 flex items-center justify-center material-symbols-outlined shrink-0';
  return createPortal(
    <div className="fixed inset-0 z-[200] bg-black/90 flex flex-col" role="dialog" aria-modal="true" aria-label={foto.titulo ?? 'Foto clínica'} data-testid="visor-foto" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-2 p-3 text-white">
        <p className="flex-1 min-w-0 truncate text-sm font-semibold">{foto.titulo ?? 'Foto clínica'}{fotos.length > 1 && <span className="font-normal text-white/60"> · {i + 1} de {fotos.length}</span>}</p>
        <button type="button" onClick={() => zoom(1 / 1.5)} disabled={v.z === 1} aria-label="Alejar" className={boton}>zoom_out</button>
        <button type="button" onClick={() => setV(SIN_ZOOM)} aria-label="Ver completa" data-testid="visor-zoom" className="min-w-[52px] h-11 rounded-full bg-white/10 text-white text-xs font-bold hover:bg-white/20">{Math.round(v.z * 100)}%</button>
        <button type="button" onClick={() => zoom(1.5)} disabled={v.z >= ZOOM_MAX} aria-label="Acercar" className={boton}>zoom_in</button>
        <button ref={cerrarRef} type="button" onClick={onCerrar} aria-label="Cerrar" className={boton}>close</button>
      </div>
      <div
        ref={areaRef}
        className="relative flex-1 min-h-0 overflow-hidden select-none"
        style={{ touchAction: 'none', cursor: v.z > 1 ? 'grab' : 'zoom-in' }}
        onPointerDown={bajar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}
        onDoubleClick={(e) => (v.z > 1 ? setV(SIN_ZOOM) : zoom(2.5, e.clientX, e.clientY))}
      >
        {url
          ? <img src={url} alt={foto.titulo ?? 'Foto clínica'} draggable={false} className="absolute inset-0 w-full h-full object-contain" style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.z})` }} />
          : <p className="absolute inset-0 flex items-center justify-center text-white/70 text-sm">Cargando foto…</p>}
      </div>
      {fotos.length > 1 && (
        <div className="flex items-center justify-center gap-4 p-3">
          <button type="button" onClick={() => ir(-1)} disabled={i === 0} aria-label="Foto anterior" className={boton}>chevron_left</button>
          <button type="button" onClick={() => ir(1)} disabled={i === fotos.length - 1} aria-label="Foto siguiente" className={boton}>chevron_right</button>
        </div>
      )}
    </div>,
    document.body,
  );
}

/** No deja sacar la foto de la pantalla al arrastrarla. */
function encuadrar(v: Vista, r: { width: number; height: number }): Vista {
  const mx = (r.width * (v.z - 1)) / 2;
  const my = (r.height * (v.z - 1)) / 2;
  return { z: v.z, x: limitar(v.x, -mx, mx), y: limitar(v.y, -my, my) };
}

/** Envuelve una miniatura: al tocarla se abre en grande. `fotos` = las que se pueden recorrer con las flechas. */
export function FotoAmpliable({ foto, fotos, className = '', children }: { foto: FotoVisor; fotos?: FotoVisor[]; className?: string; children: ReactNode }) {
  const [abierta, setAbierta] = useState(false);
  const lista = fotos?.length ? fotos : [foto];
  const cerrar = useCallback(() => setAbierta(false), []);
  return (
    <>
      <button type="button" onClick={() => setAbierta(true)} title="Ver en grande" aria-label={`Ver en grande${foto.titulo ? `: ${foto.titulo}` : ''}`} data-testid="ampliar-foto" className={`cursor-zoom-in ${className}`}>{children}</button>
      {abierta && <VisorFoto fotos={lista} inicial={Math.max(0, lista.findIndex((x) => (foto.id ? x.id === foto.id : x.url === foto.url)))} onCerrar={cerrar} />}
    </>
  );
}
