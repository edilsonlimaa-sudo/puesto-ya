// Acesso ao Supabase LOCAL para as ferramentas de teste (push:teste, cena).
// Só contas de teste (usuarios.teste) e as faixas das trilhas (0414 555 2001–2009 e
// 3001–3009, briefs §4). Nada daqui existe fora do modo local.
import { execFileSync } from "node:child_process";

const BANCO = [
  "exec",
  "-i",
  "supabase_db_puestoya",
  "psql",
  "-U",
  "postgres",
  "-q",
  "-v",
  "ON_ERROR_STOP=1",
];

/** Roda SQL no banco local; `colunas` devolve com cabeçalho. */
export function sql(texto, colunas = false) {
  return execFileSync(
    "docker",
    colunas ? [...BANCO, "-A", "-F", " | "] : [...BANCO, "-At"],
    {
      input: texto,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    },
  ).trim();
}

export const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

const FAIXA_TRILHAS = /^\+58414555[23]00[1-9]$/;

/** Telefone (+58…) → id do usuário. Só contas de teste ou das faixas das trilhas. */
export function uid(tel) {
  if (!tel) throw new Error("Falta o telefone (+58414…).");
  const id = sql(`select id from public.usuarios
                   where telefone = ${lit(tel)} and (teste or telefone ~ ${lit(FAIXA_TRILHAS.source)})`);
  if (!id)
    throw new Error(
      `Nenhuma conta de teste ou das trilhas com o telefone ${tel}.`,
    );
  return id;
}

/** Chama uma RPC pública como o usuário (testes.chamar) e devolve o JSON. */
export function comoUsuario(id, chamada) {
  const r = sql(`select testes.chamar(${lit(id)}, ${lit(chamada)})`);
  return r ? JSON.parse(r) : null;
}

export const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Mensagem curta do erro do psql/docker, para o terminal. */
export function mensagemDeErro(e) {
  const linhas = String(e.stderr || e.message).split("\n");
  return (
    linhas.find((l) => /ERRO|ERROR|Nenhuma|Falta|Uso|ocupad|sem /.test(l)) ??
    linhas[0]
  ).trim();
}
