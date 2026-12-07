// PY-316b · textos dos sinais de confiança (spec P3–P5, CH2, E1, C6, P5; D-047, D-082, D-083)
import { confianca } from "../es/confianca";
import { pasajero } from "../es/pasajero";

describe("confianca", () => {
  it("contador e Cuenta nueva", () => {
    expect(confianca.viajes(32)).toBe("32 viajes en Puesto Ya");
    expect(confianca.viajes(1)).toBe("1 viaje en Puesto Ya");
    expect(confianca.cuentaNueva).toBe("Cuenta nueva");
  });
  it("★ com vírgula decimal e uma casa", () => {
    expect(confianca.estrellas(4.8)).toBe("★ 4,8");
    expect(confianca.estrellas(4)).toBe("★ 4,0");
  });
  it("E1 com o nome e sem ele", () => {
    expect(confianca.e1.pergunta("José")).toBe("¿Qué tal el viaje con José?");
    expect(confianca.e1.anonimo("José")).toBe(
      "José no sabe quién lo calificó.",
    );
    expect(confianca.e1.pergunta(null)).toBe(
      "¿Qué tal el viaje con tu chofer?",
    );
    expect(confianca.e1.anonimo(null)).toBe(
      "Tu chofer no sabe quién lo calificó.",
    );
  });
  it("C6 do chofer", () => {
    expect(confianca.c6.calificacion(4.8, 23)).toBe(
      "Tu calificación: ★ 4,8 · 23 calificaciones",
    );
  });
  it("Compartir termina com o código da viagem (D-082)", () => {
    const a = {
      carro: "Malibu blanco",
      placa: "AB 123 CD",
      nome: "José",
      origem: "Zona Industrial",
      destino: "Centro",
      hora: "7:12 a. m.",
      esquina: "Av. Orinoco con Av. Juncal",
    };
    expect(pasajero.p5.textoCompartir({ ...a, codigo: "PY-4821" })).toBe(
      "Voy en un Malibu blanco, placa AB 123 CD, chofer José, letrero Zona Industrial → Centro. " +
        "Lo aparté a las 7:12 a. m. en Av. Orinoco con Av. Juncal con Puesto Ya. Viaje PY-4821.",
    );
    expect(pasajero.p5.textoCompartir(a)).not.toContain("Viaje");
  });
});
