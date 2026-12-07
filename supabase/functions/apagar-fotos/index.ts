// Edge apagar-fotos (PY-313, D-080). Chamada pelo banco (interno.chamar_apagar_fotos e o
// cron limpar-verificacoes) com o mesmo segredo da enviar-push no `x-segredo`.
// O Storage não deixa apagar por SQL: aqui a service role apaga pela API e confirma.
import { createClient } from "npm:@supabase/supabase-js@2";

import { segredoConfere } from "../_compartilhado/push.ts";

const get = (k: string) => Deno.env.get(k);
const SEGREDO = get("ENVIAR_PUSH_SEGREDO") ?? "";
if (!SEGREDO) throw new Error("ENVIAR_PUSH_SEGREDO ausente.");

const admin = createClient(
  get("SUPABASE_URL")!,
  get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

Deno.serve(async (req) => {
  if (!segredoConfere(req.headers.get("x-segredo"), SEGREDO)) {
    return new Response("segredo inválido", { status: 401 });
  }
  let total = 0;
  // até 5 voltas de 100: o resto fica para o cron
  for (let volta = 0; volta < 5; volta++) {
    const { data, error } = await admin.rpc("fotos_para_apagar", { p_limite: 100 });
    if (error) {
      console.error(`fotos_para_apagar: ${error.message}`);
      return new Response("falha ao listar", { status: 500 });
    }
    const caminhos = (data as { caminhos: string[] }).caminhos;
    if (caminhos.length === 0) break;
    const { error: erroApagar } = await admin.storage.from("verificacao").remove(caminhos);
    if (erroApagar) {
      console.error(`remove: ${erroApagar.message}`);
      return new Response("falha ao apagar", { status: 500 });
    }
    const { error: erroMarcar } = await admin.rpc("marcar_fotos_apagadas", { p_caminhos: caminhos });
    if (erroMarcar) console.error(`marcar_fotos_apagadas: ${erroMarcar.message}`);
    total += caminhos.length;
  }
  console.log(`apagar-fotos: ${total} foto(s)`);
  return new Response(JSON.stringify({ apagadas: total }), {
    headers: { "Content-Type": "application/json" },
  });
});
