import { digitosNacionais, mascarar, normalizarTelefone } from "./telefone";

describe("normalizarTelefone (spec C1)", () => {
  it.each([
    ["4141234567", "+584141234567"],
    ["0414-123 4567", "+584141234567"],
    ["+58 414 123 4567", "+584141234567"],
    ["584241234567", "+584241234567"],
    ["(0426) 123.45.67", "+584261234567"],
  ])("%s → %s", (entrada, e164) => {
    expect(normalizarTelefone(entrada)).toEqual({
      ok: true,
      e164,
      nacional: e164.slice(3),
    });
  });

  it("aceita os seis prefixos e só eles", () => {
    for (const p of ["412", "414", "416", "422", "424", "426"]) {
      expect(normalizarTelefone(`${p}1234567`).ok).toBe(true);
    }
    expect(normalizarTelefone("4111234567")).toEqual({
      ok: false,
      motivo: "prefixo",
    });
    expect(normalizarTelefone("2121234567")).toEqual({
      ok: false,
      motivo: "prefixo",
    });
  });

  it("incompleto enquanto faltam dígitos", () => {
    expect(normalizarTelefone("414123")).toEqual({
      ok: false,
      motivo: "incompleto",
    });
    expect(normalizarTelefone("")).toEqual({ ok: false, motivo: "incompleto" });
  });

  it("corta o que passa de 10 dígitos", () => {
    expect(digitosNacionais("41412345678")).toBe("4141234567");
  });
});

describe("mascarar", () => {
  it("esconde o meio do número nos logs", () => {
    expect(mascarar("+584141234567")).toBe("+58414***4567");
    expect(mascarar("584141234567")).toBe("+58414***4567");
  });
});
