import { t } from "@/textos/es";

import {
  avisoNome,
  avisoPlaca,
  erroDoServidor,
  limitarPuestos,
  nomeValido,
  normalizarPlaca,
  placaValida,
} from "../cadastro";

describe("C3 · nome", () => {
  it("só letras (com acento), 1 a 20", () => {
    expect(nomeValido("María")).toBe(true);
    expect(nomeValido(" José ")).toBe(true);
    expect(nomeValido("María José")).toBe(false);
    expect(nomeValido("Ana2")).toBe(false);
    expect(nomeValido("a".repeat(21))).toBe(false);
  });

  it("avisa só quando há algo escrito", () => {
    expect(avisoNome("")).toBeNull();
    expect(avisoNome("Ana!")).toBe(t.c3.nomeInvalido);
  });
});

describe("C4 · placa e puestos", () => {
  it("maiúsculas sem espaço nem hífen", () => {
    expect(normalizarPlaca("ab 123-cd")).toBe("AB123CD");
  });

  it("6 a 7 letras e números", () => {
    expect(placaValida("AB123CD")).toBe(true);
    expect(placaValida("A12BC3")).toBe(true);
    expect(placaValida("AB12")).toBe(false);
    expect(placaValida("AB123CDE")).toBe(false);
  });

  it("símbolo avisa na hora; tamanho, ao sair do campo", () => {
    expect(avisoPlaca("AB1*", false)).toBe(t.c4.placaInvalida);
    expect(avisoPlaca("AB12", false)).toBeNull();
    expect(avisoPlaca("AB12", true)).toBe(t.c4.placaInvalida);
  });

  it("puestos de 1 a 6", () => {
    expect(limitarPuestos(0)).toBe(1);
    expect(limitarPuestos(7)).toBe(6);
    expect(limitarPuestos(4)).toBe(4);
  });
});

describe("erros do servidor", () => {
  it("cada campo com a frase da spec", () => {
    expect(erroDoServidor({ erro: "texto_bloqueado", campo: "nome" })).toEqual({
      campo: "nome",
      texto: t.c3.nomeBloqueado,
    });
    expect(
      erroDoServidor({ erro: "texto_bloqueado", campo: "modelo" }),
    ).toEqual({
      campo: "modelo",
      texto: t.geral.textoBloqueado,
    });
    expect(erroDoServidor({ erro: "invalido", campo: "placa" }).texto).toBe(
      t.c4.placaInvalida,
    );
    expect(erroDoServidor({ erro: "rodando" }).texto).toBe(t.c4.rodando);
    expect(erroDoServidor({ erro: "vencido" }).campo).toBe("geral");
  });
});
