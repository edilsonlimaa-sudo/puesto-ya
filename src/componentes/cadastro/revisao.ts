// Regras puras do que a P1, a CH1 e a V7 mostram depois do envio (spec "Estados da revisão",
// V7; D-080). Qual faixa vale vem de faixaVerificacao (@/estado/verificacao).
import type {
  EstadoAtual,
  MotivoRejeicao,
  Verificacao,
  VerificacaoEstado,
} from "@/api/tipos";
import { type FaixaVerificacao, faixaVerificacao } from "@/estado/verificacao";
import { t } from "@/textos/es";

import { trocaCarro } from "./conta";

/** A faixa da revisão só aparece no topo da P1 e da CH1. */
export const ROTAS_COM_FAIXA = ["/destino", "/letrero"] as const;

export function mostraFaixa(caminho: string): boolean {
  return (ROTAS_COM_FAIXA as readonly string[]).includes(caminho);
}

export type AcaoFaixa = "escribenos" | "verQue" | "whatsapp" | "fotoCarro";

export function conteudoFaixa(f: FaixaVerificacao): {
  texto: string;
  acao: { tipo: AcaoFaixa; rotulo: string } | null;
} {
  const tf = t.verificacao.faixa;
  switch (f) {
    case "en_revision":
      return { texto: tf.enRevision, acao: null };
    case "demorada":
      return {
        texto: tf.demorada,
        acao: { tipo: "escribenos", rotulo: tf.escribenos },
      };
    case "rechazada":
      return {
        texto: tf.rechazada,
        acao: { tipo: "verQue", rotulo: tf.verQue },
      };
    case "bloqueada":
      return {
        texto: tf.bloqueada,
        acao: { tipo: "whatsapp", rotulo: tf.escribirWhatsapp },
      };
  }
}

export interface FaixaTopo {
  texto: string;
  /** Segunda linha, menor ("Mientras revisamos, sigues con tu carro anterior."). */
  apoio: string | null;
  acao: { tipo: AcaoFaixa; rotulo: string } | null;
  /** Fundo de aviso (algo a fazer) em vez do informativo. */
  alerta: boolean;
}

/**
 * A faixa no topo da P1/CH1: primeiro a da verificação da conta; sem ela, na CH1, a da troca
 * de carro (spec C4: "Carro nuevo en revisión…" ou "No aprobamos tu carro nuevo…").
 */
export function faixaDoTopo(
  e: Pick<EstadoAtual, "verificacao" | "usuario">,
  caminho: string,
  agoraMs: number,
): FaixaTopo | null {
  if (!mostraFaixa(caminho)) return null;
  const f = faixaVerificacao(e.verificacao, agoraMs);
  if (f) {
    const c = conteudoFaixa(f);
    return {
      ...c,
      apoio: null,
      alerta: f === "rechazada" || f === "bloqueada",
    };
  }
  if (caminho !== "/letrero" || e.usuario.papel !== "chofer") return null;
  const troca = trocaCarro(e.verificacao);
  if (!troca) return null;
  return troca.tipo === "em_revisao"
    ? { texto: troca.texto, apoio: troca.apoio, acao: null, alerta: false }
    : {
        texto: troca.texto,
        apoio: null,
        acao: { tipo: "fotoCarro", rotulo: t.verificacao.tomarOtraFoto },
        alerta: true,
      };
}

// ── V7 ───────────────────────────────────────────────────────────────────────
/** Motivos na ordem dos passos (C3 → V2 → … → V6), para a lista da V7. */
const ORDEM: MotivoRejeicao[] = [
  "datos",
  "cedula",
  "selfie",
  "licencia",
  "placa",
  "perfil",
];

export function motivosEmOrdem(motivos: MotivoRejeicao[]): MotivoRejeicao[] {
  return ORDEM.filter((m) => motivos.includes(m));
}

export type EstadoV7 =
  /** "Falta algo…" + motivos + [Enviar de nuevo] (também com o reenvio já aberto) */
  | { tipo: "rechazada"; conta: Verificacao; motivos: MotivoRejeicao[] }
  /** 3ª rejeição: só "No pudimos aprobar tus datos. Escríbenos." + WhatsApp */
  | { tipo: "bloqueada" }
  /** Nada a mostrar (aprovada, em revisão, sem enviar): a tela do estado */
  | { tipo: "nada" };

export function estadoV7(
  v: Pick<VerificacaoEstado, "estado" | "conta">,
): EstadoV7 {
  if (v.estado === "bloqueada") return { tipo: "bloqueada" };
  const c = v.conta;
  if (v.estado !== "rechazada" || !c || c.motivos.length === 0)
    return { tipo: "nada" };
  return { tipo: "rechazada", conta: c, motivos: motivosEmOrdem(c.motivos) };
}

/**
 * A rejeição que a V7 marca como vista (spec §1.4 item 5: depois, só a faixa). Com o reenvio
 * já aberto (rascunho da tentativa seguinte) não marca nada: a chave id:tentativa seria a da
 * próxima rejeição, que tem de abrir a V7 sozinha.
 */
export function rejeicaoVista(e: EstadoV7): Verificacao | null {
  return e.tipo === "rechazada" && e.conta.estado === "rechazada"
    ? e.conta
    : null;
}
