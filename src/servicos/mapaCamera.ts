// Diretor de câmera (D-097, Rodada 13): lógica pura, sem React, igual no MapLibre e
// no mapa de reserva. A tela diz o que precisa estar no quadro (`Enquadramento`);
// aqui se decide quando e como a câmera se mexe:
//   - a área livre desconta o desenho real de cada marcador, não só o ponto;
//   - um ponto que vai sair da área livre afasta a câmera na hora (urgente);
//   - aproximar é preguiçoso: só com ganho de meio nível em 2 leituras seguidas;
//   - tremor e re-render não mexem a câmera; no máximo 1 movimento a cada 8–10 s.
import type { MarcadorMapa } from "./mapa";
import { CAIXA_MARCADOR } from "./mapaLogica";
import {
  deMundo,
  paraMundo,
  ZOOM_MIN,
  type Coordenada,
  type Margem,
} from "./mapaTiles";

export interface Vista {
  centro: Coordenada;
  zoom: number;
}

export interface Tela {
  largura: number;
  altura: number;
}

/** Quanto o desenho do marcador ocupa em volta do ponto da coordenada, em px. */
export interface Extensao {
  esq: number;
  dir: number;
  cima: number;
  baixo: number;
}

export interface ItemQuadro {
  coord: Coordenada;
  ext: Extensao;
}

/** Zoom sempre em passos de 0,25 (nunca fracionário solto). */
export const PASSO_ZOOM = 0.25;

/**
 * A conta do diretor é em blocos de 256 px (mapaTiles, o mapa de reserva). O
 * MapLibre usa blocos de 512 px: o zoom z dele mostra o chão do zoom z+1 da conta.
 * Sem converter, no celular tudo ficava 2× mais longe do centro do que a conta
 * previa (o Tú parava atrás do cabeçalho e os carros atrás da folha).
 */
export const DESLOCAMENTO_ZOOM_MAPLIBRE = 1;
/** Aproximar só quando o zoom ideal passa o atual por isto. */
export const GANHO_APROXIMAR = 0.5;
/** ... em tantas leituras seguidas. */
export const LEITURAS_APROXIMAR = 2;
/** Ritmo: no máximo 1 movimento não urgente a cada (passageira / chofer). */
export const RITMO_PASSAGEIRA_MS = 8_000;
export const RITMO_CHOFER_MS = 10_000;
export const DURACAO = {
  corte: 0,
  urgente: 500,
  marco: 1_000,
  suave: 1_200,
} as const;
/** Folga em volta de cada desenho, para nada encostar na borda. */
const FOLGA = 8;

/** Largura aproximada de um texto de uma linha (sem medir na tela). */
export function larguraTexto(texto: string, fonte: number): number {
  let soma = 0;
  for (const ch of texto)
    soma += ch === ch.toUpperCase() && ch !== " " ? 0.68 : 0.56;
  return Math.ceil(soma * fonte);
}

/**
 * Extensão de cada marcador, com as mesmas medidas de `mapaVisuais.tsx`:
 *  - voce: pino 32×44 com a ponta no ponto; pílula do rótulo 22 px à esquerda;
 *  - gps: bolinha de 16 px (o halo não conta); rótulo 16 px à direita;
 *  - carro: corpo centrado; pílula do rótulo em cima, à direita.
 */
