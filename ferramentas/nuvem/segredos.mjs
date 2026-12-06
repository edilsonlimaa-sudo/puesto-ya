// Monta os segredos das Edges da nuvem (D-073) num arquivo temporário para o
// `supabase secrets set --env-file` e grava os gerados em supabase/.env.nuvem (fora do git).
// Nada é impresso: só os NOMES das variáveis.
//   node ferramentas/nuvem/segredos.mjs <arquivo-temporario-de-saida>
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { RAIZ_PROJETO } from "./api.mjs";

const lerKv = (arq) =>
  existsSync(arq)
    ? Object.fromEntries(
        readFileSync(arq, "utf8")
          .split(/\r?\n/)
          .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
          .filter(Boolean)
          .map((m) => [m[1], m[2].trim()]),
      )
    : {};

const ARQ_NUVEM = join(RAIZ_PROJETO, "supabase", ".env.nuvem");
const nuvem = lerKv(ARQ_NUVEM);
const local = lerKv(join(RAIZ_PROJETO, "supabase", ".env"));
const twilio = lerKv(join(RAIZ_PROJETO, "supabase", ".env.twilio"));

// gerados uma vez e mantidos (trocar exige reconfigurar a Auth e o Vault)
const extras = {};
if (!nuvem.NUVEM_SEND_SMS_HOOK_SECRETS) {
  extras.NUVEM_SEND_SMS_HOOK_SECRETS = `v1,whsec_${randomBytes(32).toString("base64")}`;
}
if (!nuvem.NUVEM_ENVIAR_PUSH_SEGREDO) {
  extras.NUVEM_ENVIAR_PUSH_SEGREDO = randomBytes(32).toString("hex");
}
if (Object.keys(extras).length) {
  const linhas = Object.entries(extras).map(([k, v]) => `${k}=${v}`);
  writeFileSync(
    ARQ_NUVEM,
    readFileSync(ARQ_NUVEM, "utf8").trimEnd() +
      "\n# Gerados por ferramentas/nuvem/segredos.mjs (Auth hook e Vault usam os mesmos)\n" +
      linhas.join("\n") +
      "\n",
  );
}
const n = { ...nuvem, ...extras };

const segredos = {
  AMBIENTE: "prod",
  SEND_SMS_HOOK_SECRETS: n.NUVEM_SEND_SMS_HOOK_SECRETS,
  ENVIAR_PUSH_SEGREDO: n.NUVEM_ENVIAR_PUSH_SEGREDO,
  FCM_CONTA_SERVICO_B64: local.FCM_CONTA_SERVICO_B64 ?? "",
  TWILIO_ACCOUNT_SID: twilio.TWILIO_ACCOUNT_SID ?? "",
  TWILIO_AUTH_TOKEN: twilio.TWILIO_AUTH_TOKEN ?? "",
  TWILIO_SMS_DE: twilio.TWILIO_SMS_DE ?? "",
};
const saida = process.argv[2];
if (!saida) throw new Error("Uso: node ferramentas/nuvem/segredos.mjs <saida>");
writeFileSync(
  saida,
  Object.entries(segredos)
    .filter(([, v]) => v !== "")
    .map(([k, v]) => `${k}=${v}`)
    .join("\n") + "\n",
);
const vazios = Object.entries(segredos)
  .filter(([, v]) => v === "")
  .map(([k]) => k);
console.log(
  `segredos: ${Object.keys(segredos)
    .filter((k) => !vazios.includes(k))
    .join(", ")}` +
    (vazios.length ? ` · vazios (não enviados): ${vazios.join(", ")}` : ""),
);
