// Mensagens e pedido à Twilio (arq §8.2, D-055). Puro: a Edge faz o fetch.
// Sem acento no SMS (a Movistar troca acentos por "?").

export type Canal = "sms" | "whatsapp";

export function textoCodigo(codigo: string): string {
  return `Tu codigo de Puesto Ya es ${codigo}`;
}

/** Alerta ao fundador (contato_alerta) quando os SMS da hora passam de 80% do teto. */
export function textoAlerta(enviados: number, teto: number): string {
  return `Puesto Ya: ${enviados} SMS en la ultima hora. Tope: ${teto}.`;
}

export type ConfigTwilio = {
  accountSid: string;
  authToken: string;
  smsDe?: string; // número ou Messaging Service (MG…)
  whatsappDe?: string; // número aprovado pela Meta
  whatsappTemplate?: string; // ContentSid (HX…) do template de autenticação
};

export function lerConfigTwilio(
  get: (chave: string) => string | undefined,
): ConfigTwilio {
  const accountSid = get("TWILIO_ACCOUNT_SID");
  const authToken = get("TWILIO_AUTH_TOKEN");
  if (!accountSid || !authToken) {
    throw new Error(
      "TWILIO_ACCOUNT_SID e TWILIO_AUTH_TOKEN são obrigatórios fora do modo local.",
    );
  }
  return {
    accountSid,
    authToken,
    smsDe: get("TWILIO_SMS_DE"),
    whatsappDe: get("TWILIO_WHATSAPP_DE"),
    whatsappTemplate: get("TWILIO_WHATSAPP_TEMPLATE"),
  };
}

export type Envio =
  | { canal: "sms"; para: string; texto: string }
  | { canal: "whatsapp"; para: string; codigo: string };

/** Monta o POST da API de mensagens da Twilio. */
export function pedidoTwilio(
  cfg: ConfigTwilio,
  envio: Envio,
): {
  url: string;
  init: { method: "POST"; headers: Record<string, string>; body: string };
} {
  const corpo = new URLSearchParams();
  if (envio.canal === "sms") {
    if (!cfg.smsDe) throw new Error("TWILIO_SMS_DE ausente.");
    corpo.set("To", envio.para);
    corpo.set(
      cfg.smsDe.startsWith("MG") ? "MessagingServiceSid" : "From",
      cfg.smsDe,
    );
    corpo.set("Body", envio.texto);
  } else {
    if (!cfg.whatsappDe || !cfg.whatsappTemplate) {
      throw new Error(
        "TWILIO_WHATSAPP_DE e TWILIO_WHATSAPP_TEMPLATE ausentes.",
      );
    }
    corpo.set("To", `whatsapp:${envio.para}`);
    corpo.set("From", `whatsapp:${cfg.whatsappDe}`);
    corpo.set("ContentSid", cfg.whatsappTemplate);
    corpo.set("ContentVariables", JSON.stringify({ "1": envio.codigo }));
  }
  return {
    url: `https://api.twilio.com/2010-04-01/Accounts/${cfg.accountSid}/Messages.json`,
    init: {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${cfg.accountSid}:${cfg.authToken}`)}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: corpo.toString(),
    },
  };
}
