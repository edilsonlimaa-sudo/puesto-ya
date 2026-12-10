// Lógica pura da P1 · ¿Para dónde vas? (spec P1; D-050, D-069, D-099, D-101, D-103).
import type { LetreiroRodando, Ruta } from "@/api/tipos";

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
  /** nenhum carro perto: as rutas do catálogo para escolher e esperar (D-103) */
  | { tipo: "vazia"; semCarro: Ruta[] }
  /** nada casa com o texto, nem perto nem no catálogo: agregar a ruta e, se houver,
   *  os letreiros que rodam perto (nunca um beco sem saída) */
  | { tipo: "semResultado"; texto: string; letreiros: LetreiroRodando[] }
  /** letreiros com carro perto; com texto, também as rutas sem carro que casam (D-103) */
  | { tipo: "comCarros"; letreiros: LetreiroRodando[]; semCarro: Ruta[] };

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
  /** D-103: o catálogo de rutas (undefined enquanto carrega) */
  rutas?: Ruta[];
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
  // D-103: rutas do catálogo que não têm carro perto agora (as outras já estão na lista)
  const catalogo = (e.rutas ?? []).filter((r) => !temCarroPerto(r, todos));
  const texto = limparTexto(e.filtro);
  if (!texto)
    return todos.length > 0
      ? { tipo: "comCarros", letreiros: todos, semCarro: [] }
      : { tipo: "vazia", semCarro: catalogo };
  const letreiros = todos.filter((l) => casaFiltro(l, texto));
  const semCarro = catalogo.filter((r) => casaRuta(r, texto));
  if (letreiros.length === 0 && semCarro.length === 0)
    return { tipo: "semResultado", texto, letreiros: todos };
  if (todos.length === 0) return { tipo: "vazia", semCarro };
  return { tipo: "comCarros", letreiros, semCarro };
}

/** D-103: o filtro da P1 aplicado às duas pontas de uma ruta. */
export function casaRuta(r: Pick<Ruta, "ponta_a" | "ponta_b">, texto: string) {
  return casaFiltro(
    { origem: r.ponta_a, destino: r.ponta_b, carros: 0 },
    texto,
  );
}

/** A ruta já aparece como letreiro com carro perto (em qualquer sentido)? */
export function temCarroPerto(
  r: Pick<Ruta, "ponta_a" | "ponta_b">,
  letreiros: LetreiroRodando[],
): boolean {
  const a = normalizar(r.ponta_a);
  const b = normalizar(r.ponta_b);
  return letreiros.some((l) => {
    const o = normalizar(l.origem);
    const d = normalizar(l.destino);
    return (o === a && d === b) || (o === b && d === a);
  });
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

/** destino_escolhido: "grade" sem texto no campo, "texto" com o filtro digitado,
 *  "ruta" numa ruta sem carro perto (D-103), "nova" numa ruta que ela agregou. */
export type OrigemDestino = "grade" | "texto" | "ruta" | "nova";
