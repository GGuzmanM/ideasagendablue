// Estado del modo cumpleañero en el navegador del usuario festejado.
// Que hoy sea su cumpleaños viene del servidor (`usuario.esCumpleanos`, marcado por admin en Usuarios).
// Aquí solo se guarda si pausó el efecto visual o si ya vio el modal de bienvenida hoy.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useAuthStore } from './authStore';

interface CumpleanosState {
  efectoPausado: boolean;
  saludoVistoKey: string | null;
  modalAbiertoManual: boolean;
  rafagaSeq: number;
  alternarEfecto: () => void;
  marcarSaludoVisto: (key: string) => void;
  abrirModalManual: () => void;
  cerrarModalManual: () => void;
  lanzarRafaga: () => void;
}

export const useCumpleanosStore = create<CumpleanosState>()(
  persist(
    (set) => ({
      efectoPausado: false,
      saludoVistoKey: null,
      modalAbiertoManual: false,
      rafagaSeq: 0,
      alternarEfecto: () => set((s) => ({ efectoPausado: !s.efectoPausado })),
      marcarSaludoVisto: (key) => set({ saludoVistoKey: key, modalAbiertoManual: false }),
      abrirModalManual: () => set({ modalAbiertoManual: true }),
      cerrarModalManual: () => set({ modalAbiertoManual: false }),
      lanzarRafaga: () => set((s) => ({ rafagaSeq: s.rafagaSeq + 1, efectoPausado: false })),
    }),
    {
      name: 'limablue-cumpleanos',
      partialize: (s) => ({ efectoPausado: s.efectoPausado, saludoVistoKey: s.saludoVistoKey }),
    },
  ),
);

/** true cuando el usuario conectado tiene marcado su cumpleaños para el día de hoy (hora Lima). */
export function useEsCumpleanos(): boolean {
  return Boolean(useAuthStore((s) => s.usuario?.esCumpleanos));
}
