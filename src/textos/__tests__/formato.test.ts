import {
  aDistancia,
  decimal,
  horaCurta,
  metros,
  placa,
  telefone,
} from "../formato";
import { t } from "../es";

describe("formato", () => {
  it("distância arredondada a 50 m", () => {
    expect(aDistancia(612)).toBe("a 600 m");
    expect(aDistancia(626)).toBe("a 650 m");
    expect(aDistancia(20)).toBe("a 0 m");
  });

  it("a partir de 1.000 m, em km com vírgula", () => {
    expect(aDistancia(990)).toBe("a 1 km");
    expect(aDistancia(1000)).toBe("a 1 km");
    expect(metros(1260)).toBe("1,3 km");
  });

  it("vírgula decimal", () => {
    expect(decimal(4.8)).toBe("4,8");
    expect(decimal(5)).toBe("5");
  });

  it('placa "AB 123 CD"', () => {
    expect(placa("AB123CD")).toBe("AB 123 CD");
    expect(placa("ab-123 cd")).toBe("AB 123 CD");
    expect(placa("A12BC3")).toBe("A 12 BC 3");
  });

  it("telefone para exibir", () => {
    expect(telefone("+584141234567")).toBe("+58 414 123 4567");
    expect(telefone("123")).toBe("123");
  });
});

describe("textos com variáveis", () => {
  it("C1 e C2 mudam com o canal", () => {
    expect(t.c1.subtitulo("sms")).toBe(
      "Te mandamos un código por mensaje de texto.",
    );
    // espaços sem quebra no número (não parte a linha no meio do telefone)
    expect(t.c2.subtitulo("whatsapp", "+584141234567")).toBe(
      "Lo mandamos por WhatsApp al +58 414 123 4567.",
    );
  });
});

describe("horaCurta (C6)", () => {
  // horários montados na hora local do teste, como no celular
  const local = (h: number, m: number) =>
    new Date(2026, 11, 6, h, m).toISOString();
  it("12 horas com a. m. / p. m., como na spec", () => {
    expect(horaCurta(local(14, 15))).toBe("2:15 p. m.");
    expect(horaCurta(local(11, 5))).toBe("11:05 a. m.");
    expect(horaCurta(local(12, 0))).toBe("12:00 p. m.");
    expect(horaCurta(local(0, 30))).toBe("12:30 a. m.");
    expect(horaCurta("lixo")).toBe("");
  });
});
