// Sinais de confiança do chofer para a passageira (D-047, D-083; spec P3, P4, P5).
// Só apresentam o que o servidor manda: nunca mudam a ordem nem o filtro da lista.
import type { CarroDoChofer, CarroLista } from "@/api/tipos";
import { confianca } from "@/textos/es/confianca";

type Sinais = Pick<CarroLista | CarroDoChofer, "viagens">;

/** "32 viajes en Puesto Ya"; com 0 (ou servidor velho), a linha não aparece. */
export function linhaViagens(c: Sinais): string | null {
  const n = c.viagens;
  return typeof n === "number" && n > 0 ? confianca.viajes(n) : null;
}