export function extensaoMarcador(m: MarcadorMapa): Extensao {
  let e: Extensao;
  if (m.tipo === "voce") {
    const rotulo = m.rotulo ? 22 + 20 + larguraTexto(m.rotulo, 14) : 16;
    e = { esq: rotulo, dir: 16, cima: 44, baixo: 0 };
  } else if (m.tipo === "gps") {
    const rotulo = m.rotulo ? 16 + larguraTexto(m.rotulo, 15) : 8;
    e = { esq: 8, dir: rotulo, cima: 10, baixo: 10 };
  } else {
    // D-100: o carro em foco é maior (com o anel) e tem a pílula mesmo se secundário
    const foco = m.destaque === true && !m.apagado;
    const corpo = foco
      ? {
          largura: CARRO_FOCO.largura + 2 * CARRO_FOCO.anel,
          altura: CARRO_FOCO.altura + 2 * CARRO_FOCO.anel,
        }
      : m.secundario
        ? CARRO_SECUNDARIO
        : CARRO_DESENHO;
    const meiaL = corpo.largura / 2;
    const meiaA = corpo.altura / 2;
    const comRotulo = !!m.rotulo && (foco || !m.secundario);
    const fonte = foco ? CARRO_FOCO.fonte : 14;
    const rotulo = comRotulo
      ? Math.min(
          CAIXA_MARCADOR.carro.largura / 2,
          CARRO_DESENHO.rotuloX + 20 + larguraTexto(m.rotulo!, fonte),
        )
      : meiaL;
    e = {
      esq: meiaL,
      dir: Math.max(meiaL, rotulo),
      cima: comRotulo ? meiaA + 2 + (foco ? 28 : 26) : meiaA,
      baixo: meiaA,
    };
  }
  return {
    esq: e.esq + FOLGA,
    dir: e.dir + FOLGA,
    cima: e.cima + FOLGA,
    baixo: e.baixo + FOLGA,
  };
}

/** Desenho do carro (mapaVisuais.tsx): corpo e onde começa a pílula do rótulo. */
export const CARRO_DESENHO = { largura: 36, altura: 20, rotuloX: 8 } as const;
/** O carro que vai para outro lado (P3), menor e sem rótulo. */
export const CARRO_SECUNDARIO = { largura: 28, altura: 16 } as const;
/** D-100: o carro em foco na P3: corpo maior, anel branco em volta, pílula de 15 px. */
export const CARRO_FOCO = {
  largura: 44,
  altura: 24,
  anel: 3,
  fonte: 15,
} as const;

function retanguloLivre(tela: Tela, m: Margem) {
  const l = m.esquerda;
  const t = m.topo;
  const r = Math.max(l + 1, tela.largura - m.direita);
  const b = Math.max(t + 1, tela.altura - m.base);
  return { l, t, r, b, w: r - l, h: b - t };
}

/**
 * Centro e zoom que põem todos os desenhos dentro da área livre.
 *  - com `ancora`: o desenho da âncora fica parado no meio da área livre e os
 *    outros cabem por zoom (D-097: o Tú se acha sempre no mesmo lugar);
 *  - sem âncora: o conjunto dos desenhos fica no meio da área livre.
 * O zoom fica entre `zoomMin` e `zoomMax`, em passos de 0,25 (arredonda para baixo:
 * tudo continua cabendo). `null` sem itens ou sem tela.
 */
