// Decoración del modo navideño (ver stores/navidadStore.ts): switch, guirnalda del menú y gorrito del logo;
// la nieve y la cuenta regresiva viven en Nieve.tsx y CuentaRegresiva.tsx.
// Todo es visual: no toca datos ni bloquea clics. Con «reducir animaciones» del sistema no hay nieve ni titileo.
import { useEffect } from 'react';
import { cn } from '../../utils/cn';
import {
  ADMIN_VE_ANO_NUEVO,
  useEnTemporadaNavidad,
  useNavidadStore,
  useNavidadVisible,
  useTematicaFestiva,
} from '../../stores/navidadStore';
import { useAuthStore } from '../../stores/authStore';
import { ModalSelectorPersonaje } from './ModalSelectorPersonaje';
import { Nieve as NieveClasica } from './Nieve';
import { FuegosArtificiales } from './FuegosArtificiales';

/** Switch «Modo navideño / Año Nuevo». Solo aparece en temporada. `compacto` = menú plegado. */
export function NavidadSwitch({ compacto = false }: { compacto?: boolean }) {
  const activo = useNavidadStore((s) => s.activo);
  const alternar = useNavidadStore((s) => s.alternar);
  const abrirModalSelector = useNavidadStore((s) => s.abrirModalSelector);
  const setVistaPreviaTematica = useNavidadStore((s) => s.setVistaPreviaTematica);
  const enTemporada = useEnTemporadaNavidad();
  const tematica = useTematicaFestiva();
  const rol = useAuthStore((s) => s.usuario?.rol);

  if (!enTemporada) return null;

  const esAnoNuevo = tematica === 'ano-nuevo';
  const icono = esAnoNuevo ? '🎆' : '🎄';
  const etiqueta = esAnoNuevo ? 'Modo Año Nuevo' : 'Modo navideño';
  const esAdminPrueba = ADMIN_VE_ANO_NUEVO && rol === 'admin';

  const pista = (
    <span
      aria-hidden
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors duration-200',
        activo ? (esAnoNuevo ? 'bg-amber-500' : 'bg-red-500') : 'bg-white/25',
      )}
    >
      <span className={cn('absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-200', activo && 'translate-x-4')} />
    </span>
  );

  if (compacto) {
    return (
      <>
        <button
          type="button"
          role="switch"
          aria-checked={activo}
          onClick={alternar}
          data-testid="navidad-switch"
          title={activo ? `Apagar ${etiqueta.toLowerCase()}` : `Prender ${etiqueta.toLowerCase()}`}
          className={cn('w-10 h-10 mx-auto rounded-xl grid place-items-center text-lg transition-colors', activo ? 'bg-white/20' : 'opacity-60 hover:opacity-100 hover:bg-white/10')}
        >
          {icono}
        </button>
        <ModalSelectorPersonaje />
      </>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-1 w-full">
        <button
          type="button"
          role="switch"
          aria-checked={activo}
          onClick={alternar}
          data-testid="navidad-switch"
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-blue-100/85 hover:bg-white/10 hover:text-white transition-colors"
        >
          <span className="flex items-center gap-2 truncate"><span className="text-base leading-none">{icono}</span>{etiqueta}</span>
          {pista}
        </button>
        {activo && (
          <button
            type="button"
            onClick={abrirModalSelector}
            title="Cambiar compañero festivo"
            className="w-full flex items-center justify-center gap-1.5 py-1 px-2 rounded-lg text-[11px] font-medium text-blue-200/70 hover:text-white hover:bg-white/10 transition-colors"
          >
            <span>🎭</span>
            <span>Cambiar personaje</span>
          </button>
        )}
        {activo && esAdminPrueba && (
          <button
            type="button"
            onClick={() => setVistaPreviaTematica(esAnoNuevo ? 'navidad' : 'ano-nuevo')}
            title="Solo admin: alternar vista previa entre Navidad y Año Nuevo"
            className="w-full flex items-center justify-center gap-1.5 py-1 px-2 rounded-lg text-[10px] font-medium text-amber-200/80 hover:text-amber-100 hover:bg-white/10 transition-colors"
          >
            <span>{esAnoNuevo ? '🎄' : '🎆'}</span>
            <span>{esAnoNuevo ? 'Probar vista Navidad' : 'Probar vista Año Nuevo'}</span>
          </button>
        )}
      </div>
      <ModalSelectorPersonaje />
    </>
  );
}

const COLORES_FOCO = ['#ef4444', '#facc15', '#22c55e', '#60a5fa'];
const COLORES_FOCO_ANO_NUEVO = ['#fbbf24', '#fef08a', '#38bdf8', '#f472b6'];

