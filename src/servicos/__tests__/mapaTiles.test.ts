import {
  arrastar,
  deMundo,
  limitarZoom,
  paraMundo,
  projetar,
  TAMANHO_TILE,
  tilesVisiveis,
  urlTile,
} from "../mapaTiles";

const MATURIN = { lat: 9.7457, lng: -63.1833 };

describe("mapaTiles", () => {
  it("ida e volta coordenada ↔ mundo", () => {
    const c = deMundo(paraMundo(MATURIN, 16), 16);
    expect(c.lat).toBeCloseTo(MATURIN.lat, 9);
    expect(c.lng).toBeCloseTo(MATURIN.lng, 9);
  });

  it("o tile de Maturín no z16 é o esperado", () => {
    const p = paraMundo(MATURIN, 16);
    expect(Math.floor(p.x / TAMANHO_TILE)).toBe(21265);
    expect(Math.floor(p.y / TAMANHO_TILE)).toBe(30985);
  });

  it("o centro cai no meio da tela", () => {
    expect(projetar(MATURIN, MATURIN, 16, 390, 844)).toEqual({
      x: 195,
      y: 422,
    });
  });

  it("arrastar para a direita leva o centro para o oeste", () => {
    const c = arrastar(MATURIN, 16, 100, 0);
    expect(c.lng).toBeLessThan(MATURIN.lng);
    expect(c.lat).toBeCloseTo(MATURIN.lat, 9);
    // e o ponto antigo do centro segue o dedo: 100 px à direita
    const p = projetar(MATURIN, c, 16, 390, 844);
    expect(p.x).toBeCloseTo(295, 6);
  });

  it("os tiles cobrem a tela inteira, sem buraco", () => {
    const tiles = tilesVisiveis(MATURIN, 16, 390, 844);
    const esq = Math.min(...tiles.map((t) => t.esquerda));
    const topo = Math.min(...tiles.map((t) => t.topo));
    const dir = Math.max(...tiles.map((t) => t.esquerda + TAMANHO_TILE));
    const baixo = Math.max(...tiles.map((t) => t.topo + TAMANHO_TILE));
    expect(esq).toBeLessThanOrEqual(0);
    expect(topo).toBeLessThanOrEqual(0);
    expect(dir).toBeGreaterThanOrEqual(390);
    expect(baixo).toBeGreaterThanOrEqual(844);
    expect(new Set(tiles.map((t) => t.chave)).size).toBe(tiles.length);
  });

  it("zoom limitado e inteiro; URL do tile", () => {
    expect(limitarZoom(25)).toBe(19);
    expect(limitarZoom(3)).toBe(12);
    expect(limitarZoom(15.6)).toBe(16);
    expect(urlTile({ z: 16, x: 1, y: 2 })).toBe(
      "https://tile.openstreetmap.org/16/1/2.png",
    );
  });
});
