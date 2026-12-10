// Regras puras das telas de trayecto do chofer (CH1, CH1a, CH1b, CH3, C6; PY-351/PY-352).
// Sem React Native: as telas e o Jest usam daqui. Quem decide de verdade é o servidor;
// aqui só o que a tela já sabe sem rede (tamanho, pontas iguais, carro andando).
import type { CampoTrayecto } from "@/api/resposta";
import { normalizarTexto } from "@/api/trayectos";

/** spec CH1a: pontas ≤ 30, "Pasa por" ≤ 60 (o servidor confere o mesmo). */
export const MAX_PONTA_TRAYECTO = 30;
export const MAX_PASA_POR = 60;
/** D-094: até 3 trayectos por chofer. */
export const MAX_TRAYECTOS = 3;
/** Parâmetro `velocidade_parado_kmh` quando o config ainda não chegou (spec §5.1). */
export const PARADO_KMH_PADRAO = 5;

export type ErroLocalCH1a =
  { tipo: "longa"; campo: CampoTrayecto } | { tipo: "iguais" };

/**
 * O que a CH1a já mostra enquanto ele escreve: ponta comprida, "Pasa por" comprido e
 * pontas iguais (sem acento nem maiúscula, como o `interno.normalizar`). null = ok.
 */
export function erroLocalCH1a(
  a: string,
  b: string,
  pasa: string,
): ErroLocalCH1a | null {
  if (a.trim().length > MAX_PONTA_TRAYECTO)
    return { tipo: "longa", campo: "ponta_a" };
  if (b.trim().length > MAX_PONTA_TRAYECTO)
    return { tipo: "longa", campo: "ponta_b" };
  if (pasa.trim().length > MAX_PASA_POR)
    return { tipo: "longa", campo: "pasa_por" };
  if (a.trim() && b.trim() && normalizarTexto(a) === normalizarTexto(b))
    return { tipo: "iguais" };
  return null;
}

/** [Seguir] da CH1a: as duas pontas escritas e nada errado. */
export function podeSeguirCH1a(a: string, b: string, pasa: string): boolean {
  return a.trim() !== "" && b.trim() !== "" && !erroLocalCH1a(a, b, pasa);
}

/**
 * Andando pela leitura do GPS: true/false; null quando o GPS não diz a velocidade
 * (a web sem simulação). Com null a tela deixa tentar e o servidor decide (`em_movimento`).
 */
export function emMovimento(
  velKmh: number | null | undefined,
  paradoKmh: number = PARADO_KMH_PADRAO,
): boolean | null {
  if (velKmh === null || velKmh === undefined || Number.isNaN(velKmh))
    return null;
  return velKmh >= paradoKmh;
}

/** O que o toque na etiqueta da CH3 faz (spec CH3, tabela; D-094). */
export type ToqueEtiqueta =
  /** "Con el carro parado puedes cambiar de trayecto." */
  | { tipo: "andando" }
  /** "Todavía te espera María. Termina ese puesto antes de cambiar de trayecto." */
  | { tipo: "comApartado"; nome: string | null }
  /** "Solo tienes este trayecto. Para agregar otro, toca Dejar de rodar." */
  | { tipo: "soUm" }
  /** folha "¿Con qué letrero sigues?" com os outros trayectos dele */
  | { tipo: "folha" };

export function toqueEtiqueta(p: {
  andando: boolean | null;
  apartados: { nome: string | null }[];
  /** quantos trayectos dele (visíveis), contando o atual */
  nTrayectos: number;
}): ToqueEtiqueta {
  if (p.andando === true) return { tipo: "andando" };
  if (p.apartados.length > 0)
    return { tipo: "comApartado", nome: p.apartados[0]?.nome ?? null };
  if (p.nTrayectos <= 1) return { tipo: "soUm" };
  return { tipo: "folha" };
}

/** Os outros trayectos dele para a folha da CH3 (sem o atual e sem os ocultos). */
export function outrosTrayectos<T extends { id: string; oculto?: boolean }>(
  lista: T[],
  atualId: string,
): T[] {
  return lista.filter((x) => x.id !== atualId && !x.oculto);
}

/** Os trayectos que aparecem para ele (o oculto pelo fundador some sem aviso, spec CH1). */
export function visiveis<T extends { oculto?: boolean }>(lista: T[]): T[] {
  return lista.filter((x) => !x.oculto);
}
