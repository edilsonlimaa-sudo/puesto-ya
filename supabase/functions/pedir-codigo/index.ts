// Edge pedir-codigo (arq §8.2, PY-047): aplica os limites e só então pede o código à Auth.
// Sem JWT (verify_jwt = false no config): a pessoa ainda não tem conta.
// Resposta sempre 200 para erro de negócio: {ok:true, canal} | {ok:false, erro}
//   erro: 'numero_invalido' | 'limite' | 'teto'; 5xx → o app mostra "Algo falló…".
import { createClient } from "npm:@supabase/supabase-js@2";

import { lerAmbienteEdge } from "../_compartilhado/ambiente.ts";
import {
  lerConfigTwilio,
  pedidoTwilio,
  textoAlerta,
} from "../_compartilhado/sms.ts";
import { mascarar, normalizarTelefone } from "../_compartilhado/telefone.ts";

const get = (k: string) => Deno.env.get(k);
const AMBIENTE = lerAmbienteEdge(get);
const admin = createClient(
  get("SUPABASE_URL")!,
  get("SUPABASE_SERVICE_ROLE_KEY")!,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

type Liberacao = {
  ok: boolean;
  erro?: string;
  canal?: string;
  alertar?: boolean;
  contato_alerta?: string;
  enviados?: number;
  teto?: number;
};

// Alerta ao fundador (D-055). Falhar aqui nunca derruba o pedido de código.
async function alertar(l: Liberacao): Promise<void> {
  const texto = textoAlerta(l.enviados ?? 0, l.teto ?? 0);
  if (AMBIENTE === "local") {
    console.log(`[LOCAL] alerta ao fundador: ${texto}`);
    return;
  }
  try {
    const p = pedidoTwilio(lerConfigTwilio(get), {
      canal: "sms",
      para: l.contato_alerta ?? "",
      texto,
    });
    const r = await fetch(p.url, p.init);
    if (!r.ok) console.error(`alerta sms_teto: Twilio ${r.status}`);
  } catch (e) {
    console.error(`alerta sms_teto: ${(e as Error).message}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, erro: "servidor" }, 405);

  let corpo: { telefone?: unknown; instalacao_id?: unknown; canal?: unknown };
  try {
    corpo = await req.json();
  } catch {
    return json({ ok: false, erro: "numero_invalido" });
  }

  const tel = normalizarTelefone(String(corpo.telefone ?? ""));
  if (!tel.ok) return json({ ok: false, erro: "numero_invalido" });
  const canal =
    corpo.canal === "sms" || corpo.canal === "whatsapp" ? corpo.canal : null;

  const { data, error } = await admin.rpc("otp_liberar", {
    p_telefone: tel.e164,
    p_instalacao_id: String(corpo.instalacao_id ?? ""),
    p_canal: canal,
  });
  if (error) {
    console.error(`otp_liberar ${mascarar(tel.e164)}: ${error.message}`);
    return json({ ok: false, erro: "servidor" }, 500);
  }
  const l = data as Liberacao;
  if (l.alertar) await alertar(l);
  if (!l.ok) return json({ ok: false, erro: l.erro });

  // A Auth gera o código e chama o hook-sms, que confere a liberação acima.
  const { error: erroAuth } = await admin.auth.signInWithOtp({
    phone: tel.e164,
  });
  if (erroAuth) {
    console.error(`signInWithOtp ${mascarar(tel.e164)}: ${erroAuth.message}`);
    return json({ ok: false, erro: "servidor" }, 502);
  }
  return json({ ok: true, canal: l.canal });
});
