// Edge hook-sms (arq §8.2, PY-048): Send SMS Hook da Auth.
// Só manda o código se a pedir-codigo liberou este telefone há < 60 s; senão recusa
// (quem chama a Auth direto, sem passar pelos limites, não recebe SMS).
// Modo local: não fala com a Twilio; escreve o código no log da Edge.
import { Webhook } from "npm:standardwebhooks@1.0.0";
import { createClient } from "npm:@supabase/supabase-js@2";

import { lerAmbienteEdge } from "../_compartilhado/ambiente.ts";
import {
  lerConfigTwilio,
  pedidoTwilio,
  textoCodigo,
} from "../_compartilhado/sms.ts";
import { mascarar } from "../_compartilhado/telefone.ts";

const get = (k: string) => Deno.env.get(k);
const AMBIENTE = lerAmbienteEdge(get);
const SEGREDO = (get("SEND_SMS_HOOK_SECRETS") ?? "").replace("v1,whsec_", "");
if (!SEGREDO) throw new Error("SEND_SMS_HOOK_SECRETS ausente.");

const admin = createClient(
  get("SUPABASE_URL")!,
  get("SUPABASE_SERVICE_ROLE_KEY")!,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);

// Formato de erro que a Auth entende (Auth Hooks).
function erro(status: number, message: string): Response {
  return new Response(
    JSON.stringify({ error: { http_code: status, message } }),
    {
      status,
      headers: { "Content-Type": "application/json" },
    },
  );
}

const OK = () =>
  new Response("{}", { headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const payload = await req.text();
  let dados: { user: { phone: string }; sms: { otp: string } };
  try {
    dados = new Webhook(SEGREDO).verify(
      payload,
      Object.fromEntries(req.headers),
    ) as typeof dados;
  } catch {
    return erro(401, "assinatura inválida");
  }

  const telefone = `+${dados.user.phone.replace(/\D/g, "")}`;
  const { data, error } = await admin.rpc("otp_consumir", {
    p_telefone: telefone,
  });
  if (error) {
    console.error(`otp_consumir ${mascarar(telefone)}: ${error.message}`);
    return erro(500, "falha ao conferir o pedido");
  }
  const r = data as { ok: boolean; canal?: "sms" | "whatsapp" };
  if (!r.ok) {
    console.warn(`código recusado (sem liberação) ${mascarar(telefone)}`);
    return erro(429, "pedido sem liberação");
  }

  if (AMBIENTE === "local") {
    console.log(`[LOCAL] código ${mascarar(telefone)}: ${dados.sms.otp}`);
    return OK();
  }

  try {
    const cfg = lerConfigTwilio(get);
    const p =
      r.canal === "whatsapp"
        ? pedidoTwilio(cfg, {
            canal: "whatsapp",
            para: telefone,
            codigo: dados.sms.otp,
          })
        : pedidoTwilio(cfg, {
            canal: "sms",
            para: telefone,
            texto: textoCodigo(dados.sms.otp),
          });
    const resp = await fetch(p.url, p.init);
    if (!resp.ok) {
      console.error(
        `Twilio ${resp.status} ${mascarar(telefone)}: ${await resp.text()}`,
      );
      return erro(502, "falha no envio");
    }
  } catch (e) {
    console.error(`envio ${mascarar(telefone)}: ${(e as Error).message}`);
    return erro(500, "falha no envio");
  }
  return OK();
});
