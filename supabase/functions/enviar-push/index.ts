// Edge enviar-push (arq §7.1, PY-024/PY-101). Chamada pelo banco (trigger da fila_push
// e cron repescar-push) com o segredo no `x-segredo`; reivindica os avisos e envia.
// Com a conta de serviço (FCM_CONTA_SERVICO_B64): FCM HTTP v1 de verdade, também no modo local.
// Sem ela, só no modo local: envio a seco (log + `fila_push.simulado`, D-064).
import { createClient } from "npm:@supabase/supabase-js@2";

import { lerAmbienteEdge } from "../_compartilhado/ambiente.ts";
import {
  type AvisoFila,
  classificarErroFcm,
  corpoTrocaToken,
  emLotes,
  jwtContaServico,
  lerContaServico,
  mensagemFcm,
  segredoConfere,
  type TokenGuardado,
  tokenAindaServe,
  ttlSegundos,
  urlEnvioFcm,
} from "../_compartilhado/push.ts";

const get = (k: string) => Deno.env.get(k);
const AMBIENTE = lerAmbienteEdge(get);
const SEGREDO = get("ENVIAR_PUSH_SEGREDO") ?? "";
if (!SEGREDO) throw new Error("ENVIAR_PUSH_SEGREDO ausente.");
const CONTA = lerContaServico(get("FCM_CONTA_SERVICO_B64"));
console.log(
  CONTA
    ? `enviar-push: FCM ligado (projeto ${CONTA.project_id})`
    : `enviar-push: sem conta de serviço${AMBIENTE === "local" ? " (envio a seco)" : ""}`,
);

const admin = createClient(
  get("SUPABASE_URL")!,
  get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

async function marcar(id: number, ok: boolean, erro?: string, simulado = false) {
  const { error } = await admin.rpc("marcar_push", {
    p_id: id,
    p_ok: ok,
    p_erro: erro ?? null,
    p_simulado: simulado,
  });
  if (error) console.error(`marcar_push ${id}: ${error.message}`);
}

// ── OAuth: um access token por instância da Edge, renovado perto de vencer ──
let guardado: TokenGuardado | null = null;
let pedindo: Promise<string> | null = null;

async function accessToken(): Promise<string> {
  if (tokenAindaServe(guardado, Date.now())) return guardado.token;
  // um lote de 10 em paralelo pede um token só
  pedindo ??= (async () => {
    try {
      const jwt = await jwtContaServico(
        CONTA!,
        Math.floor(Date.now() / 1000),
        crypto.subtle,
      );
      const r = await fetch(CONTA!.token_uri, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: corpoTrocaToken(jwt),
      });
      const corpo = await r.json().catch(() => ({}));
      if (!r.ok || !corpo.access_token) {
        throw new Error(`OAuth_${r.status} ${corpo.error ?? ""}`.trim());
      }
      guardado = {
        token: corpo.access_token,
        venceMs: Date.now() + (corpo.expires_in ?? 3600) * 1000,
      };
      return guardado.token;
    } finally {
      pedindo = null;
    }
  })();
  return pedindo;
}

async function enviarFcm(token: string, a: AvisoFila, ttl: number) {
  const r = await fetch(urlEnvioFcm(CONTA!.project_id), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(mensagemFcm(token, a, ttl)),
  });
  if (r.ok) return marcar(a.id, true);
  const corpo = await r.json().catch(() => ({}));
  if (r.status === 401) guardado = null; // token do OAuth recusado: pede outro na próxima
  const erro = classificarErroFcm(r.status, corpo);
  console.error(`push ${a.id} ${a.tipo}: ${erro}`);
  return marcar(a.id, false, erro);
}

async function enviar(a: AvisoFila): Promise<void> {
  if (!a.token) return marcar(a.id, false, "sem_token");
  const ttl = ttlSegundos(a.vence_em, Date.now());
  if (ttl === 0) return marcar(a.id, false, "vencido");
  if (CONTA) return enviarFcm(a.token, a, ttl);
  // sem conta de serviço só chega aqui no modo local (o Deno.serve barra o resto)
  console.log(
    `[LOCAL] push a seco ${a.tipo} entidade=${a.envelope.entidade_id ?? "-"} ttl=${ttl}s`,
  );
  return marcar(a.id, true, undefined, true);
}

Deno.serve(async (req) => {
  if (!segredoConfere(req.headers.get("x-segredo"), SEGREDO)) {
    return new Response("segredo inválido", { status: 401 });
  }
  if (!CONTA && AMBIENTE !== "local") {
    // sem a chave fora do local: não reivindica nada, a fila espera (repescar-push tenta de novo)
    return new Response("FCM sem conta de serviço", { status: 501 });
  }
  let total = 0;
  // até 5 voltas de 50: o que sobrar fica para a próxima chamada
  for (let volta = 0; volta < 5; volta++) {
    const { data, error } = await admin.rpc("reivindicar_push", {
      p_limite: 50,
    });
    if (error) {
      console.error(`reivindicar_push: ${error.message}`);
      return new Response("falha ao reivindicar", { status: 500 });
    }
    const avisos = (data as { avisos: AvisoFila[] }).avisos;
    if (avisos.length === 0) break;
    for (const lote of emLotes(avisos, 10)) {
      await Promise.all(
        lote.map((a) =>
          enviar(a).catch((e) =>
            marcar(a.id, false, (e as Error).message.slice(0, 200)),
          ),
        ),
      );
    }
    total += avisos.length;
  }
  return new Response(JSON.stringify({ enviados: total }), {
    headers: { "Content-Type": "application/json" },
  });
});
