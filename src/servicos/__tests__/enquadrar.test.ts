// D-086: o mapa da P5 enquadra Tú, o carro e (embarque) ela na área livre da tela.
import { chaveEnquadramento } from "../mapaLogica";
import { enquadrarPontos, projetar, ZOOM_MIN } from "../mapaTiles";

const ESQUINA = { lat: 9.7457, lng: -63.1832 };
const CARRO = { lat: 9.7418, lng: -63.1845 }; // ~450 m ao sul
const TELA = { largura: 390, altura: 844 };
const MARGEM = { topo: 100, base: 300, esquerda: 48, direita: 64 };

function naTela(
  p: { lat: number; lng: number },
  a: { centro: typeof ESQUINA; zoom: number },
) {
  return projetar(p, a.centro, a.zoom, TELA.largura, TELA.altura);
}

describe("enquadrarPontos", () => {
  it("os dois pontos ficam dentro da área livre, encostando numa das bordas", () => {
    const a = enquadrarPontos(
      [ESQUINA, CARRO],
      TELA.largura,
      TELA.altura,
      MARGEM,
      18,
    )!;
    for (const p of [ESQUINA, CARRO].map((c) => naTela(c, a))) {
      expect(p.x).toBeGreaterThanOrEqual(MARGEM.esquerda - 0.01);
      expect(p.x).toBeLessThanOrEqual(TELA.largura - MARGEM.direita + 0.01);
      expect(p.y).toBeGreaterThanOrEqual(MARGEM.topo - 0.01);
      expect(p.y).toBeLessThanOrEqual(TELA.altura - MARGEM.base + 0.01);
    }
    // a distância é quase toda vertical: ocupa a altura livre inteira
    const [e, c] = [ESQUINA, CARRO].map((x) => naTela(x, a));
    expect(Math.abs(c.y - e.y)).toBeCloseTo(
      TELA.altura - MARGEM.topo - MARGEM.base,
      0,
    );
  });

  it("folha mais alta (aberta): menos espaço, zoom menor", () => {
    const resumida = enquadrarPontos([ESQUINA, CARRO], 390, 844, MARGEM, 18)!;
    const aberta = enquadrarPontos(
      [ESQUINA, CARRO],
      390,
      844,
      { ...MARGEM, base: 560 },
      18,
    )!;
    expect(aberta.zoom).toBeLessThan(resumida.zoom);
  });

  it("pontos colados param no zoom máximo, no meio da área livre", () => {
    const a = enquadrarPontos([ESQUINA, ESQUINA], 390, 844, MARGEM, 18)!;
    expect(a.zoom).toBe(18);
    const p = naTela(ESQUINA, a);
    expect(p.x).toBeCloseTo(
      MARGEM.esquerda + (390 - MARGEM.esquerda - MARGEM.direita) / 2,
      3,
    );
    expect(p.y).toBeCloseTo(
      MARGEM.topo + (844 - MARGEM.topo - MARGEM.base) / 2,
      3,
    );
  });

  it("muito longe não passa do zoom mínimo; sem pontos ou sem tela, nada", () => {
    const longe = { lat: 10.5, lng: -66.9 };
    expect(enquadrarPontos([ESQUINA, longe], 390, 844, MARGEM, 18)!.zoom).toBe(
      ZOOM_MIN,
    );
    expect(enquadrarPontos([], 390, 844, MARGEM, 18)).toBeNull();
    expect(enquadrarPontos([ESQUINA], 0, 0, MARGEM, 18)).toBeNull();
  });
});

describe("chaveEnquadramento", () => {
  const e = { pontos: [ESQUINA, CARRO], margem: MARGEM, zoomMax: 18 };
  it("ruído de centímetros e frações de px não mudam a chave", () => {
    const quase = {
      ...e,
      pontos: [ESQUINA, { lat: CARRO.lat + 0.000001, lng: CARRO.lng }],
      margem: { ...MARGEM, base: MARGEM.base + 0.3 },
    };
    expect(chaveEnquadramento(quase)).toBe(chaveEnquadramento(e));
  });
  it("o carro andar ou a folha mudar de altura muda a chave; null é vazio", () => {
    const andou = {
      ...e,
      pontos: [ESQUINA, { lat: CARRO.lat + 0.0002, lng: CARRO.lng }],
    };
    expect(chaveEnquadramento(andou)).not.toBe(chaveEnquadramento(e));
    expect(
      chaveEnquadramento({ ...e, margem: { ...MARGEM, base: 560 } }),
    ).not.toBe(chaveEnquadramento(e));
    expect(chaveEnquadramento(null)).toBe("");
  });
});
