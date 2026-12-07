import {
  distanciaM,
  type Embarque,
  marcadoresCH3,
  situacaoEmbarque,
  zoomCH3,
} from "../mapaChofer";

const carro = { lat: 9.745, lng: -63.183 };
const ap = (
  id: string,
  over: Partial<{
    nome: string | null;
    estado: "ativo" | "perto" | "chegando" | "fechado";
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

  it("zoom para caber o pino mais longe; sem pino, 15", () => {
    const z = (lat: number) =>
      zoomCH3(carro, marcadoresCH3(carro, [ap("a", { lat })], ""));
    expect(zoomCH3(carro, marcadoresCH3(carro, [], ""))).toBe(15);
    expect(z(9.749)).toBe(15); // ~440 m
    expect(z(9.755)).toBe(14); // ~1,1 km
    expect(z(9.765)).toBe(13); // ~2,2 km
    expect(z(9.785)).toBe(12); // ~4,4 km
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
    expect(zoomCH3(carro, ms)).toBe(16); // tudo a ≤ 250 m
    expect(
      marcadoresCH3(carro, [ap("a", { estado: "fechado" })], "", ela).map(
        (m) => m.id,
      ),
    ).toEqual(["carro"]);
  });
});
