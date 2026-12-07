// Regras puras do que a P1, a CH1 e a V7 mostram depois do envio (spec "Estados da revisão",
// V7; D-080). Qual faixa vale vem de faixaVerificacao (@/estado/verificacao).
import type {
  MotivoRejeicao,
  Verificacao,
  VerificacaoEstado,
} from "@/api/tipos";
import type { FaixaVerificacao } from "@/estado/verificacao";
import { t } from "@/textos/es";

/** A faixa da revisão só aparece no topo da P1 e da CH1. */
export const ROTAS_COM_FAIXA = ["/destino", "/letrero"] as const;

export function mostraFaixa(caminho: string): boolean {
  return (ROTAS_COM_FAIXA as readonly string[]).includes(caminho);
}

export type AcaoFaixa = "escribenos" | "verQue" | "whatsapp";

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
