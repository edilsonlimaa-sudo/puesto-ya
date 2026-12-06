// Avisos que a CH3 também pergunta ou mostra por escrito (spec CH3; D-048, D-053).
// A9 e A10 vêm da caixa de avisos (o estado_atual não traz apartado fechado).
import type { EnvelopeAviso, SessaoEstado } from "@/api/tipos";
import { vencido } from "@/estado/avisos";

/** "Todavía somos pocos…": 30 min sem nenhum pedido no turno (D-053; spec §6.3). */
export const POCOS_MS = 30 * 60 * 1000;

/**
 * O aviso mais velho deste tipo ainda válido e não respondido aqui. `respondidos` é
 * por `aviso_id`: o A9 pode voltar na mesma sessão (1 vez por parada).
 */
export function avisoAberto(
  porEntidade: Record<string, EnvelopeAviso>,
  tipo: string,
  respondidos: Record<string, true>,
  agoraServidorMs: number,
): EnvelopeAviso | null {
  return (
    Object.values(porEntidade)
      .filter(
        (e) =>
          e.tipo === tipo &&
          !respondidos[e.aviso_id] &&
          !vencido(e, agoraServidorMs),
      )
      .sort((x, y) => Date.parse(x.enviado_em) - Date.parse(y.enviado_em))[0] ??
    null
  );
}

/** A10 "Se cerró el apartado de María. ¿Se montó María?" */
export function a10Pendente(
  porEntidade: Record<string, EnvelopeAviso>,
  respondidos: Record<string, true>,
  agoraServidorMs: number,
): { avisoId: string; apartadoId: string; nome: string | null } | null {
  const a = avisoAberto(porEntidade, "A10", respondidos, agoraServidorMs);
  if (!a) return null;
  return {
    avisoId: a.aviso_id,
    apartadoId: a.entidade_id,
    nome: typeof a.dados.nome === "string" ? a.dados.nome : null,
  };
}

/** A9 "¿Sigues rodando?": o motivo vai de volta no [Sí] e no [Dejar de rodar]. */
export function a9Pendente(
  porEntidade: Record<string, EnvelopeAviso>,
  respondidos: Record<string, true>,
  agoraServidorMs: number,
): {
  avisoId: string;
  entidadeId: string;
  motivo?: "silencios" | "parado";
} | null {
  const a = avisoAberto(porEntidade, "A9", respondidos, agoraServidorMs);
  if (!a) return null;
  const m = a.dados.motivo;
  return {
    avisoId: a.aviso_id,
    entidadeId: a.entidade_id,
    motivo: m === "silencios" || m === "parado" ? m : undefined,
  };
}

/**
 * Faixa "Todavía somos pocos por aquí…": nenhum pedido no turno depois de 30 min.
 * Some no primeiro pedido e não volta no mesmo turno (1 vez por turno).
 */
export function mostrarPocos(
  s: Pick<SessaoEstado, "iniciou_em" | "pedidos_recebidos">,
  agoraServidorMs: number,
): boolean {
  return (
    s.pedidos_recebidos === 0 &&
    agoraServidorMs - Date.parse(s.iniciou_em) >= POCOS_MS
  );
}
