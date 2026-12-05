import { lerConfigTwilio, pedidoTwilio, textoAlerta, textoCodigo } from "./sms";

const cfg = {
  accountSid: "AC123",
  authToken: "segredo",
  smsDe: "MG999",
  whatsappDe: "+15550001111",
  whatsappTemplate: "HX777",
};

describe("textos do SMS", () => {
  it("sem acento (Movistar)", () => {
    expect(textoCodigo("123456")).toBe("Tu codigo de Puesto Ya es 123456");
    expect(textoAlerta(120, 150)).not.toMatch(/[áéíóúñ]/i);
  });
});

describe("pedidoTwilio", () => {
  it("SMS por Messaging Service", () => {
    const p = pedidoTwilio(cfg, {
      canal: "sms",
      para: "+584141234567",
      texto: "hola",
    });
    expect(p.url).toBe(
      "https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json",
    );
    const corpo = new URLSearchParams(p.init.body);
    expect(corpo.get("MessagingServiceSid")).toBe("MG999");
    expect(corpo.get("To")).toBe("+584141234567");
    expect(p.init.headers.Authorization).toBe(`Basic ${btoa("AC123:segredo")}`);
  });

  it("SMS por número usa From", () => {
    const p = pedidoTwilio(
      { ...cfg, smsDe: "+15550002222" },
      { canal: "sms", para: "+58", texto: "x" },
    );
    expect(new URLSearchParams(p.init.body).get("From")).toBe("+15550002222");
  });

  it("WhatsApp pelo template de autenticação", () => {
    const corpo = new URLSearchParams(
      pedidoTwilio(cfg, {
        canal: "whatsapp",
        para: "+584141234567",
        codigo: "654321",
      }).init.body,
    );
    expect(corpo.get("To")).toBe("whatsapp:+584141234567");
    expect(corpo.get("ContentSid")).toBe("HX777");
    expect(JSON.parse(corpo.get("ContentVariables")!)).toEqual({
      "1": "654321",
    });
  });

  it("falta de configuração vira erro, nunca envio pela metade", () => {
    expect(() => lerConfigTwilio(() => undefined)).toThrow(/obrigatórios/);
    expect(() =>
      pedidoTwilio(
        { ...cfg, whatsappTemplate: undefined },
        { canal: "whatsapp", para: "+58", codigo: "1" },
      ),
    ).toThrow(/WHATSAPP/);
  });
});
