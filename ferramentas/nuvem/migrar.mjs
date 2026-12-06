// Aplica na nuvem, pela Management API, as migrações que ainda faltam (D-073).
//   npm run nuvem:migrar              → mostra o que falta e aplica, uma por vez
//   npm run nuvem:migrar -- --ver     → só mostra o que falta
//   npm run nuvem:migrar -- --seed    → depois das migrações, roda o supabase/seed.sql (uma vez)
// Cada migração vai numa transação: se falhar, nada dela fica no banco e o script para.
// O registro é o mesmo da CLI (supabase_migrations.schema_migrations), então a lista
// bate com `supabase migration list` se um dia a conexão direta funcionar.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { RAIZ_PROJETO, sqlNuvem } from "./api.mjs";

const DIR = join(RAIZ_PROJETO, "supabase", "migrations");
const args = process.argv.slice(2);
const soVer = args.includes("--ver");
const comSeed = args.includes("--seed");

const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

async function aplicadas() {
  await sqlNuvem(`create schema if not exists supabase_migrations;
    create table if not exists supabase_migrations.schema_migrations (
      version text primary key, statements text[], name text);
    create table if not exists supabase_migrations.seed_files (
      path text primary key, hash text not null);`);
  const linhas = await sqlNuvem(
    "select version from supabase_migrations.schema_migrations",
  );
  return new Set(linhas.map((l) => l.version));
}

async function main() {
  const feitas = await aplicadas();
  const arquivos = readdirSync(DIR)
    .filter((f) => /^\d{14}_.+\.sql$/.test(f))
    .sort();
  const faltam = arquivos.filter((f) => !feitas.has(f.slice(0, 14)));
  console.log(
    `${arquivos.length} migrações no repo, ${feitas.size} na nuvem, ${faltam.length} faltando.`,
  );
  if (soVer) {
    faltam.forEach((f) => console.log(`  · ${f}`));
    return;
  }
  for (const f of faltam) {
    const versao = f.slice(0, 14);
    const nome = f.slice(15, -4);
    const sql = readFileSync(join(DIR, f), "utf8");
    process.stdout.write(`→ ${f} … `);
    try {
      await sqlNuvem(
        `begin;\n${sql}\n;\ninsert into supabase_migrations.schema_migrations (version, name) values (${lit(versao)}, ${lit(nome)});\ncommit;`,
      );
      console.log("ok");
    } catch (e) {
      console.log("FALHOU");
      console.error(`✖ ${e.message}`);
      console.error(
        "  Nada desta migração ficou no banco. Corrija e rode de novo.",
      );
      process.exit(1);
    }
  }
  if (comSeed) {
    const ja = await sqlNuvem(
      "select 1 from supabase_migrations.seed_files where path = 'supabase/seed.sql'",
    );
    if (ja.length) {
      console.log("seed.sql já foi aplicado antes; pulando.");
    } else {
      process.stdout.write("→ seed.sql … ");
      const sql = readFileSync(
        join(RAIZ_PROJETO, "supabase", "seed.sql"),
        "utf8",
      );
      await sqlNuvem(
        `begin;\n${sql}\n;\ninsert into supabase_migrations.seed_files (path, hash) values ('supabase/seed.sql', 'manual');\ncommit;`,
      );
      console.log("ok");
    }
  }
  console.log("✔ nuvem em dia.");
}

main().catch((e) => {
  console.error(`✖ ${e.message}`);
  process.exit(1);
});
