import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type PointerEvent as PE } from 'react';

const ZOOM_MAX = 6;
const limitar = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
interface Vista { z: number; x: number; y: number }
const SIN_ZOOM: Vista = { z: 1, x: 0, y: 0 };

export interface ControlLienzo { zoom: (factor: number) => void; completa: () => void }

/** Foto con zoom: pellizcar, rueda, doble toque o los botones; con zoom se arrastra. */
export const LienzoFoto = forwardRef<ControlLienzo, { url: string | null; alt: string }>(function LienzoFoto({ url, alt }, ref) {
  const [v, setV] = useState<Vista>(SIN_ZOOM);
  const areaRef = useRef<HTMLDivElement>(null);
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const movido = useRef(false);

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
  const completa = useCallback(() => setV(SIN_ZOOM), []);
  useImperativeHandle(ref, () => ({ zoom: (factor) => zoom(factor), completa }), [zoom, completa]);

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

  const boton = 'w-10 h-10 rounded-full bg-black/60 text-white hover:bg-black/80 disabled:opacity-30 flex items-center justify-center material-symbols-outlined shrink-0';
  return (
    <div className="relative flex-1 min-w-0 min-h-0">
      <div
        ref={areaRef}
        className="absolute inset-0 overflow-hidden select-none"
        style={{ touchAction: 'none', cursor: v.z > 1 ? 'grab' : 'zoom-in' }}
        onPointerDown={bajar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}
        onDoubleClick={(e) => (v.z > 1 ? completa() : zoom(2.5, e.clientX, e.clientY))}
      >
        {url
          ? <img src={url} alt={alt} draggable={false} className="absolute inset-0 w-full h-full object-contain" style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.z})` }} />
          : <p className="absolute inset-0 flex items-center justify-center text-white/70 text-sm">Cargando foto…</p>}
      </div>
      <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
        <button type="button" onClick={() => zoom(1 / 1.5)} disabled={v.z === 1} aria-label="Alejar" className={boton}>zoom_out</button>
        <button type="button" onClick={completa} aria-label="Ver completa" data-testid="visor-zoom" className="min-w-[48px] h-10 rounded-full bg-black/60 text-white text-xs font-bold hover:bg-black/80">{Math.round(v.z * 100)}%</button>
        <button type="button" onClick={() => zoom(1.5)} disabled={v.z >= ZOOM_MAX} aria-label="Acercar" className={boton}>zoom_in</button>
      </div>
    </div>
  );
});

/** No deja sacar la foto de la pantalla al arrastrarla. */
function encuadrar(v: Vista, r: { width: number; height: number }): Vista {
  const mx = (r.width * (v.z - 1)) / 2;
  const my = (r.height * (v.z - 1)) / 2;
  return { z: v.z, x: limitar(v.x, -mx, mx), y: limitar(v.y, -my, my) };
}
