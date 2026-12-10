import type { AlvoBusca } from "../tipos";
import {
  alvoDe,
  alvoDoCarro,
  alvosDoParam,
  alvosParaParam,
  pontasDoSentido,
  sentidoPara,
} from "../trayectos";

const ID = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const zi = {
  id: ID(1),
  ponta_a: "Zona Industrial",
  ponta_b: "Centro",
  pasa_por: null,
};

describe("sentido (igual ao servidor)", () => {
  it('"a" vai para a ponta_a; "b" vai para a ponta_b', () => {
    expect(pontasDoSentido(zi, "a")).toEqual({
      origem: "Centro",
      destino: "Zona Industrial",
    });
    expect(pontasDoSentido(zi, "b")).toEqual({
      origem: "Zona Industrial",
      destino: "Centro",
    });
    expect(sentidoPara(zi, "céntro")).toBe("b");
    expect(sentidoPara(zi, "Tipuro")).toBeNull();
  });
  it("alvoDe monta o par com as pontas", () => {
    expect(alvoDe(zi, "b")).toEqual({
      trayecto_id: ID(1),
      sentido: "b",
      ponta_origem: "Zona Industrial",
      ponta_destino: "Centro",
      pasa_por: null,
    });
  });
});

describe("alvos no parâmetro de rota (P1 → P2)", () => {
  const a1 = alvoDe(zi, "b");
  const a2 = alvoDe({ ...zi, id: ID(2) }, "b");
  it("ida e volta", () => {
    expect(alvosDoParam(alvosParaParam([a1, a2]))).toEqual([a1, a2]);
  });
  it("leva só os campos do alvo", () => {
    expect(
      alvosDoParam(alvosParaParam([{ ...a1, carros: 3 } as AlvoBusca])),
    ).toEqual([a1]);
    expect(alvosParaParam([{ ...a1, carros: 3 } as AlvoBusca])).not.toContain(
      "carros",
    );
  });
  it("até 3, sem repetidos", () => {
    const a3 = alvoDe({ ...zi, id: ID(3) }, "a");
    const a4 = alvoDe({ ...zi, id: ID(4) }, "a");
    expect(alvosDoParam(JSON.stringify([a1, a1, a2, a3, a4]))).toEqual([
      a1,
      a2,
      a3,
    ]);
  });
  it("lixo, vazio ou item inválido → []", () => {
    expect(alvosDoParam(undefined)).toEqual([]);
    expect(alvosDoParam("{")).toEqual([]);
    expect(alvosDoParam(JSON.stringify([{ ...a1, sentido: "x" }]))).toEqual([]);
    expect(alvosDoParam(JSON.stringify([{ ...a1, trayecto_id: "1" }]))).toEqual(
      [],
    );
  });
});

describe("alvoDoCarro (Lo de siempre com 2–3 alvos)", () => {
  const alvos: AlvoBusca[] = [
    alvoDe({ ...zi, id: ID(1) }, "b"),
    alvoDe(
      { id: ID(2), ponta_a: "Los Guaritos", ponta_b: "Centro", pasa_por: null },
      "b",
    ),
  ];
  it("as mesmas pontas do carro; senão o mesmo destino; senão o primeiro", () => {
    expect(
      alvoDoCarro(alvos, {
        ponta_origem: "los guaritos",
        ponta_destino: "CENTRO",
      })?.trayecto_id,
    ).toBe(ID(2));
    expect(
      alvoDoCarro(alvos, { ponta_origem: "Tipuro", ponta_destino: "Centro" })
        ?.trayecto_id,
    ).toBe(ID(1));
    expect(
      alvoDoCarro(alvos, { ponta_origem: "X", ponta_destino: "Y" })
        ?.trayecto_id,
    ).toBe(ID(1));
    expect(
      alvoDoCarro([], { ponta_origem: "X", ponta_destino: "Y" }),
    ).toBeNull();
  });
});
