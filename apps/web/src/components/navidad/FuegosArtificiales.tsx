// Fuegos artificiales suaves del modo Año Nuevo (26-dic al 6-ene).
// Cohetes que suben con estela dorada y explotan en chispas brillantes + confeti sutil.
// No recibe clics (pointer-events-none), queda DEBAJO de los modales (z-[45]) y se pausa si la pestaña está oculta.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface Cohete {
  x: number;
  y: number;
  vx: number;
  vy: number;
  yObjetivo: number;
  color: string;
  estela: Array<{ x: number; y: number }>;
}

interface Chispa {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alfa: number;
  decae: number;
  tam: number;
}

interface Confeti {
  x: number;
  y: number;
  vy: number;
  fase: number;
  tam: number;
  color: string;
  alfa: number;
}

const PALETA = [
  '#f59e0b', // Ámbar dorado (se lee muy bien sobre fondo claro y azul)
  '#fbbf24', // Oro vivo
  '#0284c7', // Azul cielo vibrante
  '#ec4899', // Magenta festivo
  '#10b981', // Esmeralda
  '#8b5cf6', // Violeta brillante
];

export function FuegosArtificiales() {
  const ref = useRef<HTMLCanvasElement>(null);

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

    const cohetes: Cohete[] = [];
    const chispas: Chispa[] = [];
    const confetis: Confeti[] = Array.from({ length: 28 }, () => ({
      x: Math.random() * ancho,
      y: Math.random() * alto,
      vy: 18 + Math.random() * 22,
      fase: Math.random() * Math.PI * 2,
      tam: 2 + Math.random() * 2.5,
      color: PALETA[Math.floor(Math.random() * PALETA.length)],
      alfa: 0.35 + Math.random() * 0.35,
    }));

    const lanzarCohete = () => {
      if (cohetes.length >= 4) return;
      const color = PALETA[Math.floor(Math.random() * PALETA.length)];
      cohetes.push({
        x: ancho * (0.15 + Math.random() * 0.7),
        y: alto + 10,
        vx: (Math.random() - 0.5) * 45,
        vy: -(340 + Math.random() * 140),
        yObjetivo: alto * (0.14 + Math.random() * 0.36),
        color,
        estela: [],
      });
    };

    const explotar = (x: number, y: number, colorBase: string) => {
      const cantidad = 26 + Math.floor(Math.random() * 14);
      const segundoColor = PALETA[Math.floor(Math.random() * PALETA.length)];
      for (let i = 0; i < cantidad; i++) {
        const angulo = (Math.PI * 2 * i) / cantidad + (Math.random() - 0.5) * 0.18;
        const vel = 45 + Math.random() * 115;
        chispas.push({
          x,
          y,
          vx: Math.cos(angulo) * vel,
          vy: Math.sin(angulo) * vel,
          color: i % 3 === 0 ? segundoColor : colorBase,
          alfa: 0.95,
          decae: 0.55 + Math.random() * 0.45,
          tam: 2 + Math.random() * 1.8,
        });
      }
    };

    let proximoLanzamiento = 0.25;
    let ultimo = performance.now();
    let raf = 0;

    const cuadro = (ahora: number) => {
      const dt = Math.min((ahora - ultimo) / 1000, 0.05);
      ultimo = ahora;
      ctx.clearRect(0, 0, ancho, alto);

      // Confeti dorado/color suave flotando
      for (const c of confetis) {
        c.y += c.vy * dt;
        c.fase += dt * 2.2;
        const cx = c.x + Math.sin(c.fase) * 14;
        if (c.y > alto + 12) {
          c.y = -12;
          c.x = Math.random() * ancho;
        }
        ctx.save();
        ctx.globalAlpha = c.alfa;
        ctx.fillStyle = c.color;
        ctx.translate(cx, c.y);
        ctx.rotate(c.fase);
        ctx.fillRect(-c.tam / 2, -c.tam / 2, c.tam, c.tam * 1.4);
        ctx.restore();
      }

      // Lanzamiento periódico de cohetes
      proximoLanzamiento -= dt;
      if (proximoLanzamiento <= 0) {
        lanzarCohete();
        proximoLanzamiento = 0.9 + Math.random() * 1.4;
      }

      // Cohetes subiendo
      for (let i = cohetes.length - 1; i >= 0; i--) {
        const k = cohetes[i];
        k.estela.push({ x: k.x, y: k.y });
        if (k.estela.length > 6) k.estela.shift();

        k.x += k.vx * dt;
        k.y += k.vy * dt;
        k.vy += 120 * dt; // gravedad leve

        // Dibujar estela
        for (let j = 0; j < k.estela.length; j++) {
          const pt = k.estela[j];
          ctx.save();
          ctx.globalAlpha = ((j + 1) / k.estela.length) * 0.55;
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.save();
        ctx.fillStyle = k.color;
        ctx.beginPath();
        ctx.arc(k.x, k.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (k.y <= k.yObjetivo || k.vy >= -20) {
          explotar(k.x, k.y, k.color);
          cohetes.splice(i, 1);
        }
      }

      // Chispas de explosión
      for (let i = chispas.length - 1; i >= 0; i--) {
        const s = chispas[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 0.98;
        s.vy = s.vy * 0.98 + 85 * dt; // gravedad
        s.alfa -= s.decae * dt;

        if (s.alfa <= 0.02) {
          chispas.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = s.alfa;
        ctx.fillStyle = s.color;
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.tam, 0, Math.PI * 2);
        ctx.fill();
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
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', ajustar);
      document.removeEventListener('visibilitychange', alVisibilidad);
    };
  }, []);

  return createPortal(
    <canvas ref={ref} aria-hidden data-testid="ano-nuevo-fuegos" className="pointer-events-none fixed inset-0 z-[45]" />,
    document.body,
  );
}
