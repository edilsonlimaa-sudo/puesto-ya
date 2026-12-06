// Regras puras dos assentos da CH3 (spec CH3; arq §9.6 Deshacer de 5 s; D-051, D-053).
import type { SessaoEstado } from "@/api/tipos";

export type TipoAssento = "ocupado" | "apartado" | "livre";
export type MovAssento = "montou" | "baixou";
type Contagem = Pick<SessaoEstado, "livres" | "ocupados" | "apartados_n">;

/** Tempo que o toque espera antes de ir ao servidor (spec §7: Deshacer do assento). */
export const DESHACER_MS = 5000;

/**
 * Os assentos na ordem da tela: ocupados, apartados, livres. `delta` é o toque ainda
 * não enviado (+1 = alguém se montou): a tela já mostra o assento mudado.
 */
export function listaAssentos(c: Contagem, delta = 0): TipoAssento[] {
  const d = limitarDelta(c, delta);
  return [
    ...Array<TipoAssento>(c.ocupados + d).fill("ocupado"),
    ...Array<TipoAssento>(c.apartados_n).fill("apartado"),
    ...Array<TipoAssento>(c.livres - d).fill("livre"),
  ];
}

/** Livres que a tela mostra com o toque pendente. */
export function livresNaTela(c: Contagem, delta = 0): number {
  return c.livres - limitarDelta(c, delta);
}

/** O delta nunca passa do que o servidor tem (não monta mais que os livres). */
export function limitarDelta(c: Contagem, delta: number): number {
  return Math.max(-c.ocupados, Math.min(c.livres, delta));
}

/** Libre → montou; Ocupado → baixou. Apartado é outra ação (PY-117). */
export function movDoToque(t: TipoAssento): MovAssento | null {
  if (t === "livre") return "montou";
  if (t === "ocupado") return "baixou";
  return null;
}

export function somarMov(c: Contagem, delta: number, mov: MovAssento): number {
  return limitarDelta(c, delta + (mov === "montou" ? 1 : -1));
}

/** O que mandar ao servidor quando o Deshacer vence: n vezes o mesmo mov. */
export function movsDoDelta(
  delta: number,
): { mov: MovAssento; n: number } | null {
  if (delta === 0) return null;
  return { mov: delta > 0 ? "montou" : "baixou", n: Math.abs(delta) };
}

/**
 * Fileiras do carro: a da frente é "Tú" + o assento do lado; atrás, de 3 em 3.
 * `null` = o vão entre o chofer e o carona.
 */
export function fileiras<T>(assentos: T[]): (T | "tu" | null)[][] {
  const [frente, ...resto] = assentos;
  const linhas: (T | "tu" | null)[][] = [
    ["tu", null, frente === undefined ? null : frente],
  ];
  for (let i = 0; i < resto.length; i += 3) linhas.push(resto.slice(i, i + 3));
  return linhas;
}

/**
 * Mantém cada assento no lugar: o servidor só tem contagens, então a tela guarda a
 * última ordem e só troca as posições que precisam mudar (o quadrado tocado é o que muda).
 */
export function reconciliar(
  anterior: TipoAssento[],
  c: Contagem,
  delta = 0,
): TipoAssento[] {
  const alvo = listaAssentos(c, delta);
  const cota: Record<TipoAssento, number> = {
    ocupado: 0,
    apartado: 0,
    livre: 0,
  };
  for (const t of alvo) cota[t]++;
  const res: (TipoAssento | null)[] = alvo.map((_, i) => {
    const t = anterior[i];
    if (t !== undefined && cota[t] > 0) {
      cota[t]--;
      return t;
    }
    return null;
  });
  const sobra = (["ocupado", "apartado", "livre"] as const).flatMap((t) =>
    Array<TipoAssento>(cota[t]).fill(t),
  );
  return res.map((t) => t ?? (sobra.shift() as TipoAssento));
}
