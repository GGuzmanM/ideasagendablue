// Modo cumpleañero elegante para cualquier usuario marcado desde Administración › Usuarios.
// Incluye: modal de bienvenida (1 vez al día + re-abrible), tarjeta elegante en el menú lateral,
// título festivo de la pestaña, y efecto ambiental de confeti metálico y globos laterales.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../utils/cn';
import { useAuthStore } from '../../stores/authStore';
import { useCumpleanosStore, useEsCumpleanos } from '../../stores/cumpleanosStore';
import { EfectoCumpleanos } from './EfectoCumpleanos';
import { TortaCumplePixel, CoronaCumple, GuirnaldaCumpleanos } from './TortaCumplePixel';

export { TortaCumplePixel, CoronaCumple, GuirnaldaCumpleanos };

function primerNombre(nombre?: string | null): string {
  if (!nombre) return '';
  const limpio = nombre.trim();
  // Si empieza por "Dr." / "Dra." / "Lic.", conserva el tratamiento + primer nombre
  const partes = limpio.split(/\s+/);
  if (/^(dr\.?|dra\.?|lic\.?)$/i.test(partes[0]) && partes[1]) {
    return `${partes[0]} ${partes[1]}`;
  }
  return partes[0] ?? limpio;
}

/** Tarjeta modal elegante de felicitación: se abre automáticamente 1 vez al día y se puede reabrir desde el menú. */
function ModalFelizCumpleanos() {
  const usuario = useAuthStore((s) => s.usuario);
  const saludoVistoKey = useCumpleanosStore((s) => s.saludoVistoKey);
  const modalAbiertoManual = useCumpleanosStore((s) => s.modalAbiertoManual);
  const marcarSaludoVisto = useCumpleanosStore((s) => s.marcarSaludoVisto);
  const cerrarModalManual = useCumpleanosStore((s) => s.cerrarModalManual);
  const lanzarRafaga = useCumpleanosStore((s) => s.lanzarRafaga);

  const claveHoy = usuario ? `${usuario.id}:${usuario.cumpleanosDia ?? 'hoy'}` : '';
  const abierto = Boolean(usuario?.esCumpleanos) && (modalAbiertoManual || saludoVistoKey !== claveHoy);

  useEffect(() => {
    if (!abierto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        marcarSaludoVisto(claveHoy);
        cerrarModalManual();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [abierto, claveHoy, marcarSaludoVisto, cerrarModalManual]);

  if (!abierto || !usuario) return null;

  const cerrar = (conRafaga: boolean) => {
    marcarSaludoVisto(claveHoy);
    cerrarModalManual();
    if (conRafaga) lanzarRafaga();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-cumple-titulo"
      data-testid="modal-cumpleanos"
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) cerrar(false);
      }}
    >
      <div className="relative w-full max-w-md rounded-3xl overflow-hidden bg-gradient-to-b from-slate-900 via-slate-900 to-[#16192b] border border-amber-300/35 shadow-[0_24px_64px_rgba(0,0,0,0.55)] text-center text-white p-7 sm:p-8">
        {/* Resplandor superior dorado y rose-gold */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-48 rounded-full bg-gradient-to-b from-amber-400/25 via-rose-400/15 to-transparent blur-2xl"
        />

        <button
          type="button"
          onClick={() => cerrar(false)}
          title="Cerrar"
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/75 hover:text-white grid place-items-center text-xs font-bold transition-colors"
        >
          ✕
        </button>

        {/* Torta pixel art centrada en marco elegante */}
        <div className="relative mx-auto w-24 h-24 rounded-2xl bg-gradient-to-br from-amber-300/20 via-rose-300/10 to-white/5 border border-amber-200/30 flex items-center justify-center shadow-inner mb-5">
          <TortaCumplePixel lado={3} />
        </div>

        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-amber-300/90">
          Hoy celebramos tu día
        </p>

        <h2
          id="modal-cumple-titulo"
          className="mt-2 text-2xl sm:text-[26px] font-extrabold tracking-tight bg-gradient-to-r from-amber-100 via-amber-300 to-rose-200 bg-clip-text text-transparent leading-tight"
        >
          ¡Feliz Cumpleaños, {primerNombre(usuario.nombre)}!
        </h2>

        <p className="mt-3 text-sm text-slate-300/90 leading-relaxed max-w-sm mx-auto">
          Todo el equipo de <span className="font-semibold text-white">Limablue</span> te desea un año lleno de salud, alegrías y grandes momentos.
        </p>

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => cerrar(true)}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-amber-300 to-rose-300 hover:brightness-105 active:scale-[0.98] text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/25 transition-all cursor-pointer"
          >
            ✨ ¡Gracias! Empezar mi día
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Tarjeta elegante en el menú lateral para el usuario cumpleañero. */
export function TarjetaCumpleanos({ compacto = false }: { compacto?: boolean }) {
  const usuario = useAuthStore((s) => s.usuario);
  const esCumple = useEsCumpleanos();
  const efectoPausado = useCumpleanosStore((s) => s.efectoPausado);
  const alternarEfecto = useCumpleanosStore((s) => s.alternarEfecto);
  const abrirModalManual = useCumpleanosStore((s) => s.abrirModalManual);
  const lanzarRafaga = useCumpleanosStore((s) => s.lanzarRafaga);

  if (!esCumple || !usuario) return null;

  if (compacto) {
    return (
      <button
        type="button"
        onClick={() => { abrirModalManual(); lanzarRafaga(); }}
        data-testid="cumpleanos-tarjeta"
        title={`¡Feliz cumpleaños, ${primerNombre(usuario.nombre)}! Haz clic para ver tu saludo`}
        className="mx-auto mb-3 w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400/25 via-rose-400/20 to-white/10 border border-amber-300/45 grid place-items-center hover:scale-105 transition-transform shadow-sm cursor-pointer"
      >
        <TortaCumplePixel lado={1.4} />
      </button>
    );
  }

  return (
    <div
      data-testid="cumpleanos-tarjeta"
      className="relative mx-1 mt-1 mb-3 rounded-2xl border border-amber-300/40 bg-gradient-to-br from-amber-400/20 via-rose-400/15 to-white/5 px-3 py-2.5 shadow-sm overflow-hidden"
    >
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => { abrirModalManual(); lanzarRafaga(); }}
          title="Ver saludo de cumpleaños"
          className="shrink-0 hover:scale-105 transition-transform cursor-pointer"
        >
          <TortaCumplePixel lado={1.8} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-200/95 leading-none">
            ¡Es tu día!
          </p>
          <p className="text-white font-bold text-xs truncate mt-0.5 leading-tight">
            Feliz cumple, {primerNombre(usuario.nombre)}
          </p>
          <div className="flex items-center gap-2 mt-1.5">
            <button
              type="button"
              onClick={lanzarRafaga}
              title="Lanzar confeti"
              className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-300/20 hover:bg-amber-300/35 text-amber-100 border border-amber-300/30 transition-colors cursor-pointer"
            >
              ✨ Celebrar
            </button>
            <button
              type="button"
              onClick={alternarEfecto}
              title={efectoPausado ? 'Reactivar confeti y globos' : 'Pausar confeti y globos'}
              className="text-[10px] text-blue-100/75 hover:text-white underline-offset-2 hover:underline cursor-pointer"
            >
              {efectoPausado ? 'Activar efecto' : 'Pausar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Píldora discreta y elegante de cumpleaños para encabezados (cuando es el cumple del usuario actual). */
export function SaludoCumpleanos({ className }: { className?: string }) {
  const usuario = useAuthStore((s) => s.usuario);
  if (!usuario?.esCumpleanos) return null;
  return (
    <span
      data-testid="cumpleanos-saludo"
      className={cn(
        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-amber-300/80 bg-gradient-to-r from-amber-50 via-rose-50 to-amber-50 text-[11px] font-bold text-amber-900 whitespace-nowrap shadow-xs',
        className,
      )}
    >
      <span aria-hidden>🎂</span>¡Feliz cumpleaños, {primerNombre(usuario.nombre)}!
    </span>
  );
}

/**
 * Montado en el menú lateral (presente en todas las pantallas con sesión):
 * - Sincroniza el estado de cumpleaños al recuperar foco (por si el admin lo activó mientras el usuario ya trabajaba).
 * - Actualiza el título de la pestaña y monta el efecto ambiental + modal de bienvenida.
 */
export function CumpleanosGlobal() {
  const esCumple = useEsCumpleanos();
  const efectoPausado = useCumpleanosStore((s) => s.efectoPausado);
  const token = useAuthStore((s) => s.token);
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const ultimoRefresh = useRef(0);

  // Refresco suave al volver a la pestaña (máx. cada 30 s) para que el cumpleañero vea la sorpresa sin cerrar sesión.
  useEffect(() => {
    if (!token) return;
    const refrescar = () => {
      const ahora = Date.now();
      if (ahora - ultimoRefresh.current < 30_000) return;
      ultimoRefresh.current = ahora;
      void checkAuth();
    };
    window.addEventListener('focus', refrescar);
    const id = window.setInterval(refrescar, 120_000);
    return () => {
      window.removeEventListener('focus', refrescar);
      window.clearInterval(id);
    };
  }, [token, checkAuth]);

  useEffect(() => {
    if (!esCumple) return;
    const antes = document.title;
    document.title = `🎂 ¡Feliz Cumple! · ${antes}`;
    return () => { document.title = antes; };
  }, [esCumple]);

  if (!esCumple) return null;

  return (
    <>
      {!efectoPausado && <EfectoCumpleanos />}
      <ModalFelizCumpleanos />
    </>
  );
}
