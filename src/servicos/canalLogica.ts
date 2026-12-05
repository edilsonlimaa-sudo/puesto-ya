// Regras puras do canal privado (PY-110; arq §6.2, §6.3). Sem React Native nem
// cliente Supabase: realtime.ts liga isto ao AppState e à sessão; o Jest testa aqui.
import type { EstadoApartado, PosicaoApartado } from "@/api/tipos";

export const nomeCanal = (uid: string) => `usuario:${uid}`;

/** D-057: só assina com o app na frente e com sessão. */
export function deveAssinar(appAtivo: boolean, uid: string | null): boolean {
  return appAtivo && !!uid;
}

const ESTADOS: readonly EstadoApartado[] = [
  "ativo",
  "perto",
  "chegando",
  "tolerancia",
  "tolerancia_vencida",
  "fechado",
];

const num = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

export function lerPosicao(x: unknown): PosicaoApartado | null {
  if (!x || typeof x !== "object") return null;
  const p = x as Record<string, unknown>;
  if (
    typeof p.apartado_id !== "string" ||
    !num(p.lat) ||
    !num(p.lng) ||
    !num(p.distancia_m) ||
    !num(p.seq) ||
    typeof p.estado !== "string" ||
    !ESTADOS.includes(p.estado as EstadoApartado) ||
    typeof p.ultimo_ping_em !== "string" ||
    Number.isNaN(Date.parse(p.ultimo_ping_em))
  ) {
    return null;
  }
  return {
    apartado_id: p.apartado_id,
    lat: p.lat,
    lng: p.lng,
    distancia_m: p.distancia_m,
    estado: p.estado as EstadoApartado,
    seq: p.seq,
    ultimo_ping_em: p.ultimo_ping_em,
  };
}

/**
 * Broadcast pode chegar fora de ordem depois de uma queda: fica a de maior `seq`
 * do apartado e, no mesmo `seq`, a do ping mais recente.
 */
export function posicaoMaisNova(
  atual: PosicaoApartado | undefined,
  nova: PosicaoApartado,
): boolean {
  if (!atual) return true;
  if (nova.seq !== atual.seq) return nova.seq > atual.seq;
  return Date.parse(nova.ultimo_ping_em) > Date.parse(atual.ultimo_ping_em);
}

/**
 * Evento `reconexao(segundos_offline)` (spec §9): mede só quedas com o app na
 * frente. Sair para o fundo é saída de propósito e não conta.
 */
export function criarMedidorQueda() {
  let caiuEm: number | null = null;
  return {
    caiu(agoraMs: number) {
      caiuEm ??= agoraMs;
    },
    /** Saiu de propósito (fundo, logout): esquece a queda em aberto. */
    esquecer() {
      caiuEm = null;
    },
    /** Assinou de novo: devolve os segundos fora, ou null se não houve queda. */
    voltou(agoraMs: number): number | null {
      if (caiuEm === null) return null;
      const s = Math.max(0, Math.round((agoraMs - caiuEm) / 1000));
      caiuEm = null;
      return s;
    },
  };
}
