// Sinais de confiança do chofer para a passageira (D-047, D-083; spec P3, P4, P5).
// Só apresentam o que o servidor manda: nunca mudam a ordem nem o filtro da lista.
import type { CarroDoChofer, CarroLista } from "@/api/tipos";
import { confianca } from "@/textos/es/confianca";

type Sinais = Pick<CarroLista | CarroDoChofer, "viagens" | "calificacao">;

/** "32 viajes en Puesto Ya"; com 0 (ou servidor velho), a linha não aparece. */
export function linhaViagens(c: Pick<Sinais, "viagens">): string | null {
  const n = c.viagens;
  return typeof n === "number" && n > 0 ? confianca.viajes(n) : null;
}

/**
 * "★ 4,8" ao lado do carro (D-047). O servidor só manda o número com 5+ notas em 90 dias;
 * sem nota, nada (nem "Nuevo"). Sem quantidade para a passageira.
 */
export function estrelasCarro(c: Pick<Sinais, "calificacao">): string | null {
  const m = c.calificacao;
  return typeof m === "number" && Number.isFinite(m) && m > 0
    ? confianca.estrellas(m)
    : null;
}

/** P4 (próximo carro) e P5: "★ 4,8 · 32 viajes en Puesto Ya"; o que faltar, sai. */
export function linhaSinais(c: Sinais): string | null {
  const partes = [estrelasCarro(c), linhaViagens(c)].filter(Boolean);
  return partes.length ? partes.join(" · ") : null;
}
