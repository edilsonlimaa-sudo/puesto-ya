// Lógica pura da E1 · Estrellas (spec E1; D-045, D-047, D-083). Cartão baixo no rodapé da P1,
// uma vez por viagem, nunca por push. Tocar uma estrela já envia.
import type { RespostaAvaliar, Resposta } from "@/api/tipos";

export type Nota = 1 | 2 | 3 | 4 | 5;

export type FaseE1 =
  /** estrelas vazias; some sozinho em 20 s */
  | "aberto"
  /** esperando o `avaliar` */
  | "enviando"
  /** 3–5 ★: "¡Gracias!", some em 2 s */
  | "gracias"
  /** 1–2 ★: "¡Gracias! ¿Pasó algo? Puedes reportarlo." + [Reportar], some em 8 s */
  | "graciasReportar"
  /** a estrela não enviou: "Sin señal. Intenta otra vez." (as estrelas continuam) */
  | "semSinal"
  /** o servidor falhou: "Algo falló de nuestro lado…" (as estrelas continuam) */
  | "erro"
  /** fora da tela */
  | "fechado";

/** Quanto cada fase fica antes de o cartão sumir sozinho; null = não some sozinho. */
export function duracaoMs(f: FaseE1): number | null {
  switch (f) {
    case "aberto":
    case "semSinal":
    case "erro":
      return 20_000;
    case "gracias":
      return 2_000;
    case "graciasReportar":
      return 8_000;
    default:
      return null;
  }
}

/** 1–2 estrelas oferecem Reportar (D-047: nota baixa não faz nada automático). */
export function oferecerReportar(nota: Nota): boolean {
  return nota <= 2;
}

/**
 * Depois do `avaliar`:
 * - ok (inclusive `ja_avaliado`: repetir não grava, a tela agradece igual) → agradece;
 * - `estado_mudou` (não subiu, "No me he subido" ou passou de 24 h) ou `invalido` →
 *   o cartão some sem mensagem (nada que ela possa corrigir);
 * - outro erro → "Algo falló…" e as estrelas continuam (sem fila, D-053). Sem rede, quem
 *   chama mostra "Sin señal. Intenta otra vez." (o rpc lança ErroSemSinal).
 */
export function depoisDeAvaliar(
  nota: Nota,
  r: Resposta<RespostaAvaliar>,
): FaseE1 {
  if (r.ok) return oferecerReportar(nota) ? "graciasReportar" : "gracias";
  if (r.erro === "estado_mudou" || r.erro === "invalido") return "fechado";
  return "erro";
}

/** Sumiu sem nota (✕, 20 s, ou tocou em outra coisa da P1) → `estrelas_puladas`. */
export function contaComoPulada(f: FaseE1): boolean {
  return f === "aberto" || f === "semSinal" || f === "erro";
}

/** Tocar em outra coisa da P1 fecha o cartão (menos enquanto a nota está indo). */
export function fechaAoTocarFora(f: FaseE1): boolean {
  return f !== "enviando" && f !== "fechado";
}
