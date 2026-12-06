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

// ── "¿Lo de siempre?" (spec P1; D-015; arq §9.6) ─────────────────────────────
// Só no celular: ponta + esquina + referência de quem chegou a subir. As 2 mais
// recentes e diferentes.

export interface LoDeSiempre {
  ponta: string;
  lat: number;
  lng: number;
  /** nome da esquina como o servidor guardou na busca ("Av. Orinoco con Av. Juncal") */
  esquina_nome: string | null;
  referencia: string | null;
}

export const MAX_LO_DE_SIEMPRE = 2;
/** Esquinas a menos disso são a mesma (a busca já arredonda a ~50 m, D-058). */
export const MESMA_ESQUINA_M = 60;

function metrosEntre(a: Posicao, b: Posicao): number {
  const kLat = 111_320;
  const kLng = kLat * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  return Math.hypot((a.lat - b.lat) * kLat, (a.lng - b.lng) * kLng);
}

function normalizarPonta(p: string): string {
  return p.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
}

/** Mesma ponta (sem caixa nem acento) na mesma esquina. */
export function mesmoLoDeSiempre(a: LoDeSiempre, b: LoDeSiempre): boolean {
  return (
    normalizarPonta(a.ponta) === normalizarPonta(b.ponta) &&
    metrosEntre(a, b) < MESMA_ESQUINA_M
  );
}

/** O novo vai na frente; o igual a ele sai; ficam só os 2 mais recentes. */
export function incluirLoDeSiempre(
  lista: LoDeSiempre[],
  novo: LoDeSiempre,
): LoDeSiempre[] {
  return [novo, ...lista.filter((x) => !mesmoLoDeSiempre(x, novo))].slice(
    0,
    MAX_LO_DE_SIEMPRE,
  );
}

export function quitarLoDeSiempre(
  lista: LoDeSiempre[],
  item: LoDeSiempre,
): LoDeSiempre[] {
  return lista.filter((x) => !mesmoLoDeSiempre(x, item));
}

/** O que veio do disco, só com itens válidos (o formato pode ter mudado). */
export function lerListaLoDeSiempre(v: unknown): LoDeSiempre[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter(
      (x): x is LoDeSiempre =>
        !!x &&
        typeof x.ponta === "string" &&
        x.ponta.trim() !== "" &&
        typeof x.lat === "number" &&
        typeof x.lng === "number",
    )
    .map((x) => ({
      ponta: x.ponta,
      lat: x.lat,
      lng: x.lng,
      esquina_nome: typeof x.esquina_nome === "string" ? x.esquina_nome : null,
      referencia: typeof x.referencia === "string" ? x.referencia : null,
    }))
    .slice(0, MAX_LO_DE_SIEMPRE);
}
