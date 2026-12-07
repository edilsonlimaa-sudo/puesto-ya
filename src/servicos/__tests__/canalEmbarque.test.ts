import { juntarEmbarque, lerEmbarque } from "../canalLogica";

const pos = (over: Record<string, unknown> = {}) => ({
  apartado_id: "ap",
  lat: 9.7501,
  lng: -63.1801,
  precisao_m: 12,
  em: "2026-12-06T12:00:00Z",
  ...over,
});

describe("evento embarque do canal do chofer (D-077)", () => {
  it("lê a posição dela e o parou; recusa o resto", () => {
    expect(lerEmbarque(pos())).toEqual({ ...pos(), parou: false });
    expect(lerEmbarque(pos({ precisao_m: null }))?.precisao_m).toBeNull();
    expect(
      lerEmbarque({
        apartado_id: "ap",
        parou: true,
        em: "2026-12-06T12:00:05Z",
      }),
    ).toEqual({
      apartado_id: "ap",
      lat: null,
      lng: null,
      precisao_m: null,
      parou: true,
      em: "2026-12-06T12:00:05Z",
    });
    expect(lerEmbarque(pos({ lat: "9.75" }))).toBeNull();
    expect(lerEmbarque(pos({ em: "ontem" }))).toBeNull();
    expect(lerEmbarque(null)).toBeNull();
  });

  it("fica a mais nova; o parou guarda a última posição", () => {
    const a = lerEmbarque(pos())!;
    const b = lerEmbarque(pos({ lat: 9.7502, em: "2026-12-06T12:00:03Z" }))!;
    expect(juntarEmbarque(a, b)).toBe(b);
    expect(juntarEmbarque(b, a)).toBe(b); // fora de ordem
    const parou = lerEmbarque({
      apartado_id: "ap",
      parou: true,
      em: "2026-12-06T12:00:06Z",
    })!;
    expect(juntarEmbarque(b, parou)).toEqual({
      ...b,
      parou: true,
      em: parou.em,
    });
    expect(juntarEmbarque(undefined, parou)).toBe(parou);
  });
});
