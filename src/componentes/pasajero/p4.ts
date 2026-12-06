// Lógica pura da P4 · Preguntando a José (spec P4; D-028, D-029, D-055, D-058).
// O resultado de um pedido que fechou sem Sí vem do aviso B3a/B3b do pedido
// (dados.motivo); o estado_atual já não traz o pedido fechado.
import type { EnvelopeAviso, PedidoPassageiro, Resposta } from "@/api/tipos";

export type MotivoFim = "noPasa" | "noRespondio" | "semPuestos" | "dejoDeRodar";

const POR_MOTIVO: Record<string, MotivoFim> = {
  recusado: "noPasa",
  sem_resposta: "noRespondio",
  sem_recibo: "noRespondio",
  sem_puestos: "semPuestos",
  chofer_saiu: "dejoDeRodar",
};

/**
 * Por que o pedido fechou, pelo aviso dele. Sem aviso (Realtime e push perdidos),
 * "no respondió": é o que a passageira viu, nenhuma resposta.
 */
export function motivoFim(
  pedidoId: string,
  aviso: EnvelopeAviso | undefined,
): MotivoFim {
  if (!aviso || aviso.entidade_id !== pedidoId) return "noRespondio";
  if (aviso.tipo !== "B3a" && aviso.tipo !== "B3b") return "noRespondio";
  const m = aviso.dados.motivo;
  if (typeof m === "string" && POR_MOTIVO[m]) return POR_MOTIVO[m];
  return aviso.tipo === "B3a" ? "noPasa" : "noRespondio";
}

export type FaseP4 =
  | { fase: "esperando"; pedido: PedidoPassageiro }
  | { fase: "resultado"; pedido: PedidoPassageiro; motivo: MotivoFim }
  | { fase: "nenhum" };

/**
 * - pedido aberto no servidor → esperando;
 * - já vimos um pedido aqui e ele fechou (sem virar apartado) → resultado;
 * - nada → nenhum (a tela volta à P3).
 */
export function faseP4(a: {
  aberto: PedidoPassageiro | null;
  ultimo: PedidoPassageiro | null;
  aviso: EnvelopeAviso | undefined;
}): FaseP4 {
  if (a.aberto) return { fase: "esperando", pedido: a.aberto };
  if (a.ultimo)
    return {
      fase: "resultado",
      pedido: a.ultimo,
      motivo: motivoFim(a.ultimo.id, a.aviso),
    };
  return { fase: "nenhum" };
}

/** Pedido do estado_atual, se for da passageira e estiver aberto (criado/entregue). */
export function pedidoAberto(p: unknown): PedidoPassageiro | null {
  const x = p as PedidoPassageiro | null;
  if (!x || typeof x !== "object" || !("busca_id" in x)) return null;
  return x.estado === "criado" || x.estado === "entregue" ? x : null;
}

export type FalhaProximo = "limite" | "indisponivel" | "estadoMudou" | "erro";

/** Erros do `apartar` no [Sí, apartar]: limite e carro sumido voltam à P3 (spec P4). */
export function falhaProximo(r: Resposta<unknown>): FalhaProximo | null {
  if (r.ok) return null;
  switch (r.erro) {
    case "limite":
      return "limite";
    case "indisponivel":
    case "muito_perto": // chegou perto demais entre a oferta e o toque: a lista mostra
      return "indisponivel";
    case "estado_mudou":
      return "estadoMudou";
    default:
      return "erro";
  }
}
