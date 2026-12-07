import { distanciaFalada, porExtenso } from "../voz";

describe("voz: números por extenso (PY-113)", () => {
  it("distâncias da tela, arredondadas a 50 m", () => {
    expect(distanciaFalada(612)).toBe("seiscientos metros");
    expect(distanciaFalada(300)).toBe("trescientos metros");
    expect(distanciaFalada(150)).toBe("ciento cincuenta metros");
    expect(distanciaFalada(100)).toBe("cien metros");
    expect(distanciaFalada(950)).toBe("novecientos cincuenta metros");
    expect(distanciaFalada(10)).toBe("cincuenta metros");
  });

  it("de 1 km em diante, em quilômetros de meio em meio (D-075)", () => {
    expect(distanciaFalada(980)).toBe("un kilómetro");
    expect(distanciaFalada(1000)).toBe("un kilómetro");
    expect(distanciaFalada(1200)).toBe("un kilómetro");
    expect(distanciaFalada(1349)).toBe("un kilómetro y medio");
    expect(distanciaFalada(1500)).toBe("un kilómetro y medio");
    expect(distanciaFalada(2500)).toBe("dos kilómetros y medio");
    expect(distanciaFalada(3000)).toBe("tres kilómetros");
    expect(distanciaFalada(4800)).toBe("cinco kilómetros");
  });

  it("casos difíceis do espanhol", () => {
    expect(porExtenso(0)).toBe("cero");
    expect(porExtenso(1)).toBe("un");
    expect(porExtenso(16)).toBe("dieciséis");
    expect(porExtenso(21)).toBe("veintiún");
    expect(porExtenso(31)).toBe("treinta y un");
    expect(porExtenso(101)).toBe("ciento un");
    expect(porExtenso(555)).toBe("quinientos cincuenta y cinco");
    expect(porExtenso(21000)).toBe("veintiún mil");
    expect(porExtenso(100000)).toBe("cien mil");
    expect(porExtenso(999999)).toBe(
      "novecientos noventa y nueve mil novecientos noventa y nueve",
    );
  });
});
