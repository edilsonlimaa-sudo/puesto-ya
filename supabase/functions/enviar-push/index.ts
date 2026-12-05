// Edge enviar-push (arq §7.1, PY-024/PY-101). Chamada pelo banco (trigger da fila_push
// e cron repescar-push) com o segredo no `x-segredo`; reivindica os avisos e envia.
// Modo local: não fala com o FCM; escreve o aviso no log da Edge e marca como enviado.
// FCM HTTP v1 de verdade: PY-024 parte FCM, depende do Firebase (N2).
import { createClient } from "npm:@supabase/supabase-js@2";

import { lerAmbienteEdge } from "../_compartilhado/ambiente.ts";
import {
  type AvisoFila,
  emLotes,
  segredoConfere,
  ttlSegundos,
} from "../_compartilhado/push.ts";

const get = (k: string) => Deno.env.get(k);
const AMBIENTE = lerAmbienteEdge(get);
const SEGREDO = get("ENVIAR_PUSH_SEGREDO") ?? "";
if (!SEGREDO) throw new Error("ENVIAR_PUSH_SEGREDO ausente.");

const admin = createClient(
  get("SUPABASE_URL")!,
  get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

async function marcar(id: number, ok: boolean, erro?: string) {
  const { error } = await admin.rpc("marcar_push", {
    p_id: id,
    p_ok: ok,
    p_erro: erro ?? null,
  });
  if (error) console.error(`marcar_push ${id}: ${error.message}`);
}

async function enviar(a: AvisoFila): Promise<void> {
  if (!a.token) return marcar(a.id, false, "sem_token");
  const ttl = ttlSegundos(a.vence_em, Date.now());
  if (ttl === 0) return marcar(a.id, false, "vencido");
  if (AMBIENTE === "local") {
    console.log(
      `[LOCAL] push ${a.tipo} entidade=${a.envelope.entidade_id ?? "-"} ttl=${ttl}s`,
    );
    return marcar(a.id, true);
  }
  // PY-024 parte FCM (N2): mensagemFcm + OAuth da conta de serviço + classificarErroFcm.
  throw new Error("FCM ainda não configurado (N2)");
}

Deno.serve(async (req) => {
  if (!segredoConfere(req.headers.get("x-segredo"), SEGREDO)) {
    return new Response("segredo inválido", { status: 401 });
  }
  if (AMBIENTE !== "local") {
    // sem FCM ainda: não reivindica nada, a fila espera (repescar-push tenta de novo)
    return new Response("FCM ainda não configurado (N2)", { status: 501 });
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
