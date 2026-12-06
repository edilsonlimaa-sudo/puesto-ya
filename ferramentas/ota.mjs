// Publica um update OTA (EAS Update) para os APKs já instalados (arq §10).
//   npm run ota -- [canal] ["mensagem"]     canal: preview (padrão) ou production
// Só JS e textos. Mudou permissão, plugin, biblioteca nativa ou canal Android → build novo
// (o runtimeVersion por fingerprint impede o update de cair num APK incompatível).
//
// O bundle é montado nesta máquina: sem cuidado, o Expo leria o .env.local (Supabase
// local, EXPO_PUBLIC_AMBIENTE=local) e mandaria o celular para o banco errado. Por isso
// EXPO_NO_DOTENV=1 e as variáveis vêm só do ambiente do EAS com o mesmo nome do canal.
import { execFileSync, spawnSync } from "node:child_process";

const CANAIS = ["preview", "production"];
const [canal = "preview", ...resto] = process.argv.slice(2);
if (!CANAIS.includes(canal)) {
  console.error(`Canal inválido: ${canal}. Use ${CANAIS.join(" ou ")}.`);
  process.exit(1);
}
const mensagem =
  resto.join(" ").trim() ||
  execFileSync("git", ["log", "-1", "--pretty=%h %s"], {
    encoding: "utf8",
  }).trim();

const env = { ...process.env, EXPO_NO_DOTENV: "1" };
for (const k of Object.keys(env))
  if (k.startsWith("EXPO_PUBLIC_")) delete env[k];

// no Windows o npx só roda com shell, que junta os argumentos: aspas em cada um
const noWin = process.platform === "win32";
const arg = (a) => (noWin ? `"${a.replace(/"/g, '\\"')}"` : a);
const r = spawnSync(
  "npx",
  [
    "eas-cli",
    "update",
    "--channel",
    canal,
    "--environment",
    canal,
    "--platform",
    "android",
    "--message",
    mensagem,
    "--non-interactive",
  ].map(arg),
  { stdio: "inherit", env, shell: noWin },
);
process.exit(r.status ?? 1);
