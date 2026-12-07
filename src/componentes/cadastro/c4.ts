// Regras puras da C4 nova (spec C4; D-080, D-082, D-083): cinco caixas, uma por linha, e para
// onde a tela vai depois do [Guardar] (cadastro → V1; troca de carro → V5 com [Enviar]).
import type { Carro, EstadoAtual } from "@/api/tipos";
import { placaValida, PUESTOS_PADRAO } from "@/estado/cadastro";
import type { Rota } from "@/estado/rotas";
import { t } from "@/textos/es";

export const N_CAIXAS = t.c4.caixas.length;

/** As caixas começam desmarcadas sempre, também em "Cambiar carro" (o RCV é do carro). */
export function caixasVazias(): boolean[] {
  return Array.from({ length: N_CAIXAS }, () => false);
}

export function declaracaoCompleta(caixas: boolean[]): boolean {
  return caixas.length === N_CAIXAS && caixas.every(Boolean);
}

export interface FormC4 {
  modelo: string;
  cor: string;
  placa: string;
  puestos: number;
  caixas: boolean[];
}

/** [Guardar] só com os campos e as cinco caixas. */
export function c4Pronto(f: FormC4): boolean {
  return (
    f.modelo.trim() !== "" &&
    f.cor.trim() !== "" &&
    placaValida(f.placa) &&
    declaracaoCompleta(f.caixas)
  );
}

/**
 * Valores iniciais: o carro novo em revisão, se houver (uma troca por vez: [Cambiar] abre a
 * mesma revisão); senão o carro atual; no cadastro sem carro, vazio com 4 puestos.
 */
export function inicialC4(
  e: Pick<EstadoAtual, "carro" | "verificacao"> | undefined,
): FormC4 {
  const pendente = e?.verificacao.carro_pendente;
  const c: Carro | null = pendente
    ? { ...pendente, puestos: pendente.puestos_total }
    : (e?.carro ?? null);
  return {
    modelo: c?.modelo ?? "",
    cor: c?.cor ?? "",
    placa: c?.placa ?? "",
    puestos: c?.puestos ?? PUESTOS_PADRAO,
    caixas: caixasVazias(),
  };
}

export type DepoisDeGuardar =
  /** volta à tela de onde veio (V1 ou V5 do cadastro, C6/CH1 na edição) */
  | { tipo: "voltar" }
  /** abre a rota no lugar da tela atual */
  | { tipo: "ir"; rota: Rota }
  /** fecha a C4 e abre a rota por cima de quem a abriu (a V5 da troca volta à C6) */
  | { tipo: "sairPara"; rota: Rota };

/**
 * - cadastro, primeira vez (o estado ainda estava na C4): V1;
 * - cadastro, voltando da V1 ou do "Corrígela" da V5: volta para lá;
 * - edição com modelo, cor ou placa novos (em_revisao): V5 da troca com [Enviar], por cima da C6;
 * - edição só de puestos (ou conta ainda sem aprovar): volta à C6/CH1.
 */
export function depoisDeGuardar(a: {
  editar: boolean;
  primeiraVez: boolean;
  emRevisao: boolean;
  podeVoltar: boolean;
}): DepoisDeGuardar {
  if (a.editar) {
    if (a.emRevisao)
      return a.podeVoltar
        ? { tipo: "sairPara", rota: "/verifica/carro" }
        : { tipo: "ir", rota: "/verifica/carro" };
    return a.podeVoltar ? { tipo: "voltar" } : { tipo: "ir", rota: "/cuenta" };
  }
  if (a.primeiraVez || !a.podeVoltar) return { tipo: "ir", rota: "/verifica" };
  return { tipo: "voltar" };
}
