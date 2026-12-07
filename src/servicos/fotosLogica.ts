// Regras puras das fotos da verificação (spec V, §5.2). Testadas sem câmera nem rede.
import type { Peca } from "@/api/tipos";

/** spec §5.2: lado maior ~1600 px, JPEG ~80% (~300–500 KB cada, cabe em 3G). */
export const LADO_MAIOR_PX = 1600;
export const QUALIDADE_JPEG = 0.8;
export const BUCKET = "verificacao";

/** Redução que mantém a proporção; null = a foto já cabe. */
export function reducao(
  largura: number,
  altura: number,
  max = LADO_MAIOR_PX,
): { width: number } | { height: number } | null {
  if (Math.max(largura, altura) <= max) return null;
  return largura >= altura ? { width: max } : { height: max };
}

/** {usuario}/{verificacao}/{peca}.jpg (a policy do bucket só aceita este formato). */
export function caminhoNoBucket(pasta: string, peca: Peca): string {
  return `${pasta}/${peca}.jpg`;
}

export type PlanoEnvio =
  | { tipo: "subir"; pecas: Peca[] }
  /** Peças que o servidor pede e o celular não tem: volta para a primeira. */
  | { tipo: "faltamNoCelular"; pecas: Peca[] };

/** O que subir no [Enviar]: as que o servidor ainda não tem, todas tiradas no celular. */
export function planoEnvio(
  faltandoNoServidor: Peca[],
  noCelular: Iterable<Peca>,
): PlanoEnvio {
  const tem = new Set(noCelular);
  const faltam = faltandoNoServidor.filter((p) => !tem.has(p));
  return faltam.length > 0
    ? { tipo: "faltamNoCelular", pecas: faltam }
    : { tipo: "subir", pecas: faltandoNoServidor };
}

/** Erro do Storage/fetch → o estado da V6. */
export function tipoFalhaEnvio(erro: unknown): "semSinal" | "erroServidor" {
  const msg =
    erro instanceof Error
      ? erro.message
      : typeof erro === "object" && erro && "message" in erro
        ? String((erro as { message: unknown }).message)
        : String(erro);
  return /network|fetch|timeout|abort|sin señal/i.test(msg)
    ? "semSinal"
    : "erroServidor";
}
