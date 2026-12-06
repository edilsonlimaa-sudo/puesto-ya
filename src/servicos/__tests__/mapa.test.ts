/* eslint-disable @typescript-eslint/no-require-imports -- isolateModules pede require */
// Qual mapa a tela recebe: o MapLibre só quando há capacidade nativa, e o módulo
// do MapLibre nem é carregado no Expo Go / web.
function carregar(temNativo: boolean) {
  let resultado: {
    Mapa: unknown;
    MapaReserva: unknown;
    MapaMapLibre: unknown;
  } | null = null;
  const fabricaMapLibre = jest.fn(() => ({
    Camera: () => null,
    Map: () => null,
    Marker: () => null,
  }));
  jest.isolateModules(() => {
    jest.doMock("../capacidades", () => ({ temNativo }));
    jest.doMock("@maplibre/maplibre-react-native", fabricaMapLibre);
    const { Mapa } = require("../mapa");
    const { MapaReserva } = require("../mapaReserva");
    resultado = {
      Mapa,
      MapaReserva,
      MapaMapLibre: temNativo ? require("../mapaMapLibre").MapaMapLibre : null,
    };
  });
  return { ...resultado!, carregouMapLibre: fabricaMapLibre.mock.calls.length };
}

describe("Mapa", () => {
  afterEach(() => jest.resetModules());

  it("sem capacidade nativa usa o mapa de reserva e não carrega o MapLibre", () => {
    const r = carregar(false);
    expect(r.Mapa).toBe(r.MapaReserva);
    expect(r.carregouMapLibre).toBe(0);
  });

  it("com capacidade nativa usa o MapaMapLibre", () => {
    const r = carregar(true);
    expect(r.Mapa).toBe(r.MapaMapLibre);
    expect(r.Mapa).not.toBe(r.MapaReserva);
    expect(r.carregouMapLibre).toBe(1);
  });
});
