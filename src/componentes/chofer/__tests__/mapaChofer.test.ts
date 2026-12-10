import {
  distanciaM,
  type Embarque,
  marcadoresCH3,
  situacaoEmbarque,
  enquadramentoCH3,
} from "../mapaChofer";

const carro = { lat: 9.745, lng: -63.183 };
const ap = (
  id: string,
  over: Partial<{
    nome: string | null;
    estado: "ativo" | "perto" | "chegou" | "fechado";
    lat: number | null;
    lng: number | null;
  }> = {},
) => ({
  id,
  nome: "María",
  estado: "ativo" as const,
  lat: 9.75,
  lng: -63.18,
  ...over,
});

describe("mapa da CH3 (D-076)", () => {
  it("o carro sem rótulo e um pino com o nome de cada passageira esperando", () => {
    expect(
      marcadoresCH3(
        carro,
        [ap("a"), ap("b", { nome: null, estado: "perto" })],
        "Pasajera",
      ),
    ).toEqual([
      { id: "carro", coord: carro, tipo: "carro" },
      {
        id: "a",
        coord: { lat: 9.75, lng: -63.18 },
        tipo: "voce",
        rotulo: "María",
      },
      {
        id: "b",
        coord: { lat: 9.75, lng: -63.18 },
        tipo: "voce",
        rotulo: "Pasajera",
      },
    ]);
  });

  it("apartado fechado ou sem esquina (servidor velho) não ganha pino", () => {
    const ms = marcadoresCH3(
      carro,
      [ap("a", { estado: "fechado" }), ap("b", { lat: null, lng: null })],
      "Pasajera",
    );
    expect(ms.map((m) => m.id)).toEqual(["carro"]);
  });

  it("enquadra o carro e os pinos no ritmo do chofer; sem pino, zoom fixo 15", () => {
    const so = enquadramentoCH3(marcadoresCH3(carro, [], ""));
    expect(so).toMatchObject({
      ids: ["carro"],
      zoomMax: 15,
      zoomMin: 15,
      marco: "",
    });
    const com = enquadramentoCH3(
      marcadoresCH3(carro, [ap("a", { lat: 9.749 })], ""),
    );
    expect(com.ids).toEqual(["carro", "a"]);
    expect(com.zoomMax).toBe(17);
    expect(com.zoomMin).toBeUndefined();
    expect(com.ritmoMs).toBe(10_000);
    expect(com.marco).toBe("a");
  });

  it("distância aproximada em metros", () => {
    expect(
      Math.round(distanciaM(carro, { lat: 9.755, lng: -63.183 }) / 10) * 10,
    ).toBe(1110);
  });
});

describe("embarque na CH3 (D-077)", () => {
  const e = (over: Partial<Embarque> = {}): Embarque => ({
    apartado_id: "a",
    lat: 9.7451,
    lng: -63.1831,
    precisao_m: 10,
    parou: false,
    em: "2026-12-06T12:00:00Z",
    recebidaMs: 1_000_000,
    ...over,
  });

  it("en vivo até 10 s; depois a última (e ao parar); some em 2 min", () => {
    expect(situacaoEmbarque(e(), 1_005_000)).toEqual({
      tipo: "vivo",
      coord: { lat: 9.7451, lng: -63.1831 },
    });
    expect(situacaoEmbarque(e(), 1_012_000)).toEqual({
      tipo: "ultima",
      coord: { lat: 9.7451, lng: -63.1831 },
      segundos: 12,
    });
    expect(situacaoEmbarque(e({ parou: true }), 1_001_000)?.tipo).toBe(
      "ultima",
    );
    expect(situacaoEmbarque(e(), 1_121_000)).toBeNull();
    expect(
      situacaoEmbarque(e({ lat: null, lng: null, parou: true }), 1_001_000),
    ).toBeNull();
    expect(situacaoEmbarque(undefined, 0)).toBeNull();
  });

  it("a bolinha dela entra no mapa só para apartado aberto, e o zoom chega a 16", () => {
    const ela = {
      a: { coord: { lat: 9.7455, lng: -63.183 }, rotulo: "María en vivo" },
    };
    const ms = marcadoresCH3(
      carro,
      [ap("a", { lat: 9.746, lng: -63.183 })],
      "Pasajera",
      ela,
    );
    expect(ms.map((m) => [m.id, m.tipo, m.rotulo])).toEqual([
      ["carro", "carro", undefined],
      ["a", "voce", "María"],
      ["a-ela", "gps", "María en vivo"],
    ]);
    expect(enquadramentoCH3(ms).ids).toEqual(["carro", "a", "a-ela"]);
    expect(
      marcadoresCH3(carro, [ap("a", { estado: "fechado" })], "", ela).map(
        (m) => m.id,
      ),
    ).toEqual(["carro"]);
  });
});
