// `npm run db:test`: o pgTAP no Supabase local, UM de cada vez entre todas as sessões.
//
// O `supabase test db` instala a extensão pgtap no começo e a remove no fim. Com o banco
// local compartilhado (base + trilhas, cada uma no seu worktree), duas execuções ao mesmo
// tempo se derrubam: a que termina primeiro tira o pgtap da outra ("function plan(integer)
// does not exist", "cache lookup failed"). Este cadeado é uma pasta no temp do sistema,
// o mesmo para todos os worktrees; quem chega depois espera a vez.
import { spawnSync, execSync } from "node:child_process";
import { mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CADEADO = join(tmpdir(), "puestoya-db-test.lock");
const ESPERA_MAX_MS = 15 * 60 * 1000;
const VELHO_MS = 10 * 60 * 1000; // dono que morreu sem soltar

function pegar() {
  const inicio = Date.now();
  let avisou = false;
  for (;;) {
    try {
      mkdirSync(CADEADO);
      writeFileSync(
        join(CADEADO, "dono"),
        `${process.pid} ${process.cwd()} ${new Date().toISOString()}`,
      );
      return;
    } catch {
      try {
        if (Date.now() - statSync(CADEADO).mtimeMs > VELHO_MS) {
          rmSync(CADEADO, { recursive: true, force: true });
          continue;
        }
      } catch {
        continue; // sumiu entre o mkdir e o stat: tenta de novo
      }
      if (Date.now() - inicio > ESPERA_MAX_MS) {
        console.error(`✖ Outro db:test segura ${CADEADO} há mais de 15 min.`);
        process.exit(1);
      }
      if (!avisou) {
        console.log("… outra sessão está rodando o pgTAP; esperando a vez");
        avisou = true;
      }
      execSync(
        process.platform === "win32" ? "ping -n 3 127.0.0.1 > nul" : "sleep 2",
      );
    }
  }
}

const soltar = () => rmSync(CADEADO, { recursive: true, force: true });

// o Supabase deste projeto precisa estar de pé (não sobe sozinho, D-064)
const status = spawnSync(process.execPath, ["scripts/supabase-rodando.mjs"], {
  stdio: "inherit",
});
if (status.status !== 0) process.exit(status.status ?? 1);

pegar();
let codigo = 1;
try {
  const r = spawnSync(
    "npx",
    ["supabase", "test", "db", ...process.argv.slice(2)],
    {
      stdio: "inherit",
      shell: process.platform === "win32",
    },
  );
  codigo = r.status ?? 1;
} finally {
  soltar();
}
process.exit(codigo);
