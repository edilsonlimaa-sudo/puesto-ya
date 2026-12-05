// Gera o .env.local do modo local (D-064, PY-300) a partir do `supabase status`
// e o supabase/.env das Edges (AMBIENTE=local e o segredo do Send SMS Hook).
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
writeFileSync(
  ARQ_SUPABASE,
  [
    "# Gerado por `npm run env:local`. Fora do git. Só para o Supabase local.",
    "AMBIENTE=local",
    `SEND_SMS_HOOK_SECRETS=${segredo}`,
    "",
  ].join("\n"),
);
console.log(
  atual.includes("SEND_SMS_HOOK_SECRETS")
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
