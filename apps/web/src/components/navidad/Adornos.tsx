// Adornos chicos del modo navideño: acebo (esquinas y títulos) y la guirnalda de luces que cuelga bajo el encabezado de
// cada pantalla. Todo es visual (pointer-events-none): no tapa clics ni cambia el tamaño de nada.
import { cn } from '../../utils/cn';
import { useNavidadVisible, useTematicaFestiva } from '../../stores/navidadStore';
import { SaludoCumpleanos } from '../cumpleanos/Cumpleanos';
import { useEsCumpleanos } from '../../stores/cumpleanosStore';

/** Estrellita y destellos dorados para Año Nuevo (el contenedor debe ser «relative»). */
export function EstrellaFiesta({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 24" className={cn('pointer-events-none absolute drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]', className)}>
      <path d="M16 2 L18.4 9 L25 11.5 L18.4 14 L16 21 L13.6 14 L7 11.5 L13.6 9 Z" fill="#fbbf24" />
      <path d="M26 3 L27 5.5 L29.5 6.5 L27 7.5 L26 10 L25 7.5 L22.5 6.5 L25 5.5 Z" fill="#fef08a" />
      <circle cx="6" cy="5.5" r="1.4" fill="#38bdf8" />
      <circle cx="25" cy="18.5" r="1.2" fill="#f472b6" />
    </svg>
  );
}

/** Ramita de acebo (dos hojas y tres bayas) para una esquina (el contenedor debe ser «relative»). */
export function Acebo({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 24" className={cn('pointer-events-none absolute drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]', className)}>
      <path d="M16 13 C12 9 8 10 5 6 C4 9 2 10 1 12 C4 12 5 15 4 17 C8 15 12 16 16 13 Z" fill="#15803d" />
      <path d="M16 13 C20 9 24 10 27 6 C28 9 30 10 31 12 C28 12 27 15 28 17 C24 15 20 16 16 13 Z" fill="#16a34a" />
      <path d="M16 13 C11 12 7 11 4 9 M16 13 C21 12 25 11 28 9" stroke="#0f5132" strokeWidth="0.7" fill="none" />
      <circle cx="13.5" cy="15" r="2.6" fill="#dc2626" />
      <circle cx="18.5" cy="15" r="2.6" fill="#ef4444" />
      <circle cx="16" cy="11.5" r="2.6" fill="#b91c1c" />
      <circle cx="15.3" cy="10.7" r="0.7" fill="#fff" opacity="0.7" />
    </svg>
  );
}

/** Acebo pequeño (o estrellita dorada en Año Nuevo) junto a un título. Solo con el modo festivo prendido. */
export function AceboTitulo({ className }: { className?: string }) {
  const navidad = useNavidadVisible();
  const tematica = useTematicaFestiva();
  if (!navidad) return null;
  return (
    <span aria-hidden className={cn('relative inline-block w-7 h-5 shrink-0 align-middle', className)} data-testid="navidad-acebo-titulo">
      {tematica === 'ano-nuevo' ? <EstrellaFiesta className="inset-0 w-7 h-5" /> : <Acebo className="inset-0 w-7 h-5" />}
    </span>
  );
}

/** Acebo (o estrellita dorada en Año Nuevo) en la esquina de una tarjeta. Solo con el modo prendido. */
export function AceboEsquina({ className }: { className?: string }) {
  const navidad = useNavidadVisible();
  const tematica = useTematicaFestiva();
  if (!navidad) return null;
  if (tematica === 'ano-nuevo') return <EstrellaFiesta className={cn('-top-2.5 -right-2 w-10 rotate-[12deg] z-10', className)} />;
  return <Acebo className={cn('-top-2.5 -right-2 w-10 rotate-[14deg] z-10', className)} />;
}

/** Saludo chico («¡Feliz cumpleaños!» si es su día, o «¡Felices fiestas!» / «¡Feliz 2027!» en temporada). */
export function SaludoNavideno({ className }: { className?: string }) {
  const esCumple = useEsCumpleanos();
  const navidad = useNavidadVisible();
  const tematica = useTematicaFestiva();
  if (esCumple) return <SaludoCumpleanos className={className} />;
  if (!navidad) return null;
  if (tematica === 'ano-nuevo') {
    return (
      <span
        className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50 text-[11px] font-bold text-amber-800 whitespace-nowrap', className)}
        data-testid="navidad-saludo"
      >
        <span aria-hidden>🥂</span>¡Feliz 2027!
      </span>
    );
  }
  return (
    <span
      className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-red-200 bg-gradient-to-r from-red-50 to-emerald-50 text-[11px] font-bold text-red-700 whitespace-nowrap', className)}
      data-testid="navidad-saludo"
    >
      <span aria-hidden>🎄</span>¡Felices fiestas!
    </span>
  );
}

const COLORES = ['#ef4444', '#facc15', '#22c55e', '#60a5fa'];
const COLORES_ANO_NUEVO = ['#fbbf24', '#fef08a', '#38bdf8', '#f472b6'];
const COLORES_CUMPLE = ['#fbbf24', '#fda4af', '#fffbeb', '#f59e0b'];
const PASO = 46; // px entre foco y foco
const FOCOS = 48; // alcanza para pantallas de ~2200 px; lo que sobra se recorta

/**
 * Guirnalda de luces que CUELGA bajo el encabezado de una pantalla (el encabezado debe ser «relative»).
 * Va por fuera del encabezado, sobre el contenido (unos 12 px), sin tapar clics.
 */
export function LucesEncabezado({ className }: { className?: string }) {
  const esCumple = useEsCumpleanos();
  const navidad = useNavidadVisible();
  const tematica = useTematicaFestiva();
  if (!esCumple && !navidad) return null;
  const esAnoNuevo = !esCumple && tematica === 'ano-nuevo';
  const paleta = esCumple ? COLORES_CUMPLE : esAnoNuevo ? COLORES_ANO_NUEVO : COLORES;
  const ancho = FOCOS * PASO;
  return (
    <div aria-hidden className={cn('pointer-events-none absolute inset-x-0 top-full z-30 h-3.5 overflow-hidden', className)} data-testid="navidad-luces">
      <svg width={ancho} height="14" viewBox={`0 0 ${ancho} 14`}>
        <path
          d={`M0,1 ${Array.from({ length: FOCOS }, (_, i) => `Q${i * PASO + PASO / 2},7 ${(i + 1) * PASO},1`).join(' ')}`}
          fill="none" stroke={esCumple || esAnoNuevo ? '#b45309' : '#166534'} strokeWidth="1.2" opacity="0.7"
        />
        {Array.from({ length: FOCOS }, (_, i) => (
          <g key={i} transform={`translate(${i * PASO + PASO / 2},4.2)`}>
            <rect x="-1.3" y="0" width="2.6" height="1.8" rx="0.5" fill={esCumple || esAnoNuevo ? '#fde68a' : '#9ca3af'} />
            <ellipse
              className="navidad-foco"
              style={{ animationDelay: `${(i % 4) * 0.45}s` }}
              cx="0" cy="5" rx="2.2" ry="3.3"
              fill={paleta[i % paleta.length]}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}
