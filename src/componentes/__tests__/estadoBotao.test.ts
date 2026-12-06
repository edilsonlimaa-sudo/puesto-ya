import { estadoBotao } from "../estadoBotao";

describe("BotaoAcao: regra de sinal (R7, D-053)", () => {
  it('sem rede: desligado com "Sin señal. Intenta otra vez."', () => {
    expect(estadoBotao({ online: false, ocupado: false })).toEqual({
      ativo: false,
      aviso: "Sin señal. Intenta otra vez.",
    });
  });

  it("com rede: ligado e sem aviso", () => {
    expect(estadoBotao({ online: true, ocupado: false })).toEqual({
      ativo: true,
      aviso: null,
    });
  });

  it("rede ainda desconhecida: ligado", () => {
    expect(estadoBotao({ online: null, ocupado: false }).ativo).toBe(true);
  });

  it("enquanto a ação corre: desligado, sem aviso (um toque = uma chamada)", () => {
    expect(estadoBotao({ online: true, ocupado: true })).toEqual({
      ativo: false,
      aviso: null,
    });
  });

  it("desligado pela tela continua desligado", () => {
    expect(
      estadoBotao({ online: true, ocupado: false, desligado: true }).ativo,
    ).toBe(false);
  });

  it("sem sinal com o texto da tela, ou sem texto (a tela mostra o aviso dela) — PY-190", () => {
    expect(
      estadoBotao({
        online: false,
        ocupado: false,
        avisoSemSinal: "Sin señal. La lista puede estar vieja.",
      }),
    ).toEqual({
      ativo: false,
      aviso: "Sin señal. La lista puede estar vieja.",
    });
    expect(
      estadoBotao({ online: false, ocupado: false, avisoSemSinal: null }),
    ).toEqual({
      ativo: false,
      aviso: null,
    });
    expect(
      estadoBotao({ online: true, ocupado: false, avisoSemSinal: null }).ativo,
    ).toBe(true);
  });
});