/** Guirnalda de luces sobre el borde de arriba del menú (dorada/champán en Año Nuevo). */
export function Guirnalda() {
  const tematica = useTematicaFestiva();
  const esAnoNuevo = tematica === 'ano-nuevo';
  const paleta = esAnoNuevo ? COLORES_FOCO_ANO_NUEVO : COLORES_FOCO;
  const focos = Array.from({ length: 12 }, (_, i) => i);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-6 overflow-hidden">
      <svg width="100%" height="24" viewBox="0 0 264 24" preserveAspectRatio="xMinYMin slice">
        <path
          d={`M0,2 ${focos.map((i) => `Q${i * 22 + 11},12 ${i * 22 + 22},2`).join(' ')}`}
          fill="none" stroke={esAnoNuevo ? '#b45309' : '#14532d'} strokeWidth="1.5" opacity="0.9"
        />
        {focos.map((i) => (
          <g key={i} transform={`translate(${i * 22 + 11},7)`}>
            <rect x="-1.6" y="0" width="3.2" height="2.4" rx="0.6" fill={esAnoNuevo ? '#fde68a' : '#a3a3a3'} />
            <ellipse
              className="navidad-foco"
              style={{ animationDelay: `${(i % 4) * 0.45}s` }}
              cx="0" cy="6.5" rx="2.8" ry="4.2"
              fill={paleta[i % paleta.length]}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Gorrito de Papá Noel (en Navidad) o Sombrero de Gala Dorado (en Año Nuevo) encima del logo. */
export function Gorrito({ className }: { className?: string }) {
  const tematica = useTematicaFestiva();
  if (tematica === 'ano-nuevo') {
    return (
      <svg aria-hidden viewBox="0 0 40 34" className={cn('pointer-events-none absolute', className)}>
        {/* Cono de fiesta / sombrero elegante negro y dorado */}
        <path d="M9 26 L20 4 L31 26 Z" fill="#1e293b" stroke="#fbbf24" strokeWidth="1.4" />
        <path d="M13 18 L27 18" stroke="#fbbf24" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="20" cy="4" r="3.4" fill="#fbbf24" />
        <circle cx="17" cy="13" r="1.4" fill="#fef08a" />
        <circle cx="23" cy="22" r="1.4" fill="#38bdf8" />
        <rect x="6" y="25" width="28" height="4.5" rx="2.2" fill="#fbbf24" />
      </svg>
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 40 34" className={cn('pointer-events-none absolute', className)}>
      <path d="M6 26 C9 12 18 3 29 6 C33 7 35 12 36 17 C32 13 28 12 25 14 C30 18 32 22 32 26 Z" fill="#dc2626" />
      <path d="M25 14 C28 12 32 13 36 17" fill="none" stroke="#991b1b" strokeWidth="1" opacity="0.5" />
      <rect x="3" y="24" width="32" height="8" rx="4" fill="#ffffff" />
      <circle cx="36.5" cy="18.5" r="3.5" fill="#ffffff" />
    </svg>
  );
}

/** Con el modo prendido, la pestaña del navegador dice «🎄 Limablue Agenda» o «🎆 Limablue Agenda». */
export function useTituloNavideno(activo: boolean) {
  const tematica = useTematicaFestiva();
  useEffect(() => {
    if (!activo) return;
    const antes = document.title;
    document.title = (tematica === 'ano-nuevo' ? '🎆 ' : '🎄 ') + antes;
    return () => { document.title = antes; };
  }, [activo, tematica]);
}

export { Acebo, EstrellaFiesta, AceboTitulo, AceboEsquina, SaludoNavideno, LucesEncabezado } from './Adornos';

/** Gorrito / sombrero sobre un ícono de pantalla, solo con el modo prendido. */
export function GorritoNavideno({ className }: { className?: string }) {
  const navidad = useNavidadVisible();
  return navidad ? <Gorrito className={className} /> : null;
}

/** Efecto de fondo: Fuegos artificiales en Año Nuevo o Nieve en Navidad. */
export function Nieve() {
  const tematica = useTematicaFestiva();
  return tematica === 'ano-nuevo' ? <FuegosArtificiales /> : <NieveClasica />;
}

export { FuegosArtificiales } from './FuegosArtificiales';
export { EscenaPixel } from './EscenaPixel';
export { CuentaRegresiva } from './CuentaRegresiva';
export { ModalSelectorPersonaje } from './ModalSelectorPersonaje';
