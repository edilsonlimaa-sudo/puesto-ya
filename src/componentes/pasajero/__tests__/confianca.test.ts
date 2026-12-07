import { estrelasCarro, linhaSinais, linhaViagens } from "../confianca";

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

describe("estrelasCarro (D-047, PY-326)", () => {
  it("com nota: ★ e vírgula decimal, sem quantidade", () => {
    expect(estrelasCarro({ calificacao: 4.8 })).toBe("★ 4,8");
    expect(estrelasCarro({ calificacao: 5 })).toBe("★ 5,0");
    expect(estrelasCarro({ calificacao: 4.65 })).toMatch(/^★ 4,[67]$/);
  });
  it("menos de 5 notas (null) ou servidor velho: nada, nem 'Nuevo'", () => {
    expect(estrelasCarro({ calificacao: null })).toBeNull();
    expect(estrelasCarro({})).toBeNull();
  });
});

describe("linhaSinais (P4 e P5)", () => {
  it("junta ★ e contador", () => {
    expect(linhaSinais({ calificacao: 4.6, viagens: 18 })).toBe(
      "★ 4,6 · 18 viajes en Puesto Ya",
    );
  });
  it("o que faltar sai", () => {
    expect(linhaSinais({ calificacao: null, viagens: 18 })).toBe(
      "18 viajes en Puesto Ya",
    );
    expect(linhaSinais({ calificacao: 4.8, viagens: 0 })).toBe("★ 4,8");
    expect(linhaSinais({ calificacao: null, viagens: 0 })).toBeNull();
  });
});
