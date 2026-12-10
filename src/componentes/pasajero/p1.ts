// Lógica pura da P1 · ¿Para dónde vas? (spec P1; D-050, D-069, D-099, D-101).
import type { LetreiroRodando } from "@/api/tipos";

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
  /** D-101: há carros perto, mas nenhum letreiro casa com o texto */
  | { tipo: "semResultado"; texto: string }
  | { tipo: "comCarros"; letreiros: LetreiroRodando[] };

export interface EntradaGrade {
  posicao: LeituraPosicao;
  /** null enquanto o NetInfo não respondeu */
  online: boolean | null;
  /** última resposta boa do letreiros_rodando (fica na tela se uma atualização falhar) */
  letreiros: LetreiroRodando[] | undefined;
  /** a última chamada falhou: "semSinal" (rede) ou "erro" (servidor) */
  falha: "semSinal" | "erro" | null;
  /** D-101: o texto do campo, que só filtra a lista */
  filtro: string;
}

/** Até 20 letreiros (o servidor já corta e ordena; aqui só a garantia). */
export const MAX_LETREIROS = 20;

export function estadoGrade(e: EntradaGrade): EstadoGrade {
  if (e.online === false) return { tipo: "semSinal" };
  if (e.posicao === "carregando") return { tipo: "carregando" };
  if (e.posicao === null) return { tipo: "semLocalizacao" };
  if (e.letreiros === undefined) {
    if (e.falha) return { tipo: e.falha };
    return { tipo: "carregando" };
  }
  const todos = e.letreiros.filter((l) => l.carros > 0).slice(0, MAX_LETREIROS);
  // sem carro perto, o texto não muda nada: é a lista vazia (D-050)
  if (todos.length === 0) return { tipo: "vazia" };
  const texto = limparTexto(e.filtro);
  const letreiros = todos.filter((l) => casaFiltro(l, texto));
  return letreiros.length === 0
    ? { tipo: "semResultado", texto }
    : { tipo: "comCarros", letreiros };
}

/** Limite do campo (o mesmo de uma ponta no servidor). */
export const MAX_TEXTO = 30;

/** Tira espaços das pontas e junta os repetidos: "  zona   industrial " → "zona industrial". */
export function limparTexto(v: string): string {
  return v.replace(/\s+/g, " ").trim().slice(0, MAX_TEXTO);
}

/** Sem acento, sem maiúscula, espaços juntados: "  Maturín  Centro" → "maturin centro". */
export function normalizar(v: string): string {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * D-101: o texto casa com o início de qualquer palavra de uma das duas pontas
 * ("indus" → "Zona Industrial"; "zona ind" → "Zona Industrial"; "tro" não acha "Centro").
 */
export function casaFiltro(l: LetreiroRodando, texto: string): boolean {
  const q = normalizar(texto);
  if (!q) return true;
  return [l.origem, l.destino].some((p) =>
    ` ${normalizar(p)}`.includes(` ${q}`),
  );
}

/** D-101: "ZONA INDUSTRIAL → CENTRO"; sem origem (busca antiga), só "CENTRO". */
export function letreiroTexto(
  origem: string | null | undefined,
  destino: string,
): string {
  const d = destino.toUpperCase();
  return origem ? `${origem.toUpperCase()} → ${d}` : d;
}

/** destino_escolhido: "grade" sem texto no campo, "texto" com o filtro digitado. */
export type OrigemDestino = "grade" | "texto";
