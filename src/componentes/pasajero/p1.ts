// Lógica pura da P1 · ¿Cuál te sirve? (spec P1; D-050, D-069, D-090, D-091).
// R12 (PY-353, PY-354): a grade é de trayectos (rodando_ahora); o campo só filtra o que está
// na tela, no celular (D-091). "Tus trayectos" junta seguidos (☆) e "Lo de siempre" (as
// regras de guardar ficam em local/regrasTrayectos.ts); [Ver los N…] junta até 3 alvos.
import type { AlvoBusca, Trayecto, TrayectoRodando } from "@/api/tipos";
import { alvoDe, MAX_ALVOS, mesmoAlvo, normalizarTexto } from "@/api/trayectos";
import type { LoDeSiempre, Seguido } from "@/local/regrasTrayectos";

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

// ── "Tus trayectos" (spec P1, item 4) ──────────────────────────────────────

/** Seguidos + "Lo de siempre", até 4 cartões no total. */
export const MAX_TUS = 4;

export type CartaoTus =
  | {
      tipo: "seguido";
      alvo: Seguido;
      /** null = sem contagem (sem localização, sem sinal ou ainda carregando) */
      carros: number | null;
    }
  | {
      tipo: "lds";
      alvo: LoDeSiempre;
      carros: number | null;
      /** o mesmo (trayecto, sentido) também está nos seguidos: ☆ cheia */
      seguido: boolean;
    };

/** Carros agora de um alvo na resposta do rodando_ahora; null sem resposta. */
export function carrosDoAlvo(
  rodando: TrayectoRodando[] | null,
  alvo: { trayecto_id: string; sentido: AlvoBusca["sentido"] },
): number | null {
  if (rodando === null) return null;
  return rodando.find((x) => mesmoAlvo(x, alvo))?.carros ?? 0;
}

/**
 * Ordem (spec P1, "Regras"): primeiro os que têm carro agora (por número de carros),
 * depois os sem carro; no empate, seguidos antes do "Lo de siempre", na ordem guardada.
 * Passou de 4, ficam os 4 primeiros (os outros seguidos continuam na C6).
 * `rodando` null = sem contagem: fica a ordem guardada.
 */
export function montarTusTrayectos(e: {
  seguidos: Seguido[];
  loDeSiempre: LoDeSiempre[];
  rodando: TrayectoRodando[] | null;
}): CartaoTus[] {
  const todos: CartaoTus[] = [
    ...e.seguidos.map((alvo): CartaoTus => ({
      tipo: "seguido",
      alvo,
      carros: carrosDoAlvo(e.rodando, alvo),
    })),
    ...e.loDeSiempre.map((alvo): CartaoTus => ({
      tipo: "lds",
      alvo,
      carros: carrosDoAlvo(e.rodando, alvo),
      seguido: e.seguidos.some((x) => mesmoAlvo(x, alvo)),
    })),
  ];
  // sort estável: o empate fica na ordem de cima (seguidos, depois "Lo de siempre")
  return todos
    .map((c, i) => ({ c, i }))
    .sort((x, y) => (y.c.carros ?? 0) - (x.c.carros ?? 0) || x.i - y.i)
    .map((x) => x.c)
    .slice(0, MAX_TUS);
}

/** O filtro vale também para "Tus trayectos" (pontas e "Pasa por"). */
export function filtrarTus(lista: CartaoTus[], texto: string): CartaoTus[] {
  const passam = filtrarTrayectos(
    lista.map((c) => c.alvo),
    texto,
  );
  return lista.filter((c) => passam.includes(c.alvo));
}

/** Cartão cinza com "Sin carros ahora": só ☆ e "Quitar" (o toque não leva a lugar nenhum). */
export function tocavel(carros: number | null): boolean {
  return carros !== 0;
}

// ── "Rodando cerca" (spec P1, item 5) ────────────────────────────────────────

/**
 * Até 8, por número de carros (o servidor já manda do mais perto no empate: o sort é
 * estável). Os que já aparecem em "Tus trayectos" não se repetem.
 */
export function montarRodandoCerca(
  filtrados: TrayectoRodando[],
  emTus: { trayecto_id: string; sentido: AlvoBusca["sentido"] }[],
): TrayectoRodando[] {
  return filtrados
    .filter((x) => !emTus.some((a) => mesmoAlvo(a, x)))
    .map((x, i) => ({ x, i }))
    .sort((a, b) => b.x.carros - a.x.carros || a.i - b.i)
    .map((a) => a.x)
    .slice(0, MAX_CARTOES);
}

// ── [Ver los N trayectos que van a Centro] (spec P1, item 6; D-094 item 4) ───

export interface GrupoMesmaPonta {
  /** a ponta como aparece no trayecto com mais carros do grupo */
  destino: string;
  /** 2 ou 3 alvos, do que tem mais carros */
  alvos: TrayectoRodando[];
}

/**
 * Só com o filtro ativo: entre os resultados (todos os que rodam, não só os 8 da tela),
 * os de 2 ou mais trayectos com a mesma ponta de destino (normalizada, como o servidor).
 * Com mais de 3, os 3 com mais carros. Grupos do que tem mais carros.
 */
export function gruposVerLosN(
  filtrados: TrayectoRodando[],
  filtro: string,
): GrupoMesmaPonta[] {
  if (!normalizarTexto(limparTexto(filtro))) return [];
  const porPonta = new Map<string, TrayectoRodando[]>();
  for (const x of filtrados) {
    const k = normalizarTexto(x.ponta_destino);
    const g = porPonta.get(k) ?? [];
    if (!g.some((y) => y.trayecto_id === x.trayecto_id)) g.push(x);
    porPonta.set(k, g);
  }
  const total = (g: TrayectoRodando[]) => g.reduce((n, x) => n + x.carros, 0);
  return [...porPonta.values()]
    .filter((g) => g.length >= 2)
    .map((g) => [...g].sort((a, b) => b.carros - a.carros).slice(0, MAX_ALVOS))
    .sort((a, b) => total(b) - total(a))
    .map((alvos) => ({ destino: alvos[0].ponta_destino, alvos }));
}

// ── Seguir e link (PY-354) ──────────────────────────────────────────────────

/** O trayecto (id + pontas na ordem dele) de um alvo: para o Compartir e o topo da P2. */
export function trayectoDoAlvo(a: AlvoBusca): Trayecto {
  return a.sentido === "b"
    ? {
        id: a.trayecto_id,
        ponta_a: a.ponta_origem,
        ponta_b: a.ponta_destino,
        pasa_por: a.pasa_por,
      }
    : {
        id: a.trayecto_id,
        ponta_a: a.ponta_destino,
        ponta_b: a.ponta_origem,
        pasa_por: a.pasa_por,
      };
}

/** O link não leva sentido: os dois, primeiro "→ ponta_b" (a leitura do nome A ⇄ B). */
export function sentidosDoLink(t: Trayecto): [AlvoBusca, AlvoBusca] {
  return [alvoDe(t, "b"), alvoDe(t, "a")];
}
