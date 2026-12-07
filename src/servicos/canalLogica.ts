// Regras puras do canal privado (PY-110; arq §6.2, §6.3). Sem React Native nem
// cliente Supabase: realtime.ts liga isto ao AppState e à sessão; o Jest testa aqui.
import type {
  EstadoApartado,
  PosicaoApartado,
  PosicaoEmbarque,
} from "@/api/tipos";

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

/** Evento `embarque` (D-077): a posição dela ou `parou` ([Dejar de compartir]). */
export function lerEmbarque(x: unknown): PosicaoEmbarque | null {
  if (!x || typeof x !== "object") return null;
  const p = x as Record<string, unknown>;
  if (
    typeof p.apartado_id !== "string" ||
    typeof p.em !== "string" ||
    Number.isNaN(Date.parse(p.em))
  )
    return null;
  if (p.parou === true)
    return {
      apartado_id: p.apartado_id,
      lat: null,
      lng: null,
      precisao_m: null,
      parou: true,
      em: p.em,
    };
  if (!num(p.lat) || !num(p.lng)) return null;
  return {
    apartado_id: p.apartado_id,
    lat: p.lat,
    lng: p.lng,
    precisao_m: num(p.precisao_m) ? p.precisao_m : null,
    parou: false,
    em: p.em,
  };
}

/**
 * Junta o evento novo ao que o chofer já tinha: fora de ordem, fica o mais novo; o
 * `parou` mantém a última posição ("Última ubicación").
 */
export function juntarEmbarque(
  atual: PosicaoEmbarque | undefined,
  nova: PosicaoEmbarque,
): PosicaoEmbarque {
  if (atual && Date.parse(nova.em) < Date.parse(atual.em)) return atual;
  if (nova.parou && atual) return { ...atual, parou: true, em: nova.em };
  return nova;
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
