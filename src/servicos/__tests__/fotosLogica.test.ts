// Fotos da verificação: redução (spec §5.2), caminho no bucket e o plano do [Enviar].
import {
  caminhoNoBucket,
  planoEnvio,
  reducao,
  tipoFalhaEnvio,
} from "../fotosLogica";

describe("fotosLogica", () => {
  it("reduz o lado maior a 1600 px, mantendo a proporção", () => {
    expect(reducao(4000, 3000)).toEqual({ width: 1600 });
    expect(reducao(3000, 4000)).toEqual({ height: 1600 });
    expect(reducao(1200, 900)).toBeNull();
  });
  it("caminho {usuario}/{verificacao}/{peca}.jpg", () => {
    expect(caminhoNoBucket("u1/v1", "selfie")).toBe("u1/v1/selfie.jpg");
  });
  it("sobe só o que o servidor não tem; falta no celular → refazer", () => {
    expect(
      planoEnvio(["selfie", "perfil"], ["cedula", "selfie", "perfil"]),
    ).toEqual({
      tipo: "subir",
      pecas: ["selfie", "perfil"],
    });
    expect(planoEnvio(["cedula", "perfil"], ["perfil"])).toEqual({
      tipo: "faltamNoCelular",
      pecas: ["cedula"],
    });
  });
  it("rede caída → Sin señal; o resto → erro do servidor", () => {
    expect(tipoFalhaEnvio(new TypeError("Network request failed"))).toBe(
      "semSinal",
    );
    expect(
      tipoFalhaEnvio({ message: "new row violates row-level security" }),
    ).toBe("erroServidor");
  });
});
