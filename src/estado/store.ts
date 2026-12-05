// Estado local pequeno (arq §9.3). O estado do servidor fica no TanStack Query.
// Cresce com as trilhas: Deshacer pendente, pedido em exibição. Avisos: servicos/caixaAvisos.ts;
// posição do chofer: servicos/realtime.ts.
import { create } from "zustand";

import type { Simulacao } from "@/servicos/simulacao";

import type { Canal } from "./login";

/** O que a C1 passa para a C2. Só em memória: app fechado na C2 volta à C1. */
export interface PedidoCodigoLocal {
  e164: string;
  canal: Canal;
  /** Date.now() do último código pedido (reenvio aos 30 s, validade de 10 min) */
  em: number;
}

interface EstadoLocal {
  /** servidor − celular, em ms (relogio.ts) */
  diferencaRelogioMs: number;
  /** null enquanto o NetInfo não respondeu */
  online: boolean | null;
  pedidoCodigo: PedidoCodigoLocal | null;
  /** Posição simulada do chofer (PY-304, só AMBIENTE=local). Persistida por localizacao.ts. */
  simulacao: Simulacao | null;
  definirDiferencaRelogio: (ms: number) => void;
  definirOnline: (online: boolean) => void;
  definirPedidoCodigo: (p: PedidoCodigoLocal | null) => void;
  definirSimulacao: (s: Simulacao | null) => void;
}

export const useLocal = create<EstadoLocal>()((set) => ({
  diferencaRelogioMs: 0,
  online: null,
  pedidoCodigo: null,
  simulacao: null,
  definirDiferencaRelogio: (diferencaRelogioMs) => set({ diferencaRelogioMs }),
  definirOnline: (online) => set({ online }),
  definirPedidoCodigo: (pedidoCodigo) => set({ pedidoCodigo }),
  definirSimulacao: (simulacao) => set({ simulacao }),
}));
