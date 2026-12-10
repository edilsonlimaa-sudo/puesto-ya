// Regras puras da CH2 dentro do app (spec CH2; D-028, D-052, D-053).
import type { EstadoAtual, PedidoChofer } from "@/api/tipos";
import type { Enquadramento, Margem, MarcadorMapa } from "@/servicos/mapa";
import { RITMO_CHOFER_MS } from "@/servicos/mapaCamera";
import { confianca } from "@/textos/es/confianca";

/** Toques ignorados logo que a CH2 abre: os botões caem onde estavam os assentos. */
export const TRAVA_TOQUE_MS = 800;
/**
 * Folga do servidor depois da barra (`pedido_folga_s`, D-096): prazo = recibo + 60 + 5 s.
 * A barra em si sai do `expira_em` (recibo → expira − folga), então acompanha o
 * `pedido_resposta_s` do trayecto sem o app saber o valor.
 */
export const FOLGA_MS = 5_000;
/** Mensagens da CH2 depois da resposta ("Listo…", "Cancelaron el pedido.") */
export const MENSAGEM_MS = 2_000;

/** O pedido aberto do chofer no estado_atual (criado ou entregue). */
export function pedidoAberto(
  e: Pick<EstadoAtual, "pedido"> | undefined,
): PedidoChofer | null {
  const p = e?.pedido;
  if (!p || !("repostado" in p)) return null;
  return p.estado === "criado" || p.estado === "entregue" ? p : null;
}

type Prazo = Pick<PedidoChofer, "expira_em" | "recibo_em">;

/**
 * Fração da barra (1 = cheia). Vai do recibo até a folga antes do prazo do servidor.
 * Sem recibo o `expira_em` ainda é o prazo do recibo (5 s), não o da resposta: barra cheia.
 */
export function fracaoBarra(p: Prazo, agoraMs: number): number {
  if (!p.recibo_em) return 1;
  const inicio = Date.parse(p.recibo_em);
  const fim = Date.parse(p.expira_em) - FOLGA_MS;
  if (!(fim > inicio)) return 0;
  return Math.max(0, Math.min(1, (fim - agoraMs) / (fim - inicio)));
}

/** Sem recibo quem decide é o servidor (sem_recibo conta como silêncio, sem faixa). */
export function venceu(p: Prazo, agoraMs: number): boolean {
  return !!p.recibo_em && agoraMs >= Date.parse(p.expira_em);
}

export function podeTocar(abertoEmMs: number, agoraMs: number): boolean {
  return agoraMs - abertoEmMs >= TRAVA_TOQUE_MS;
}

export type FimPedido =
  /** Sí aceito: "Listo. María te espera en …" */
  | {
      tipo: "listo";
      nome: string | null;
      esquina: string | null;
      referencia: string | null;
    }
  | { tipo: "cancelado" }
  | { tipo: "semPuestos" }
  | { tipo: "vencidoResposta" }
  | { tipo: "semSinal" }
  | { tipo: "erro" }
  /** some sem mensagem (No, ou o pedido saiu do estado por outro motivo) */
  | { tipo: "some" }
  /** tempo acabou: some e a CH3 mostra "Se te pasó un pedido." */
  | { tipo: "perdido" };

/** O pedido sumiu do estado sem resposta daqui: o que o último aviso dele diz. */
export function fimSemResposta(
  tipoAviso: string | undefined,
  p: Prazo,
  agoraMs: number,
): FimPedido {
  if (tipoAviso === "A4") return { tipo: "cancelado" };
  if (!p.recibo_em) return { tipo: "some" };
  if (tipoAviso === "A3" || venceu(p, agoraMs)) return { tipo: "perdido" };
  return { tipo: "some" };
}

/** Mensagem que fica 2 s na CH2; null = fecha na hora. */
export function temMensagem(f: FimPedido): boolean {
  return f.tipo !== "some" && f.tipo !== "perdido";
}

/**
 * Linha pequena da CH2 (D-083): "12 viajes en Puesto Ya" (o servidor só manda com 3+)
 * ou "Cuenta nueva" (menos de 3). Servidor velho: nada. A voz não lê.
 */
export function contadorPassageira(
  p: Pick<PedidoChofer, "viagens" | "cuenta_nueva">,
): string | null {
  if (typeof p.viagens === "number" && p.viagens >= 3)
    return confianca.viajes(p.viagens);
  if (p.cuenta_nueva) return confianca.cuentaNueva;
  return null;
}

/** O mapa da CH2 (D-087) não chega mais perto que isto, mesmo com o carro na esquina. */
export const ZOOM_MAX_CH2 = 17;

/**
 * O mapa da CH2 (D-087): o carro dele e o pino "Aquí" na esquina do pedido (a da
 * busca, nunca o GPS dela), enquadrados na área livre. Sem posição do carro ou sem
 * esquina, null: a CH2 fica só com texto.
 */
export function mapaDoPedido(
  carro: { lat: number; lng: number } | null,
  p: Pick<PedidoChofer, "lat" | "lng">,
  rotuloPino: string,
  margem: Margem,
): { marcadores: MarcadorMapa[]; enquadrar: Enquadramento } | null {
  if (!carro || typeof p.lat !== "number" || typeof p.lng !== "number")
    return null;
  const esquina = { lat: p.lat, lng: p.lng };
  return {
    marcadores: [
      { id: "carro", coord: carro, tipo: "carro" },
      { id: "esquina", coord: esquina, tipo: "voce", rotulo: rotuloPino },
    ],
    // D-097: decide em segundos; o mapa não aproxima durante o pedido, só afasta
    enquadrar: {
      ids: ["carro", "esquina"],
      margem,
      zoomMax: ZOOM_MAX_CH2,
      soAfastar: true,
      ritmoMs: RITMO_CHOFER_MS,
    },
  };
}
