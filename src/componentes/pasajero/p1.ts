// Lógica pura da P1 · ¿Cuál te sirve? (spec P1; D-050, D-069, D-090, D-091).
// R12 (PY-347): a grade é de trayectos (rodando_ahora); o campo só filtra o que está na
// tela, no celular (D-091). As regras do "Lo de siempre" foram para local/regrasTrayectos.ts.
// A trilha Passageiro completa no PY-353 ("Tus trayectos", [Ver los N…]).
import type { TrayectoRodando } from "@/api/tipos";
import { normalizarTexto } from "@/api/trayectos";

export interface Posicao {
  lat: number;
  lng: number;
}

/** Uma leitura do GPS; `precisaoM` null quando o aparelho não informa. */
export interface PosicaoGps extends Posicao {
  precisaoM: number | null;
}

/** "carregando" enquanto o GPS lê; null = sem permissão ou sem leitura. */
export type LeituraPosicao = PosicaoGps | null | "carregando";

export type EstadoGrade =
  | { tipo: "carregando" }
  | { tipo: "semLocalizacao" }
  | { tipo: "semSinal" }
  | { tipo: "erro" }
  | { tipo: "vazia" }
  | { tipo: "comCarros"; trayectos: TrayectoRodando[] };

export interface EntradaGrade {
  posicao: LeituraPosicao;
  /** null enquanto o NetInfo não respondeu */
  online: boolean | null;
  /** última resposta boa do rodando_ahora (fica na tela se uma atualização falhar) */
  trayectos: TrayectoRodando[] | undefined;
  /** a última chamada falhou: "semSinal" (rede) ou "erro" (servidor) */
  falha: "semSinal" | "erro" | null;
}

/** "Rodando cerca" mostra até 8 (o servidor devolve até 40, para o filtro e "Tus trayectos"). */
export const MAX_CARTOES = 8;

export function estadoGrade(e: EntradaGrade): EstadoGrade {
  if (e.online === false) return { tipo: "semSinal" };
  if (e.posicao === "carregando") return { tipo: "carregando" };
  if (e.posicao === null) return { tipo: "semLocalizacao" };
  if (e.trayectos === undefined) {
    if (e.falha) return { tipo: e.falha };
    return { tipo: "carregando" };
  }
  const trayectos = e.trayectos.filter((p) => p.carros > 0);
  return trayectos.length === 0
    ? { tipo: "vazia" }
    : { tipo: "comCarros", trayectos };
}

/** Limite do campo do filtro (o texto nunca sai do celular). */
export const MAX_TEXTO = 30;

/** Tira espaços e junta os repetidos: "  zona   industrial " → "zona industrial". */
export function limparTexto(v: string): string {
  return v.replace(/\s+/g, " ").trim().slice(0, MAX_TEXTO);
}

/**
 * Filtro local (spec P1): sem acento nem caixa, por pedaço de palavra ("hosp" acha
 * "Hospital"), nas pontas e no "Pasa por". Vazio = todos.
 */
export function filtrarTrayectos<T extends Omit<TrayectoRodando, "carros">>(
  lista: T[],
  texto: string,
): T[] {
  const n = normalizarTexto(limparTexto(texto));
  if (!n) return lista;
  return lista.filter((x) =>
    [x.ponta_origem, x.ponta_destino, x.pasa_por ?? ""].some((c) =>
      normalizarTexto(c).includes(n),
    ),
  );
}
