import type { MarcadorMapa } from "../mapa";
import {
  ATRIBUICAO_OSM,
  CAIXA_MARCADOR,
  cantoDaCaixa,
  deLngLat,
  escolherImplementacao,
  ESTILO_OPENFREEMAP,
  mesmoCentro,
  ordenarMarcadores,
  paraLngLat,
} from "../mapaLogica";

const MATURIN = { lat: 9.7457, lng: -63.1833 };

describe("mapaLogica", () => {
  it("dev build / loja usa o MapLibre; Expo Go e web, o mapa de reserva", () => {
    expect(escolherImplementacao(true)).toBe("maplibre");
    expect(escolherImplementacao(false)).toBe("reserva");
  });

  it("estilo OpenFreeMap sem chave e atribuição do OSM", () => {
    expect(ESTILO_OPENFREEMAP).toBe(
      "https://tiles.openfreemap.org/styles/liberty",
    );
    expect(ESTILO_OPENFREEMAP).not.toMatch(/key|token/i);
    expect(ATRIBUICAO_OSM).toBe("© OpenStreetMap contributors");
  });

  it("converte { lat, lng } ↔ [lng, lat] do MapLibre", () => {
    expect(paraLngLat(MATURIN)).toEqual([-63.1833, 9.7457]);
    expect(deLngLat(paraLngLat(MATURIN))).toEqual(MATURIN);
  });

  it("mesmo centro tolera o arredondamento, mas não um passo de verdade", () => {
    expect(mesmoCentro(MATURIN, { ...MATURIN })).toBe(true);
    expect(
      mesmoCentro(MATURIN, { lat: MATURIN.lat + 1e-9, lng: MATURIN.lng }),
    ).toBe(true);
    // ~1 m
    expect(
      mesmoCentro(MATURIN, { lat: MATURIN.lat + 1e-5, lng: MATURIN.lng }),
    ).toBe(false);
    expect(
      mesmoCentro(MATURIN, { lat: MATURIN.lat, lng: MATURIN.lng - 1e-5 }),
    ).toBe(false);
  });

  it("a caixa do marcador fica centrada no ponto", () => {
    expect(cantoDaCaixa("voce", { x: 200, y: 300 })).toEqual({
      left: 200 - CAIXA_MARCADOR.voce.largura / 2,
      top: 300 - CAIXA_MARCADOR.voce.altura / 2,
    });
    expect(cantoDaCaixa("carro", { x: 0, y: 0 })).toEqual({
      left: -CAIXA_MARCADOR.carro.largura / 2,
      top: -CAIXA_MARCADOR.carro.altura / 2,
    });
  });

  it("desenha apagados embaixo, carros ativos e o 'Tú' por cima", () => {
    const c = (id: string, apagado?: boolean): MarcadorMapa => ({
      id,
      coord: MATURIN,
      tipo: "carro",
      rotulo: "600 m",
      apagado,
    });
    const voce: MarcadorMapa = {
      id: "voce",
      coord: MATURIN,
      tipo: "voce",
      rotulo: "Tú",
    };
    const entrada = [voce, c("a"), c("b", true), c("c")];
    expect(ordenarMarcadores(entrada).map((m) => m.id)).toEqual([
      "b",
      "a",
      "c",
      "voce",
    ]);
    // não mexe na lista da tela
    expect(entrada.map((m) => m.id)).toEqual(["voce", "a", "b", "c"]);
  });
});