export function enquadrarCaixas(
  itens: ItemQuadro[],
  ancora: ItemQuadro | null,
  tela: Tela,
  margem: Margem,
  zoomMax: number,
  zoomMin: number = ZOOM_MIN,
): Vista | null {
  const todos = ancora ? [ancora, ...itens] : itens;
  if (todos.length === 0 || tela.largura <= 0 || tela.altura <= 0) return null;
  const R = retanguloLivre(tela, margem);
  const zMin = Math.min(zoomMin, zoomMax);
  const m0 = itens.map((i) => paraMundo(i.coord, 0));
  const a0 = ancora ? paraMundo(ancora.coord, 0) : null;
  // onde a âncora fica: o desenho dela centrado na área livre
  const ax = ancora
    ? R.l + (R.w - ancora.ext.esq - ancora.ext.dir) / 2 + ancora.ext.esq
    : 0;
  const ay = ancora
    ? R.t + (R.h - ancora.ext.cima - ancora.ext.baixo) / 2 + ancora.ext.cima
    : 0;

  const caixa = (z: number) => {
    const k = 2 ** z;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    itens.forEach((it, i) => {
      minX = Math.min(minX, m0[i].x * k - it.ext.esq);
      maxX = Math.max(maxX, m0[i].x * k + it.ext.dir);
      minY = Math.min(minY, m0[i].y * k - it.ext.cima);
      maxY = Math.max(maxY, m0[i].y * k + it.ext.baixo);
    });
    return { minX, maxX, minY, maxY };
  };

  const cabe = (z: number): boolean => {
    if (itens.length === 0) return true;
    const k = 2 ** z;
    if (a0) {
      return itens.every((it, i) => {
        const x = ax + (m0[i].x - a0.x) * k;
        const y = ay + (m0[i].y - a0.y) * k;
        return (
          x - it.ext.esq >= R.l - 0.5 &&
          x + it.ext.dir <= R.r + 0.5 &&
          y - it.ext.cima >= R.t - 0.5 &&
          y + it.ext.baixo <= R.b + 0.5
        );
      });
    }
    const c = caixa(z);
    return c.maxX - c.minX <= R.w + 0.5 && c.maxY - c.minY <= R.h + 0.5;
  };

  let z: number;
  if (cabe(zoomMax)) z = zoomMax;
  else if (!cabe(zMin)) z = zMin;
  else {
    let lo = zMin;
    let hi = zoomMax;
    for (let i = 0; i < 30; i++) {
      const meio = (lo + hi) / 2;
      if (cabe(meio)) lo = meio;
      else hi = meio;
    }
    z = lo;
  }
  z = Math.max(zMin, Math.floor(z / PASSO_ZOOM + 1e-9) * PASSO_ZOOM);

  const k = 2 ** z;
  let centroMundo: { x: number; y: number };
  if (a0) {
    centroMundo = {
      x: a0.x * k - (ax - tela.largura / 2),
      y: a0.y * k - (ay - tela.altura / 2),
    };
  } else {
    const c = caixa(z);
    centroMundo = {
      x: (c.minX + c.maxX) / 2 - (R.l + R.w / 2 - tela.largura / 2),
      y: (c.minY + c.maxY) / 2 - (R.t + R.h / 2 - tela.altura / 2),
    };
  }
  return { centro: deMundo(centroMundo, z), zoom: z };
}

/** Algum desenho está (mesmo em parte) fora da área livre nesta vista? */
export function foraDoQuadro(
  itens: ItemQuadro[],
  vista: Vista,
  tela: Tela,
  margem: Margem,
): boolean {
  const R = retanguloLivre(tela, margem);
  const c = paraMundo(vista.centro, vista.zoom);
  return itens.some((it) => {
    const p = paraMundo(it.coord, vista.zoom);
    const x = p.x - c.x + tela.largura / 2;
    const y = p.y - c.y + tela.altura / 2;
    return (
      x - it.ext.esq < R.l - 1 ||
      x + it.ext.dir > R.r + 1 ||
      y - it.ext.cima < R.t - 1 ||
      y + it.ext.baixo > R.b + 1
    );
  });
}

export type AcaoCamera = "nada" | "corte" | "marco" | "suave" | "urgente";

export interface MemoriaCamera {
  /** leituras seguidas pedindo para aproximar */
  aproximar: number;
  /** quando foi o último movimento (ms) */
  ultimoEm: number;
  /** o último marco atendido */
  marco: string | null;
}

export const MEMORIA_INICIAL: MemoriaCamera = {
  aproximar: 0,
  ultimoEm: -Infinity,
  marco: null,
};

export interface EntradaDecisao {
  /** onde a câmera está (null: ainda não enquadrou nesta montagem) */
  atual: Vista | null;
  /** o enquadramento ideal agora */
  alvo: Vista;
  /** todos os desenhos que precisam caber (com a âncora) */
  itens: ItemQuadro[];
  tela: Tela;
  margem: Margem;
  agora: number;
  memoria: MemoriaCamera;
  ritmoMs: number;
  /** muda → movimento de marco (mudança de estado, volta a seguir) */
  marco: string | null;
  /** abrir a tela, voltar ao app: o quadro nasce certo, sem animação */
  forcarCorte: boolean;
  /** CH2: só afasta, nunca aproxima */
  soAfastar: boolean;
}

