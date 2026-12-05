// Gera o .env.local do modo local (D-064, PY-300) a partir do `supabase status`
// e o supabase/.env das Edges (AMBIENTE=local, o segredo do Send SMS Hook e o da enviar-push,
// e a conta de serviço do FCM em base64 se existir supabase/fcm-conta-servico.json).
// Também grava no Vault do banco local a URL e o segredo da enviar-push (arq §7.1):
// rode de novo depois de todo `supabase db reset` (o reset apaga o Vault).
// O celular (Expo Go ou dev build) precisa do IP da rede; a web também funciona com ele.
// Uso: npm run env:local            → escolhe o IP da rede sozinho
//      npm run env:local -- 10.0.2.2 → força um host (ex.: emulador)
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";

function ipDaRede() {
  const candidatos = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal)
    .map((i) => i.address);
  // Prefere a rede de casa (192.168.x.x), depois qualquer outra privada.
  return (
    candidatos.find((ip) => ip.startsWith("192.168.")) ??
    candidatos.find((ip) => /^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(ip)) ??
    "127.0.0.1"
  );
}

// ── supabase/.env (Edges e hook da Auth) ─────────────────────────────────────
// O segredo do hook é gerado uma vez e mantido: trocar exige reiniciar o Supabase.
// Vem antes do `supabase status`: precisa existir ANTES do `supabase start` (o config.jsonc lê env(...)).
const ARQ_SUPABASE = "supabase/.env";
const atual = existsSync(ARQ_SUPABASE)
  ? readFileSync(ARQ_SUPABASE, "utf8")
  : "";
const segredo =
  atual.match(/^SEND_SMS_HOOK_SECRETS=(.+)$/m)?.[1] ??
  `v1,whsec_${randomBytes(32).toString("base64")}`;
const segredoPush =
  atual.match(/^ENVIAR_PUSH_SEGREDO=(.+)$/m)?.[1] ??
  randomBytes(32).toString("hex");
// Conta de serviço do Firebase (fora do git). Sem ela a enviar-push faz envio a seco.
const ARQ_FCM = "supabase/fcm-conta-servico.json";
const fcmB64 = existsSync(ARQ_FCM)
  ? Buffer.from(JSON.stringify(JSON.parse(readFileSync(ARQ_FCM, "utf8")))).toString("base64")
  : "";
const fcmAntes = atual.match(/^FCM_CONTA_SERVICO_B64=(.*)$/m)?.[1];
writeFileSync(
  ARQ_SUPABASE,
  [
    "# Gerado por `npm run env:local`. Fora do git. Só para o Supabase local.",
    "AMBIENTE=local",
    `SEND_SMS_HOOK_SECRETS=${segredo}`,
    `ENVIAR_PUSH_SEGREDO=${segredoPush}`,
    `FCM_CONTA_SERVICO_B64=${fcmB64}`,
    "",
  ].join("\n"),
);
console.log(fcmB64 ? "✔ FCM: conta de serviço lida." : "• FCM: sem supabase/fcm-conta-servico.json (envio a seco).");
console.log(
  atual.includes("ENVIAR_PUSH_SEGREDO") && fcmAntes === fcmB64
    ? "✔ supabase/.env mantido."
    : "✔ supabase/.env criado. Reinicie o Supabase (stop/start) para a Auth e as Edges lerem.",
);

// ── .env.local do app ──────────────────────────────────────────────────────
let status;
try {
  status = execSync("npx supabase status -o env", {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
} catch {
  console.error(
    "✖ O Supabase local não está rodando. Rode `npx supabase start` antes.",
  );
  process.exit(1);
}

const valores = Object.fromEntries(
  status
    .split(/\r?\n/)
    .map((linha) => linha.match(/^([A-Z_]+)="?(.*?)"?$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);

const host = process.argv[2] ?? ipDaRede();
const porta = new URL(valores.API_URL).port;

writeFileSync(
  ".env.local",
  [
    "# Gerado por `npm run env:local`. Fora do git. Não copie para outros ambientes.",
    "EXPO_PUBLIC_AMBIENTE=local",
    `EXPO_PUBLIC_SUPABASE_URL=http://${host}:${porta}`,
    `EXPO_PUBLIC_SUPABASE_ANON_KEY=${valores.ANON_KEY}`,
    "",
  ].join("\n"),
);

console.log(`✔ .env.local gravado (Supabase em http://${host}:${porta}).`);

// ── Vault do banco local: URL e segredo da enviar-push ─────────────────────
// Pelo stdin do psql do contêiner, para o segredo não aparecer na linha de comando.
// Do contêiner do banco, a API local é o host.docker.internal (Docker Desktop).
const URL_PUSH = `http://host.docker.internal:${porta}/functions/v1/enviar-push`;
try {
  execSync(
    "docker exec -i supabase_db_puestoya psql -U postgres -q -v ON_ERROR_STOP=1",
    {
      input: [
        "delete from vault.secrets where name in ('enviar_push_url', 'enviar_push_segredo');",
        `select vault.create_secret('${URL_PUSH}', 'enviar_push_url');`,
        `select vault.create_secret('${segredoPush}', 'enviar_push_segredo');`,
      ].join("\n"),
      stdio: ["pipe", "ignore", "inherit"],
    },
  );
  console.log("✔ Vault local: URL e segredo da enviar-push gravados.");
} catch {
  console.error("✖ Não consegui gravar o Vault local (supabase_db_puestoya).");
  process.exit(1);
}
