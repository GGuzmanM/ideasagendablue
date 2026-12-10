// Efecto ambiental cumpleañero elegante:
// - Confeti metálico 3D suave (oro champán, rose-gold y perla) que cae girando con destello sutil.
// - Globos translúcidos elegantes que suben despacio únicamente por los bordes laterales (nunca tapan el centro).
// - Ráfaga celebratoria desde las esquinas al entrar o al pulsar el botón de celebrar.
// No bloquea clics (pointer-events-none), queda DEBAJO de los modales (z-[45]), respeta prefers-reduced-motion
// y se pausa cuando la pestaña está oculta.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useCumpleanosStore } from '../../stores/cumpleanosStore';

interface Confeti3D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  angulo: number;
  vangulo: number;
  inclinacion: number;
  vinclinacion: number;
  color: string;
  alfa: number;
  efimero?: boolean;
}

interface Globo {
  x: number;
  y: number;
  lado: 'izq' | 'der';
  radio: number;
  vy: number;
  fase: number;
  color: string;
  brillo: string;
  alfa: number;
}

const PALETA_CONFETI = [
  '#f59e0b', // Oro champán
  '#fbbf24', // Oro brillante
  '#fde68a', // Champán claro
  '#fb7185', // Rose-gold
  '#fda4af', // Rosa seda
  '#fffbeb', // Marfil perla
];

const PALETA_GLOBOS: Array<{ color: string; brillo: string }> = [
  { color: 'rgba(245, 158, 11, 0.34)', brillo: 'rgba(254, 240, 138, 0.7)' },  // Oro champán
  { color: 'rgba(244, 63, 94, 0.28)',  brillo: 'rgba(254, 205, 211, 0.65)' }, // Rose-gold
  { color: 'rgba(251, 191, 36, 0.30)', brillo: 'rgba(255, 251, 235, 0.7)' },  // Dorado suave
  { color: 'rgba(192, 132, 252, 0.24)', brillo: 'rgba(243, 232, 255, 0.6)' }, // Lila perla
];