export interface Decisao {
  acao: AcaoCamera;
  vista: Vista | null;
  duracao: number;
  memoria: MemoriaCamera;
}

export function decidirMovimento(e: EntradaDecisao): Decisao {
  const mexe = (acao: AcaoCamera, vista: Vista): Decisao => ({
    acao,
    vista,
    duracao: DURACAO[acao as keyof typeof DURACAO] ?? 0,
    memoria: { aproximar: 0, ultimoEm: e.agora, marco: e.marco },
  });
  if (!e.atual || e.forcarCorte) return mexe("corte", e.alvo);
  if (e.marco !== e.memoria.marco) {
    const alvo = e.soAfastar
      ? { ...e.alvo, zoom: Math.min(e.alvo.zoom, e.atual.zoom) }
      : e.alvo;
    return mexe("marco", alvo);
  }
  if (foraDoQuadro(e.itens, e.atual, e.tela, e.margem)) {
    const alvo = e.soAfastar
      ? { ...e.alvo, zoom: Math.min(e.alvo.zoom, e.atual.zoom) }
      : e.alvo;
    return mexe("urgente", alvo);
  }
  if (!e.soAfastar && e.alvo.zoom - e.atual.zoom >= GANHO_APROXIMAR - 1e-9) {
    const aproximar = e.memoria.aproximar + 1;
    if (
      aproximar >= LEITURAS_APROXIMAR &&
      e.agora - e.memoria.ultimoEm >= e.ritmoMs
    )
      return mexe("suave", e.alvo);
    return {
      acao: "nada",
      vista: null,
      duracao: 0,
      memoria: { ...e.memoria, aproximar },
    };
  }
  return {
    acao: "nada",
    vista: null,
    duracao: 0,
    memoria: { ...e.memoria, aproximar: 0 },
  };
}

/** Os itens do quadro a partir dos marcadores e do enquadramento pedido pela tela. */
export function itensDoQuadro(
  marcadores: MarcadorMapa[],
  ids: string[],
  ancoraId: string | undefined,
): { itens: ItemQuadro[]; ancora: ItemQuadro | null } {
  const porId = new Map(marcadores.map((m) => [m.id, m]));
  let ancora: ItemQuadro | null = null;
  const itens: ItemQuadro[] = [];
  for (const id of ids) {
    const m = porId.get(id);
    if (!m) continue;
    const it = { coord: m.coord, ext: extensaoMarcador(m) };
    if (id === ancoraId) ancora = it;
    else itens.push(it);
  }
  if (!ancora && ancoraId) {
    const m = porId.get(ancoraId);
    if (m) ancora = { coord: m.coord, ext: extensaoMarcador(m) };
  }
  return { itens, ancora };
}

/** Chave estável das entradas: muda só quando um ponto anda ~1 m, uma margem muda
 *  1 px ou a tela muda; re-render com os mesmos dados não chama o diretor. */
export function chaveQuadro(
  itens: ItemQuadro[],
  ancora: ItemQuadro | null,
  tela: Tela,
  margem: Margem,
  extra: string,
): string {
  const p = (i: ItemQuadro) =>
    `${i.coord.lat.toFixed(5)},${i.coord.lng.toFixed(5)},${Math.round(i.ext.esq)},${Math.round(i.ext.dir)}`;
  return [
    ancora ? p(ancora) : "-",
    itens.map(p).join(";"),
    Math.round(tela.largura),
    Math.round(tela.altura),
    Math.round(margem.topo),
    Math.round(margem.base),
    Math.round(margem.esquerda),
    Math.round(margem.direita),
    extra,
  ].join("|");
}
