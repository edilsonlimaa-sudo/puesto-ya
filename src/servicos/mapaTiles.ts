// Matemática do mapa de reserva (PY-303): Web Mercator com tiles de 256 px.
// Lógica pura, sem React, para o Jest e para o componente.

export interface Coordenada {
  lat: number;
  lng: number;
}

export interface PontoTela {
  x: number;
  y: number;
}

export interface TileVisivel {
  chave: string;
  z: number;
  x: number;
  y: number;
  /** canto superior esquerdo do tile, em px da tela */
  esquerda: number;
  topo: number;
}

export const TAMANHO_TILE = 256;
export const ZOOM_MIN = 12;
export const ZOOM_MAX = 19;
const LAT_MAX = 85.05112878;

function escala(z: number): number {
  return TAMANHO_TILE * 2 ** z;
}

/** Coordenada → pixel no "mundo" do zoom z (0 a 256·2^z). */
export function paraMundo(c: Coordenada, z: number): PontoTela {
  const lat = Math.max(-LAT_MAX, Math.min(LAT_MAX, c.lat));
  const s = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((c.lng + 180) / 360) * escala(z),
    y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * escala(z),
  };
}

/** Pixel do mundo → coordenada. */
export function deMundo(p: PontoTela, z: number): Coordenada {
  const n = Math.PI - (2 * Math.PI * p.y) / escala(z);
  return {
    lat: (180 / Math.PI) * Math.atan(Math.sinh(n)),
    lng: (p.x / escala(z)) * 360 - 180,
  };
}

/** Onde a coordenada cai numa tela de largura×altura centrada em `centro`. */
export function projetar(
  c: Coordenada,
  centro: Coordenada,
  z: number,
  largura: number,
  altura: number,
): PontoTela {
  const p = paraMundo(c, z);
  const m = paraMundo(centro, z);
  return { x: p.x - m.x + largura / 2, y: p.y - m.y + altura / 2 };
}

/** Novo centro depois de arrastar o mapa dx,dy px (o conteúdo segue o dedo). */
export function arrastar(
  centro: Coordenada,
  z: number,
  dx: number,
  dy: number,
): Coordenada {
  const m = paraMundo(centro, z);
  return deMundo({ x: m.x - dx, y: m.y - dy }, z);
}

export function limitarZoom(z: number): number {
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(z)));
}

/** Tiles que cobrem a tela, com a posição de cada um. */
export function tilesVisiveis(
  centro: Coordenada,
  z: number,
  largura: number,
  altura: number,
): TileVisivel[] {
  const m = paraMundo(centro, z);
  const x0 = m.x - largura / 2;
  const y0 = m.y - altura / 2;
  const n = 2 ** z;
  const tiles: TileVisivel[] = [];
  for (
    let ty = Math.floor(y0 / TAMANHO_TILE);
    ty * TAMANHO_TILE < y0 + altura;
    ty++
  ) {
    if (ty < 0 || ty >= n) continue;
    for (
      let tx = Math.floor(x0 / TAMANHO_TILE);
      tx * TAMANHO_TILE < x0 + largura;
      tx++
    ) {
      const x = ((tx % n) + n) % n; // dá a volta no antimeridiano
      tiles.push({
        chave: `${z}/${tx}/${ty}`,
        z,
        x,
        y: ty,
        esquerda: tx * TAMANHO_TILE - x0,
        topo: ty * TAMANHO_TILE - y0,
      });
    }
  }
  return tiles;
}

/** Tiles raster do OSM: só para o mapa de reserva (dev), com a atribuição visível. */
export function urlTile(t: Pick<TileVisivel, "z" | "x" | "y">): string {
  return `https://tile.openstreetmap.org/${t.z}/${t.x}/${t.y}.png`;
}

// ── Enquadramento (D-086): todos os pontos visíveis na área livre da tela ──────────

/** Faixas da tela cobertas por outra coisa (folha, faixa do topo), em px. */
export interface Margem {
  topo: number;
  base: number;
  esquerda: number;
  direita: number;
}

/**
 * Centro e zoom (fracionário) que põem todos os `pontos` dentro da tela de
 * largura×altura, descontadas as margens. Um ponto só (ou pontos colados) para no
 * `zoomMax`. `null` sem pontos ou sem tela.
 */
export function enquadrarPontos(
  pontos: Coordenada[],
  largura: number,
  altura: number,
  margem: Margem,
  zoomMax: number,
): { centro: Coordenada; zoom: number } | null {
  if (pontos.length === 0 || largura <= 0 || altura <= 0) return null;
  const livreL = Math.max(1, largura - margem.esquerda - margem.direita);
  const livreA = Math.max(1, altura - margem.topo - margem.base);
  const m0 = pontos.map((p) => paraMundo(p, 0));
  const xs = m0.map((p) => p.x);
  const ys = m0.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const dx = maxX - minX;
  const dy = maxY - minY;
  const zCabe = Math.log2(
    Math.min(dx > 0 ? livreL / dx : Infinity, dy > 0 ? livreA / dy : Infinity),
  );
  const zoom = Math.max(ZOOM_MIN, Math.min(zoomMax, zCabe));
  // o meio dos pontos vai para o meio da área livre (não da tela)
  const k = 2 ** zoom;
  const livreX = margem.esquerda + livreL / 2;
  const livreY = margem.topo + livreA / 2;
  const centroMundo = {
    x: ((minX + maxX) / 2) * k - (livreX - largura / 2),
    y: ((minY + maxY) / 2) * k - (livreY - altura / 2),
  };
  return { centro: deMundo(centroMundo, zoom), zoom };
}
