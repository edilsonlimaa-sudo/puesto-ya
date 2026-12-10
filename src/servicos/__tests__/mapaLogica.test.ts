import type { MarcadorMapa } from "../mapa";
import {
  ATRIBUICAO_OSM,
  CAIXA_MARCADOR,
  cantoDaCaixa,
  chaveMarcador,
  deLngLat,
  escolherImplementacao,
  filtrarEstilo,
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

  it("a bolinha do GPS fica embaixo de tudo (z-index do kit)", () => {
    const gps: MarcadorMapa = {
      id: "gps",
      coord: MATURIN,
      tipo: "gps",
      rotulo: "Tú",
    };
    const carro: MarcadorMapa = { id: "c", coord: MATURIN, tipo: "carro" };
    const apagado: MarcadorMapa = { ...carro, id: "x", apagado: true };
    const pino: MarcadorMapa = { id: "pino", coord: MATURIN, tipo: "voce" };
    expect(
      ordenarMarcadores([pino, carro, gps, apagado]).map((m) => m.id),
    ).toEqual(["gps", "x", "c", "pino"]);
  });

  it("a caixa do GPS cabe o halo de 22 px e o rótulo 16 px à direita", () => {
    const { largura, altura } = CAIXA_MARCADOR.gps;
    expect(altura).toBeGreaterThanOrEqual(16 + 2 * 22);
    expect(largura).toBeGreaterThanOrEqual(16 + 2 * 22);
    // espaço à direita do centro para "Tú" (rótulo começa 16 px depois)
    expect(largura / 2 - 16).toBeGreaterThanOrEqual(40);
    expect(cantoDaCaixa("gps", { x: 240, y: 420 })).toEqual({
      left: 240 - largura / 2,
      top: 420 - altura / 2,
    });
  });
});

describe("D-097: ordem e estilo", () => {
  it("entre os carros, o mais perto do Tú fica por cima", () => {
    const tu: MarcadorMapa = { id: "tu", coord: MATURIN, tipo: "voce" };
    const perto: MarcadorMapa = {
      id: "perto",
      coord: { lat: MATURIN.lat + 0.001, lng: MATURIN.lng },
      tipo: "carro",
    };
    const longe: MarcadorMapa = {
      id: "longe",
      coord: { lat: MATURIN.lat + 0.01, lng: MATURIN.lng },
      tipo: "carro",
    };
    expect(ordenarMarcadores([perto, tu, longe]).map((m) => m.id)).toEqual([
      "longe",
      "perto",
      "tu",
    ]);
  });

  it("ordem: apagados, os que vão para outro lado, os que vêm, Tú", () => {
    const tu: MarcadorMapa = { id: "tu", coord: MATURIN, tipo: "voce" };
    const vem: MarcadorMapa = { id: "vem", coord: MATURIN, tipo: "carro" };
    const outro: MarcadorMapa = { ...vem, id: "outro", secundario: true };
    const saiu: MarcadorMapa = { ...vem, id: "saiu", apagado: true };
    expect(ordenarMarcadores([tu, vem, outro, saiu]).map((m) => m.id)).toEqual([
      "saiu",
      "outro",
      "vem",
      "tu",
    ]);
  });

  it("tira as paradas de ônibus e os prédios 3D do liberty", () => {
    const estilo = {
      version: 8,
      layers: [{ id: "water" }, { id: "poi_transit" }, { id: "building-3d" }],
    };
    expect(filtrarEstilo(estilo).layers.map((l) => l.id)).toEqual(["water"]);
    expect(filtrarEstilo(estilo).version).toBe(8);
  });
});

describe("carro em foco (D-100)", () => {
  const c = (id: string, extra: Partial<MarcadorMapa> = {}): MarcadorMapa => ({
    id,
    coord: MATURIN,
    tipo: "carro",
    ...extra,
  });
  const tu: MarcadorMapa = { id: "tu", coord: MATURIN, tipo: "voce" };

  it("o carro em foco fica acima dos outros carros e embaixo do Tú", () => {
    const entrada = [
      tu,
      c("foco", { destaque: true, secundario: true }),
      c("vem"),
      c("outra", { secundario: true }),
      c("saiu", { apagado: true }),
    ];
    expect(ordenarMarcadores(entrada).map((m) => m.id)).toEqual([
      "saiu",
      "outra",
      "vem",
      "foco",
      "tu",
    ]);
  });

  it("no nativo, o foco troca a key do carro e a do Tú (remontam por cima)", () => {
    const foco = c("a", { destaque: true });
    const todos = [foco, c("b"), tu];
    expect(chaveMarcador(foco, todos)).toBe("a*");
    expect(chaveMarcador(todos[1], todos)).toBe("b");
    expect(chaveMarcador(tu, todos)).toBe("tu:a");
    expect(chaveMarcador(tu, [c("a"), tu])).toBe("tu");
    // apagado não conta como foco
    const cinza = c("a", { destaque: true, apagado: true });
    expect(chaveMarcador(cinza, [cinza, tu])).toBe("a");
    expect(chaveMarcador(tu, [cinza, tu])).toBe("tu");
  });
});
