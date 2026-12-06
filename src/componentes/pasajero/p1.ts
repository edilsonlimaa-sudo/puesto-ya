// Lógica pura da P1 · ¿Para dónde vas? (spec P1; D-050, D-069).
import type { PontaRodando } from "@/api/tipos";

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
  | { tipo: "comCarros"; pontas: PontaRodando[] };

export interface EntradaGrade {
  posicao: LeituraPosicao;
  /** null enquanto o NetInfo não respondeu */
  online: boolean | null;
  /** última resposta boa do rodando_ahora (fica na tela se uma atualização falhar) */
  pontas: PontaRodando[] | undefined;
  /** a última chamada falhou: "semSinal" (rede) ou "erro" (servidor) */
  falha: "semSinal" | "erro" | null;
}

/** Até 8 pontas (o servidor já corta e ordena; aqui só a garantia). */
export const MAX_PONTAS = 8;

export function estadoGrade(e: EntradaGrade): EstadoGrade {
  if (e.online === false) return { tipo: "semSinal" };
  if (e.posicao === "carregando") return { tipo: "carregando" };
  if (e.posicao === null) return { tipo: "semLocalizacao" };
  if (e.pontas === undefined) {
    if (e.falha) return { tipo: e.falha };
    return { tipo: "carregando" };
  }
  const pontas = e.pontas.filter((p) => p.carros > 0).slice(0, MAX_PONTAS);
  return pontas.length === 0
    ? { tipo: "vazia" }
    : { tipo: "comCarros", pontas };
}

/** Limite do servidor para o texto do autocompletar e da ponta (sugerir_pontas). */
export const MAX_TEXTO = 30;

/** Tira espaços das pontas e junta os repetidos: "  zona   industrial " → "zona industrial". */
export function limparTexto(v: string): string {
  return v.replace(/\s+/g, " ").trim().slice(0, MAX_TEXTO);
}

export type EstadoBusca =
  | { tipo: "inativa" }
  | { tipo: "sugestoes"; pontas: string[] }
  | { tipo: "semSugestao"; texto: string }
  /** sem resposta ainda, sem posição ou com erro: só o [Buscar "…"] */
  | { tipo: "soBuscar"; texto: string };

export interface EntradaBusca {
  texto: string;
  /** resposta do sugerir_pontas para este texto; undefined se ainda não chegou ou falhou */
  pontas: string[] | undefined;
}

export function estadoBusca(e: EntradaBusca): EstadoBusca {
  const texto = limparTexto(e.texto);
  if (!texto) return { tipo: "inativa" };
  if (e.pontas === undefined) return { tipo: "soBuscar", texto };
  if (e.pontas.length === 0) return { tipo: "semSugestao", texto };
  return { tipo: "sugestoes", pontas: e.pontas };
}

export type OrigemDestino = "grade" | "texto" | "lo_de_siempre";
