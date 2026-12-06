// Prepara a nuvem depois das migrações (D-073), tudo pela Management API (sem conexão direta):
//   npm run nuvem:preparar -- esquinas   copia cruzamentos e ruas do banco LOCAL para a nuvem
//   npm run nuvem:preparar -- vault      URL e segredo da enviar-push no Vault da nuvem (arq §7.1)
//   npm run nuvem:preparar -- auth       login por telefone, hook de SMS e números de teste
// Segredos e códigos nunca são impressos.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { apiNuvem, RAIZ_PROJETO, sqlNuvem } from "./api.mjs";

const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

function kv(arq) {
  return Object.fromEntries(
    readFileSync(arq, "utf8")
      .split(/\r?\n/)
      .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2].trim()]),
  );
}
const nuvem = () => kv(join(RAIZ_PROJETO, "supabase", ".env.nuvem"));
const urlProjeto = () => `https://${nuvem().SUPABASE_PROJECT_REF}.supabase.co`;

async function esquinas() {
  // os dados vêm do banco local (importado do OSM por `npm run osm:local`)
  const dump = execFileSync(
    "docker",
    [
      "exec",
      "supabase_db_puestoya",
      "pg_dump",
      "-U",
      "postgres",
      "--data-only",
      "--column-inserts",
      "--no-owner",
      "--no-privileges",
      "-t",
      "public.cruzamentos",
      "-t",
      "public.ruas",
      "postgres",
    ],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  const linhas = dump
    .split(/\r?\n/)
    .filter((l) => l.startsWith("INSERT INTO public."));
  if (!linhas.length)
    throw new Error(
      "O banco local não tem esquinas: rode `npm run osm:local` antes.",
    );
  console.log(`${linhas.length} linhas do banco local.`);
  await sqlNuvem("delete from public.cruzamentos; delete from public.ruas;");
  const LOTE = 250;
  for (let i = 0; i < linhas.length; i += LOTE) {
    await sqlNuvem(`begin;\n${linhas.slice(i, i + LOTE).join("\n")}\ncommit;`);
    process.stdout.write(
      `  ${Math.min(i + LOTE, linhas.length)}/${linhas.length}\r`,
    );
  }
  const [c] = await sqlNuvem(
    "select (select count(*) from public.cruzamentos) cruzamentos, (select count(*) from public.ruas) ruas",
  );
  console.log(`\n✔ nuvem: ${c.cruzamentos} cruzamentos, ${c.ruas} ruas.`);
}

async function vault() {
  const n = nuvem();
  if (!n.NUVEM_ENVIAR_PUSH_SEGREDO)
    throw new Error("Falta NUVEM_ENVIAR_PUSH_SEGREDO (rode segredos.mjs).");
  await sqlNuvem(`delete from vault.secrets where name in ('enviar_push_url', 'enviar_push_segredo');
    select vault.create_secret(${lit(`${urlProjeto()}/functions/v1/enviar-push`)}, 'enviar_push_url');
    select vault.create_secret(${lit(n.NUVEM_ENVIAR_PUSH_SEGREDO)}, 'enviar_push_segredo');`);
  const linhas = await sqlNuvem(
    "select name from vault.decrypted_secrets where name like 'enviar_push_%' order by 1",
  );
  console.log(`✔ Vault: ${linhas.map((l) => l.name).join(", ")}`);
}

async function auth() {
  const n = nuvem();
  if (!n.NUVEM_SEND_SMS_HOOK_SECRETS)
    throw new Error("Falta NUVEM_SEND_SMS_HOOK_SECRETS (rode segredos.mjs).");
  // os números de teste e o código fixo vêm do config.jsonc local (nunca impressos)
  const cfg = JSON.parse(
    readFileSync(join(RAIZ_PROJETO, "supabase", "config.jsonc"), "utf8")
      .replace(/^\s*\/\/.*$/gm, "")
      .replace(/,(\s*[}\]])/g, "$1"),
  );
  const testOtp = Object.entries(cfg.auth.sms.test_otp ?? {})
    .map(([tel, cod]) => `${tel}=${cod}`)
    .join(",");
  const corpo = {
    external_phone_enabled: true,
    sms_otp_exp: cfg.auth.sms.otp_expiry ?? 600,
    sms_otp_length: 6,
    sms_max_frequency: 25,
    sms_template: "Tu codigo de Puesto Ya es {{ .Code }}",
    sms_test_otp: testOtp,
    sms_test_otp_valid_until: "2027-06-30T00:00:00Z",
    hook_send_sms_enabled: true,
    hook_send_sms_uri: `${urlProjeto()}/functions/v1/hook-sms`,
    hook_send_sms_secrets: n.NUVEM_SEND_SMS_HOOK_SECRETS,
    jwt_exp: cfg.auth.jwt_expiry ?? 3600,
    rate_limit_sms_sent: 300,
  };
  await apiNuvem("/config/auth", { metodo: "PATCH", corpo });
  const atual = await apiNuvem("/config/auth");
  console.log(
    `✔ Auth: telefone ${atual.external_phone_enabled ? "ligado" : "DESLIGADO"}, hook de SMS ${
      atual.hook_send_sms_enabled ? "ligado" : "DESLIGADO"
    }, ${testOtp ? testOtp.split(",").length : 0} números de teste.`,
  );
}

const passos = { esquinas, vault, auth };
const qual = process.argv[2];
if (!passos[qual]) {
  console.log("Uso: npm run nuvem:preparar -- esquinas | vault | auth");
  process.exit(1);
}
passos[qual]().catch((e) => {
  console.error(`✖ ${e.message}`);
  process.exit(1);
});
