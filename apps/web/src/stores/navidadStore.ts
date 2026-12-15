// Modo navideño (12-nov-2026): decoración opcional (guirnalda, gorrito en el logo y nieve suave).
// Cada persona lo prende o apaga con su switch; se guarda en SU navegador (no toca la base).
// Solo existe en temporada: del 1 de diciembre al 6 de enero (hora de Lima). En desarrollo se ve siempre,
// para poder probarlo en cualquier fecha. Las cuentas de USUARIOS_ANTICIPADOS lo ven desde ya (para revisarlo antes).
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useAuthStore } from './authStore';

export type PersonajeNavidad = 'stitch' | 'dino' | 'capibara' | 'harry' | 'bob' | 'crash' | 'mapache' | 'squirtle' | 'storm' | 'arbol';
export type TematicaFestiva = 'navidad' | 'ano-nuevo';

interface NavidadState {
  activo: boolean;
  personaje: PersonajeNavidad | null;
  modalSelectorAbierto: boolean;
  vistaPreviaTematica: TematicaFestiva | null;
  alternar: () => void;
  setPersonaje: (p: PersonajeNavidad | null) => void;
  abrirModalSelector: () => void;
  cerrarModalSelector: () => void;
  setVistaPreviaTematica: (t: TematicaFestiva | null) => void;
}

export const useNavidadStore = create<NavidadState>()(
  persist(
    (set) => ({
      activo: false,
      personaje: null,
      modalSelectorAbierto: false,
      vistaPreviaTematica: null,
      alternar: () =>
        set((s) => {
          const nuevo = !s.activo;
          return {
            activo: nuevo,
            // Al encender el modo festivo, abrimos el selector para que la persona elija o confirme su mascota:
            modalSelectorAbierto: nuevo,
          };
        }),
      setPersonaje: (p) => set({ personaje: p, modalSelectorAbierto: false }),
      abrirModalSelector: () => set({ modalSelectorAbierto: true }),
      cerrarModalSelector: () => set({ modalSelectorAbierto: false }),
      setVistaPreviaTematica: (t) => set({ vistaPreviaTematica: t }),
    }),
    {
      name: 'limablue-navidad',
      partialize: (s) => ({ activo: s.activo, personaje: s.personaje, vistaPreviaTematica: s.vistaPreviaTematica }),
    },
  ),
);

/** Cuentas que ven el modo navideño ANTES del 1 de diciembre (13-nov-2026). Es solo decoración: no da ningún permiso. */
const USUARIOS_ANTICIPADOS = [
  'de.chigne@limablue.com',
  'dechigne@limablue.com',
  'al.leyva@limablue.com',
  'alleyva@limablue.com',
  'da.santos@limablue.com',
  'dasantos@limablue.com',
  'ga.mancilla@limablue.com',
  'gamancilla@limablue.com',
  'ja.ruiz@limablue.com',
  'jaruiz@limablue.com',
  'institucional@limablue.com',
  'da.sirvas@limablue.com',
  'dasirvas@limablue.com',
];
/** TEMPORAL (17-nov-2026): el rol admin también lo ve antes, para revisar la capibara. Poner en false para quitarlo. */
const ADMIN_ANTICIPADO = true;

/** Modo prueba de Año Nuevo para admin: en false para producción (se activa automáticamente del 26-dic al 6-ene). */
export const ADMIN_VE_ANO_NUEVO = false;

/** ¿Estamos en temporada de Año Nuevo (26 de diciembre al 6 de enero, hora de Lima)? */
export function esTemporadaAnoNuevo(ahora: Date = new Date(), rol?: string | null): boolean {
  if (ADMIN_VE_ANO_NUEVO && rol === 'admin') return true;
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', month: 'numeric', day: 'numeric' }).formatToParts(ahora);
  const mes = Number(partes.find((p) => p.type === 'month')?.value);
  const dia = Number(partes.find((p) => p.type === 'day')?.value);
  return (mes === 12 && dia >= 26) || (mes === 1 && dia <= 6);
}

/** Temática festiva activa para la persona actual ('navidad' hasta el 25-dic; 'ano-nuevo' del 26-dic al 6-ene). */
export function useTematicaFestiva(): TematicaFestiva {
  const rol = useAuthStore((s) => s.usuario?.rol);
  const vistaPrevia = useNavidadStore((s) => s.vistaPreviaTematica);
  if (ADMIN_VE_ANO_NUEVO && rol === 'admin' && vistaPrevia) return vistaPrevia;
  return esTemporadaAnoNuevo(new Date(), rol) ? 'ano-nuevo' : 'navidad';
}

/** Temporada festiva (Navidad del 1 al 25-dic y Año Nuevo del 26-dic al 6-ene, hora de Lima). En desarrollo se ve siempre. */
export function esTemporadaNavidad(ahora: Date = new Date(), _email?: string | null, _rol?: string | null): boolean {
  if (import.meta.env.DEV) return true;
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', month: 'numeric', day: 'numeric' }).formatToParts(ahora);
  const mes = Number(partes.find((p) => p.type === 'month')?.value);
  const dia = Number(partes.find((p) => p.type === 'day')?.value);
  return mes === 12 || (mes === 1 && dia <= 6);
}

/** ¿Es temporada para la persona que inició sesión? (el switch solo aparece si sí). */
export function useEnTemporadaNavidad(): boolean {
  const email = useAuthStore((s) => s.usuario?.email);
  const rol = useAuthStore((s) => s.usuario?.rol);
  return esTemporadaNavidad(new Date(), email, rol);
}

/** La decoración se muestra: es temporada (para esta persona) y la prendió. */
export function useNavidadVisible(): boolean {
  const activo = useNavidadStore((s) => s.activo);
  return useEnTemporadaNavidad() && activo;
}
