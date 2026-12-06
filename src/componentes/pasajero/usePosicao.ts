// Posição da passageira para as telas (P1, P2, P3). A leitura vem do adaptador
// (servicos/localizacao): GPS real ou, no modo local, o traço escolhido no selo LOCAL.
// O passageiro não tem GPS em segundo plano (D-041): só lê com a tela na frente.
import { useQuery } from "@tanstack/react-query";

import { lerPosicaoAtual } from "@/servicos/localizacao";

import type { LeituraPosicao, PosicaoGps } from "./p1";

/** O GPS pode demorar a responder sem céu aberto: depois disso, "sem localização". */
const ESPERA_GPS_MS = 12_000;

export const CHAVE_POSICAO = ["pasajero", "posicao"] as const;

async function lerComEspera(): Promise<PosicaoGps | null> {
  let id: ReturnType<typeof setTimeout> | undefined;
  const espera = new Promise<null>((r) => {
    id = setTimeout(() => r(null), ESPERA_GPS_MS);
  });
  try {
    const l = await Promise.race([lerPosicaoAtual(), espera]);
    return l ? { lat: l.lat, lng: l.lng, precisaoM: l.precisaoM } : null;
  } finally {
    clearTimeout(id);
  }
}

/** Lê ao abrir e a cada `intervaloMs` enquanto `ativa` (tela focada). */
export function usePosicao(opcoes: { ativa: boolean; intervaloMs?: number }): {
  posicao: LeituraPosicao;
  reler: () => Promise<unknown>;
} {
  const q = useQuery({
    queryKey: CHAVE_POSICAO,
    queryFn: lerComEspera,
    enabled: opcoes.ativa,
    staleTime: 15_000,
    refetchInterval: opcoes.ativa ? (opcoes.intervaloMs ?? false) : false,
    retry: false,
  });
  const posicao: LeituraPosicao = q.isPending ? "carregando" : (q.data ?? null);
  return { posicao, reler: q.refetch };
}
