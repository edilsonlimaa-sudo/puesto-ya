import { t } from "@/textos/es";

import {
  avisoNumero,
  formatarDigitando,
  linkReenvio,
  mensagemPedido,
  motivoFalha,
  numeroPronto,
} from "../login";

describe("C1", () => {
  it("formata enquanto digita", () => {
    expect(formatarDigitando("")).toBe("");
    expect(formatarDigitando("41")).toBe("41");
    expect(formatarDigitando("4141")).toBe("414 1");
    expect(formatarDigitando("4141234567")).toBe("414 123 4567");
  });

  it("prefixo errado avisa já no 3º dígito", () => {
    expect(avisoNumero("41", false)).toBeNull();
    expect(avisoNumero("411", false)).toBe(t.c1.prefixoInvalido);
    expect(avisoNumero("4141234567", true)).toBeNull();
  });

  it("incompleto só depois de sair do campo", () => {
    expect(avisoNumero("414123", false)).toBeNull();
    expect(avisoNumero("414123", true)).toBe(t.c1.incompleto);
    expect(avisoNumero("", true)).toBeNull();
  });

  it("botão liga só com 10 dígitos válidos", () => {
    expect(numeroPronto("414123456")).toBe(false);
    expect(numeroPronto("4111234567")).toBe(false);
    expect(numeroPronto("4141234567")).toBe(true);
  });

  it("cada erro da Edge tem a frase da spec", () => {
    expect(mensagemPedido("limite")).toBe(t.c1.limite);
    expect(mensagemPedido("teto")).toBe(t.c1.teto);
    expect(mensagemPedido("semSinal")).toBe(t.geral.semSinal);
    expect(mensagemPedido("servidor")).toBe(t.geral.erroServidor);
  });
});

describe("C2", () => {
  it("reenvio só depois de 30 s, pelo outro canal quando era WhatsApp", () => {
    expect(linkReenvio("sms", 29, 0)).toBeNull();
    expect(linkReenvio("sms", 30, 0)).toBe("outraVez");
    expect(linkReenvio("whatsapp", 30, 0)).toBe("porSms");
  });

  it("no 5º erro o reenvio aparece mesmo antes dos 30 s", () => {
    expect(linkReenvio("sms", 10, 4)).toBeNull();
    expect(linkReenvio("sms", 10, 5)).toBe("outraVez");
  });

  it("errado × vencido pelo relógio (10 min)", () => {
    expect(motivoFalha(599)).toBe("errado");
    expect(motivoFalha(600)).toBe("vencido");
  });
});
