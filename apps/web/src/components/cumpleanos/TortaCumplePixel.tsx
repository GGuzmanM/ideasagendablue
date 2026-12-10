// Arte elegante para el modo cumpleañero:
// - TortaCumplePixel: torta de 2 pisos en pixel art (oro champán, crema marfil y rose-gold) con llama titilante.
// - CoronaCumple: coronita dorada minimalista para el avatar del cumpleañero y el logo.
// - GuirnaldaCumpleanos: luces y destellos oro champán / rose-gold / perla en el borde del menú.
import { cn } from '../../utils/cn';

const COLORES_TORTA: Record<string, string> = {
  k: '#292524', // Contorno carbón suave
  L: '#fef08a', // Llama interior brillante
  O: '#f59e0b', // Llama exterior cálida
  Y: '#fbbf24', // Oro vivo (cintas, plato, chispas)
  y: '#d97706', // Oro sombra
  W: '#fffbeb', // Glaseado crema marfil
  R: '#fb7185', // Rose-gold elegante
  r: '#e11d48', // Rose-gold sombra
  B: '#fed7aa', // Bizcocho vainilla dorado
  b: '#fdba74', // Bizcocho sombra
  S: '#ffffff', // Velita perla
};

const PIXELES_TITILAN = new Set(['L', 'O', 'Y']);

// 21 columnas x 22 filas (simetría exacta en col 10)
const TORTA_MAPA = [
  '..........L..........', // 0: Punta llama
  '.........OLO.........', // 1: Llama cálida
  '..Y......OLO......Y..', // 2: Destellos dorados + base llama
  '..........k..........', // 3: Pabilo
  '.........kSk.........', // 4: Velita perla
  '.........kRk.........', // 5: Raya rose-gold
  '.........kSk.........', // 6: Velita perla
  '......kkRkkkRkk......', // 7: Perlas rose-gold piso superior
  '.....kWWWWWWWWWk.....', // 8: Glaseado crema piso superior
  '.....kWBBWWBBWWk.....', // 9: Glaseado ondulado
  '.....kBBBBBBBBbk.....', // 10: Bizcocho piso superior
  '.....kYYYYYYYYyk.....', // 11: Cinta dorada piso superior
  '...kkRWWWWWWWWWRkk...', // 12: Perlas rose-gold + tope piso inferior
  '..kWWWWWWWWWWWWWWWk..', // 13: Glaseado crema piso inferior
  '..kWWBBWWBBWWBBWWBk..', // 14: Glaseado ondulado
  '..kBBBBBBBBBBBBBBbk..', // 15: Bizcocho piso inferior
  '..kRRRRRRRRRRRRRRrk..', // 16: Relleno rose-gold
  '..kBBBBBBBBBBBBBBbk..', // 17: Bizcocho base
  '..kYYYYYYYYYYYYYYyk..', // 18: Cinta dorada base
  '.kYYYYYYYYYYYYYYYYyk.', // 19: Plato dorado elegante
  '..kkkkkkkkkkkkkkkkk..', // 20: Base plato
  '......kYYYYYYyk......', // 21: Pedestal dorado
];

export function TortaCumplePixel({ lado = 2, className }: { lado?: number; className?: string }) {
  const ancho = Math.max(...TORTA_MAPA.map((f) => f.length));
  const alto = TORTA_MAPA.length;
  let chispa = 0;

  return (
    <svg
      aria-hidden
      width={ancho * lado}
      height={alto * lado}
      viewBox={`0 0 ${ancho} ${alto}`}
      shapeRendering="crispEdges"
      className={className}
    >
      {TORTA_MAPA.flatMap((fila, y) => [...fila].map((c, x) => {
        if (c === '.') return null;
        const titila = y <= 2 && PIXELES_TITILAN.has(c);
        return (
          <rect
            key={`torta-${x}-${y}`}
            x={x} y={y} width={1} height={1}
            fill={COLORES_TORTA[c]}
            className={titila ? 'navidad-foco' : undefined}
            style={titila ? { animationDelay: `${(chispa++ % 4) * 0.35}s` } : undefined}
          />
        );
      }))}
    </svg>
  );
}

/** Coroncita dorada elegante para el logo o el avatar del cumpleañero (el contenedor debe ser `relative`). */
export function CoronaCumple({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 40 30" className={cn('pointer-events-none absolute drop-shadow-[0_2px_3px_rgba(0,0,0,0.35)]', className)}>
      <path
        d="M5 24 L8 9 L15 16 L20 5 L25 16 L32 9 L35 24 Z"
        fill="url(#coronaOro)"
        stroke="#fef08a"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <rect x="5" y="23" width="30" height="4" rx="2" fill="#d97706" />
      <circle cx="8" cy="8.5" r="2.2" fill="#fef08a" />
      <circle cx="20" cy="4.5" r="2.6" fill="#fffbeb" />
      <circle cx="32" cy="8.5" r="2.2" fill="#fef08a" />
      <circle cx="20" cy="18.5" r="2" fill="#fb7185" />
      <circle cx="12.5" cy="20" r="1.4" fill="#fffbeb" />
      <circle cx="27.5" cy="20" r="1.4" fill="#fffbeb" />
      <defs>
        <linearGradient id="coronaOro" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
    </svg>
  );
}

const COLORES_GUIRNALDA = ['#fbbf24', '#fda4af', '#fffbeb', '#fde68a'];

/** Guirnalda dorada y rose-gold sutil en el borde superior del menú lateral. */
export function GuirnaldaCumpleanos() {
  const focos = Array.from({ length: 12 }, (_, i) => i);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-6 overflow-hidden">
      <svg width="100%" height="24" viewBox="0 0 264 24" preserveAspectRatio="xMinYMin slice">
        <path
          d={`M0,2 ${focos.map((i) => `Q${i * 22 + 11},11 ${i * 22 + 22},2`).join(' ')}`}
          fill="none" stroke="#f59e0b" strokeWidth="1.2" opacity="0.7"
        />
        {focos.map((i) => (
          <g key={i} transform={`translate(${i * 22 + 11},7)`}>
            <circle
              className="navidad-foco"
              style={{ animationDelay: `${(i % 4) * 0.45}s` }}
              cx="0" cy="4.5" r="2.7"
              fill={COLORES_GUIRNALDA[i % COLORES_GUIRNALDA.length]}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}
