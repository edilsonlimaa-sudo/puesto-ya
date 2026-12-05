// Estado local pequeno (arq §9.3). O estado do servidor fica no TanStack Query.
// Cresce com as trilhas: aviso mais novo por entidade, Deshacer pendente, pedido em exibição.
import { create } from "zustand";

interface EstadoLocal {
  /** servidor − celular, em ms (relogio.ts) */
  diferencaRelogioMs: number;
  /** null enquanto o NetInfo não respondeu */
  online: boolean | null;
  definirDiferencaRelogio: (ms: number) => void;
  definirOnline: (online: boolean) => void;
}

export const useLocal = create<EstadoLocal>()((set) => ({
  diferencaRelogioMs: 0,
  online: null,
  definirDiferencaRelogio: (diferencaRelogioMs) => set({ diferencaRelogioMs }),
  definirOnline: (online) => set({ online }),
}));
