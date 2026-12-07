import { linhaViagens } from "../confianca";

describe("linhaViagens (D-083, PY-325)", () => {
  it("plural e singular", () => {
    expect(linhaViagens({ viagens: 32 })).toBe("32 viajes en Puesto Ya");
    expect(linhaViagens({ viagens: 1 })).toBe("1 viaje en Puesto Ya");
  });
  it("com 0 a linha não aparece", () => {
    expect(linhaViagens({ viagens: 0 })).toBeNull();
  });
  it("servidor velho (sem o campo): nada", () => {
    expect(linhaViagens({})).toBeNull();
  });
});
