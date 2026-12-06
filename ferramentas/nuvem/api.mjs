// SQL no Supabase da nuvem pela Management API (D-073). A VPN do fundador bloqueia a
// conexão direta ao Postgres (porta 5432/6543), então nada de `supabase db push`:
// tudo vai por HTTPS em POST /v1/projects/{ref}/database/query.
// O token e o ref ficam em supabase/.env.nuvem (fora do git); o token nunca é impresso.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ARQ = join(RAIZ, "supabase", ".env.nuvem");

function lerConfig() {
  if (!existsSync(ARQ)) throw new Error(`Falta ${ARQ}.`);
  const kv = Object.fromEntries(
    readFileSync(ARQ, "utf8")
      .split(/\r?\n/)
      .map((l) => l.match(/^([A-Z_]+)=(.*)$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2].trim()]),
  );
  const token = process.env.SUPABASE_ACCESS_TOKEN || kv.SUPABASE_ACCESS_TOKEN;
  const ref = process.env.SUPABASE_PROJECT_REF || kv.SUPABASE_PROJECT_REF;
  if (!token)
    throw new Error("SUPABASE_ACCESS_TOKEN vazio em supabase/.env.nuvem.");
  if (!ref)
    throw new Error("SUPABASE_PROJECT_REF vazio em supabase/.env.nuvem.");
  return { token, ref };
}

export const RAIZ_PROJETO = RAIZ;

/** Roda SQL na nuvem e devolve as linhas do último comando (ou lança com a mensagem do Postgres). */
export async function sqlNuvem(query) {
  const { token, ref } = lerConfig();
  const r = await fetch(
    `https://api.supabase.com/v1/projects/${ref}/database/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query }),
    },
  );
  const texto = await r.text();
  let corpo;
  try {
    corpo = JSON.parse(texto);
  } catch {
    corpo = texto;
  }
  if (!r.ok) {
    const msg =
      typeof corpo === "object" && corpo?.message
        ? corpo.message
        : String(texto).slice(0, 500);
    throw new Error(`API ${r.status}: ${msg}`);
  }
  return corpo;
}

/** Chama outro endpoint da Management API (ex.: secrets, config de auth). */
export async function apiNuvem(caminho, { metodo = "GET", corpo } = {}) {
  const { token, ref } = lerConfig();
  const r = await fetch(
    `https://api.supabase.com/v1/projects/${ref}${caminho}`,
    {
      method: metodo,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    },
  );
  const texto = await r.text();
  if (!r.ok)
    throw new Error(`API ${r.status} em ${caminho}: ${texto.slice(0, 500)}`);
  try {
    return JSON.parse(texto);
  } catch {
    return texto;
  }
}
