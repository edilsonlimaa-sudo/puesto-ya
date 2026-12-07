// Regras puras da verificação no app (spec V1–V7, "Estados da revisão", C4, C6; D-080, D-081).
// O servidor é quem trava (`nao_aprovado`); aqui só se decide o que desenhar e para onde ir.
import type {
  MotivoRejeicao,
  Papel,
  Peca,
  Verificacao,
  VerificacaoEstado,
} from "@/api/tipos";
import { t } from "@/textos/es";

import type { Rota } from "./rotas";

/** Uma rejeição = uma verificação numa tentativa (a V7 aparece uma vez por rejeição). */
export function chaveV7(v: Pick<Verificacao, "id" | "tentativa">): string {
  return `${v.id}:${v.tentativa}`;
}

// ── Peças e telas ────────────────────────────────────────────────────────────
/** Peças da conta, na ordem das telas: passageiro 3, chofer 5 (spec V). */
export function pecasConta(papel: Papel): Peca[] {
  return papel === "chofer"
    ? ["cedula", "selfie", "licencia", "carro", "perfil"]
    : ["cedula", "selfie", "perfil"];
}

export const ROTA_DA_PECA: Record<Peca, Rota> = {
  cedula: "/verifica/cedula",
  selfie: "/verifica/selfie",
  licencia: "/verifica/licencia",
  carro: "/verifica/carro",
  perfil: "/verifica/perfil",
};

/** Motivo da V7 → peça a refazer ("datos" volta à C3, sem foto). */
export const PECA_DO_MOTIVO: Record<MotivoRejeicao, Peca | null> = {
  cedula: "cedula",
  selfie: "selfie",
  datos: null,
  licencia: "licencia",
  placa: "carro",
  perfil: "perfil",
};

/** "Foto 2 de 5": posição da peça entre as da conta (1-based). */
export function indicadorFoto(
  papel: Papel,
  peca: Peca,
): { n: number; total: number } {
  const todas = pecasConta(papel);
  return { n: todas.indexOf(peca) + 1, total: todas.length };
}

/** Primeira peça ainda sem foto no celular, na ordem das telas; null = todas prontas. */
export function proximaPeca(
  pedidas: Peca[],
  prontas: Iterable<Peca>,
): Peca | null {
  const tem = new Set(prontas);
  return pedidas.find((p) => !tem.has(p)) ?? null;
}

/**
 * [Enviar de nuevo] da V7: só os passos dos motivos, na ordem C3 → V2 → … → V6 (spec V7).
 * O último passo da lista é o que mostra [Enviar].
 */
export function passosDoReenvio(
  motivos: MotivoRejeicao[],
  papel: Papel,
): Rota[] {
  const passos: Rota[] = motivos.includes("datos") ? ["/datos"] : [];
  const pecas = new Set(
    motivos.map((m) => PECA_DO_MOTIVO[m]).filter((p): p is Peca => !!p),
  );
  for (const p of pecasConta(papel))
    if (pecas.has(p)) passos.push(ROTA_DA_PECA[p]);
  return passos;
}

// ── Estados da revisão (P1 e CH1) ────────────────────────────────────────────
export const PROMESSA_MS = 24 * 3600 * 1000; // spec §5.2: menos de 24 h

export type FaixaVerificacao =
  "en_revision" | "demorada" | "rechazada" | "bloqueada";

/** Faixa no topo da P1/CH1; null = sem faixa (aprovada, ou verificação ainda desligada). */
export function faixaVerificacao(
  v: VerificacaoEstado,
  agoraMs: number,
): FaixaVerificacao | null {
  if (!v.obrigatoria) return null;
  switch (v.estado) {
    case "en_revision": {
      const enviado = v.conta?.enviado_em
        ? Date.parse(v.conta.enviado_em)
        : NaN;
      return agoraMs - enviado > PROMESSA_MS ? "demorada" : "en_revision";
    }
    case "rechazada":
      return "rechazada";
    case "bloqueada":
      return "bloqueada";
    default:
      return null;
  }
}

/** Pode apartar / sair a rodar (o servidor confere de novo). */
export function contaLiberada(v: VerificacaoEstado): boolean {
  return !v.obrigatoria || v.estado === "aprobada";
}

export type BotaoDialogo =
  "entendido" | "verQue" | "ahoraNo" | "escribirWhatsapp";

/** Diálogo quando o servidor responde `nao_aprovado` (ou o app já sabe que travaria). */
export function dialogoNaoAprovado(
  v: Pick<VerificacaoEstado, "estado">,
  acao: "apartar" | "rodar",
): { texto: string; botoes: BotaoDialogo[] } {
  const d = t.verificacao.dialogo;
  if (v.estado === "rechazada")
    return { texto: d.rechazada, botoes: ["verQue", "ahoraNo"] };
  if (v.estado === "bloqueada")
    return { texto: d.bloqueada, botoes: ["escribirWhatsapp"] };
  return {
    texto: acao === "apartar" ? d.apartarEnRevision : d.rodarEnRevision,
    botoes: ["entendido"],
  };
}

// ── Trocas de carro e de foto (C4, C6) ───────────────────────────────────────
export type EstadoTroca = "nenhuma" | "rascunho" | "em_revisao" | "recusada";

/** A troca aberta (v.carro ou v.perfil do estado_atual). */
export function estadoTroca(v: Verificacao | null): EstadoTroca {
  if (!v) return "nenhuma";
  if (v.estado === "en_revision") return "em_revisao";
  if (v.estado === "rechazada") return "recusada";
  if (v.estado === "rascunho") return "rascunho";
  return "nenhuma";
}

/** Texto do primeiro motivo de uma troca recusada ("No aprobamos tu carro nuevo: …"). */
export function motivoTexto(v: Verificacao | null): string | null {
  const m = v?.motivos[0];
  return m ? t.verificacao.motivos[m] : null;
}