export function EfectoCumpleanos() {
  const ref = useRef<HTMLCanvasElement>(null);
  const rafagaSeq = useCumpleanosStore((s) => s.rafagaSeq);
  const lanzarFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (rafagaSeq > 0) lanzarFnRef.current?.();
  }, [rafagaSeq]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let ancho = 0;
    let alto = 0;
    let dpr = 1;

    const ajustar = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      ancho = window.innerWidth;
      alto = window.innerHeight;
      canvas.width = Math.round(ancho * dpr);
      canvas.height = Math.round(alto * dpr);
      canvas.style.width = `${ancho}px`;
      canvas.style.height = `${alto}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    ajustar();
    window.addEventListener('resize', ajustar);

    const crearConfetiAmbiente = (yRandom: boolean): Confeti3D => ({
      x: Math.random() * ancho,
      y: yRandom ? Math.random() * alto : -14 - Math.random() * 40,
      vx: (Math.random() - 0.5) * 18,
      vy: 22 + Math.random() * 28,
      w: 5 + Math.random() * 4,
      h: 3 + Math.random() * 2.5,
      angulo: Math.random() * Math.PI * 2,
      vangulo: (Math.random() - 0.5) * 2.2,
      inclinacion: Math.random() * Math.PI * 2,
      vinclinacion: 2.5 + Math.random() * 3.5,
      color: PALETA_CONFETI[Math.floor(Math.random() * PALETA_CONFETI.length)],
      alfa: 0.45 + Math.random() * 0.35,
    });

    const confetis: Confeti3D[] = Array.from({ length: 34 }, () => crearConfetiAmbiente(true));

    const crearGlobo = (lado: 'izq' | 'der', yRandom: boolean): Globo => {
      const tono = PALETA_GLOBOS[Math.floor(Math.random() * PALETA_GLOBOS.length)];
      const margen = Math.max(24, Math.min(ancho * 0.11, 130));
      const x = lado === 'izq'
        ? 18 + Math.random() * margen
        : ancho - 18 - Math.random() * margen;
      return {
        x,
        y: yRandom ? Math.random() * alto : alto + 45 + Math.random() * 120,
        lado,
        radio: 16 + Math.random() * 11,
        vy: 14 + Math.random() * 12,
        fase: Math.random() * Math.PI * 2,
        color: tono.color,
        brillo: tono.brillo,
        alfa: 0.75 + Math.random() * 0.25,
      };
    };

    const globos: Globo[] = [
      crearGlobo('izq', true),
      crearGlobo('izq', true),
      crearGlobo('izq', false),
      crearGlobo('der', true),
      crearGlobo('der', true),
      crearGlobo('der', false),
    ];

    // Ráfaga celebratoria desde las dos esquinas inferiores
    const dispararRafaga = () => {
      for (const origenX of [ancho * 0.12, ancho * 0.88]) {
        const dir = origenX < ancho / 2 ? 1 : -1;
        for (let i = 0; i < 24; i++) {
          const ang = (dir === 1 ? -Math.PI * 0.38 : -Math.PI * 0.62) + (Math.random() - 0.5) * 0.65;
          const vel = 240 + Math.random() * 240;
          confetis.push({
            x: origenX,
            y: alto - 10,
            vx: Math.cos(ang) * vel,
            vy: Math.sin(ang) * vel,
            w: 6 + Math.random() * 4,
            h: 3.5 + Math.random() * 2.5,
            angulo: Math.random() * Math.PI * 2,
            vangulo: (Math.random() - 0.5) * 7,
            inclinacion: Math.random() * Math.PI * 2,
            vinclinacion: 6 + Math.random() * 6,
            color: PALETA_CONFETI[Math.floor(Math.random() * PALETA_CONFETI.length)],
            alfa: 0.92,
            efimero: true,
          });
        }
      }
    };
    lanzarFnRef.current = dispararRafaga;

    // Ráfaga suave de bienvenida al montar
    dispararRafaga();

    let ultimo = performance.now();
    let raf = 0;

    const cuadro = (ahora: number) => {
      const dt = Math.min((ahora - ultimo) / 1000, 0.05);
      ultimo = ahora;
      ctx.clearRect(0, 0, ancho, alto);

      // 1. Globos elegantes en los márgenes laterales
      for (let i = 0; i < globos.length; i++) {
        const g = globos[i];
        g.y -= g.vy * dt;
        g.fase += dt * 1.1;
        const gx = g.x + Math.sin(g.fase) * 10;

        if (g.y < -g.radio * 3) {
          globos[i] = crearGlobo(g.lado, false);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = g.alfa;

        // Cordoncito ondulado sutil
        ctx.strokeStyle = 'rgba(217, 119, 6, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, g.y + g.radio * 1.15);
        ctx.quadraticCurveTo(
          gx + Math.sin(g.fase * 1.8) * 6,
          g.y + g.radio * 1.85,
          gx + Math.sin(g.fase) * 4,
          g.y + g.radio * 2.55,
        );
        ctx.stroke();

        // Cuerpo ovalado del globo
        ctx.fillStyle = g.color;
        ctx.beginPath();
        ctx.ellipse(gx, g.y, g.radio * 0.86, g.radio * 1.08, 0, 0, Math.PI * 2);
        ctx.fill();

        // Borde delicado dorado
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Nudo inferior
        ctx.beginPath();
        ctx.moveTo(gx - 2.5, g.y + g.radio * 1.1);
        ctx.lineTo(gx + 2.5, g.y + g.radio * 1.1);
        ctx.lineTo(gx, g.y + g.radio * 1.24);
        ctx.closePath();
        ctx.fill();

        // Brillo especular superior izquierdo
        ctx.fillStyle = g.brillo;
        ctx.beginPath();
        ctx.ellipse(gx - g.radio * 0.28, g.y - g.radio * 0.36, g.radio * 0.16, g.radio * 0.3, -0.45, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // 2. Confeti 3D metálico
      for (let i = confetis.length - 1; i >= 0; i--) {
        const c = confetis[i];
        if (c.efimero) {
          c.vx *= 0.985;
          c.vy = c.vy * 0.985 + 210 * dt;
          c.alfa -= 0.28 * dt;
        }
        c.x += c.vx * dt + Math.sin(c.inclinacion) * 10 * dt;
        c.y += c.vy * dt;
        c.angulo += c.vangulo * dt;
        c.inclinacion += c.vinclinacion * dt;

        if (c.efimero) {
          if (c.alfa <= 0.02 || c.y > alto + 30) {
            confetis.splice(i, 1);
            continue;
          }
        } else if (c.y > alto + 18) {
          confetis[i] = crearConfetiAmbiente(false);
          continue;
        }

        const escalaY = Math.max(0.18, Math.abs(Math.cos(c.inclinacion)));
        ctx.save();
        ctx.globalAlpha = c.alfa;
        ctx.translate(c.x, c.y);
        ctx.rotate(c.angulo);
        ctx.scale(1, escalaY);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }

      raf = requestAnimationFrame(cuadro);
    };

    const alVisibilidad = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) {
        ultimo = performance.now();
        raf = requestAnimationFrame(cuadro);
      }
    };

    document.addEventListener('visibilitychange', alVisibilidad);
    raf = requestAnimationFrame(cuadro);

    return () => {
      lanzarFnRef.current = null;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', ajustar);
      document.removeEventListener('visibilitychange', alVisibilidad);
    };
  }, []);

  return createPortal(
    <canvas ref={ref} aria-hidden data-testid="cumpleanos-efecto" className="pointer-events-none fixed inset-0 z-[45]" />,
    document.body,
  );
}
