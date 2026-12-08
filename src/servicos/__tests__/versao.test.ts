import { textoVersao } from "../versao";

describe("rodapé da versão na C6", () => {
  it("rodando o que veio no APK: versão e build", () => {
    expect(
      textoVersao({
        versao: "1.0.0",
        build: "6",
        atualizacaoId: null,
        publicadaEm: null,
      }),
    ).toBe("Versión 1.0.0 (6)");
  });
  it("web/Expo Go: só a versão", () => {
    expect(
      textoVersao({
        versao: "1.0.0",
        build: null,
        atualizacaoId: null,
        publicadaEm: null,
      }),
    ).toBe("Versión 1.0.0");
  });
  it("com OTA: data de publicação e começo do id", () => {
    expect(
      textoVersao({
        versao: "1.0.0",
        build: "6",
        atualizacaoId: "01a2575e-3823-721e-bdbf-9613fa804f2d",
        publicadaEm: new Date(2026, 11, 8, 16, 5),
      }),
    ).toBe("Versión 1.0.0 (6) · act. 08/12 16:05 · 01a2575e");
  });
});
