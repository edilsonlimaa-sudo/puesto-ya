// Carrega as esquinas de Maturín no Supabase LOCAL (PY-031; plano-local: só o recorte).
//   npm run osm:local
// Precisa de ferramentas/osm/dados/venezuela-latest.osm.pbf (fora do git; ver README).
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const DADOS = join(AQUI, "dados");
const PBF = join(DADOS, "venezuela-latest.osm.pbf");
const IMAGEM = "puestoya-osm";
const BANCO = "supabase_db_puestoya";
// Maturín e arredores (oeste, sul, leste, norte)
const BBOX = "-63.30,9.62,-63.05,9.88";

function rodar(cmd, args, opcoes = {}) {
  return execFileSync(cmd, args, { stdio: "inherit", ...opcoes });
}

if (!existsSync(PBF)) {
  console.error(`Falta ${PBF}. Veja ferramentas/osm/README.md.`);
  process.exit(1);
}
const containers = execFileSync("docker", [
  "ps",
  "--format",
  "{{.Names}}",
]).toString();
if (!containers.split(/\r?\n/).includes(BANCO)) {
  console.error(`O Supabase local (${BANCO}) não está rodando.`);
  process.exit(1);
}

console.log("1/3 imagem do extrator");
rodar("docker", ["build", "-q", "-t", IMAGEM, AQUI]);

console.log("2/3 extraindo o recorte de Maturín");
rodar("docker", [
  "run",
  "--rm",
  "-v",
  `${DADOS}:/dados`,
  IMAGEM,
  "/dados/venezuela-latest.osm.pbf",
  "/dados/maturin",
  // com "=": a bbox começa com "-" e o argparse a tomaria por opção
  `--bbox=${BBOX}`,
]);

console.log("3/3 carregando no banco local");
for (const f of ["cruzamentos.csv", "ruas.csv"]) {
  rodar("docker", ["cp", join(DADOS, "maturin", f), `${BANCO}:/tmp/${f}`]);
}
// \copy lê o arquivo pelo psql do contêiner: o COPY do servidor exige superusuário
rodar(
  "docker",
  [
    "exec",
    "-i",
    BANCO,
    "psql",
    "-U",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
    "-q",
    "-1",
  ],
  {
    input: [
      "truncate public.cruzamentos, public.ruas;",
      "\\copy public.cruzamentos (id, geo, rua_1, rua_2) from '/tmp/cruzamentos.csv' with (format csv)",
      "\\copy public.ruas (id, geo, nome) from '/tmp/ruas.csv' with (format csv)",
      "analyze public.cruzamentos;",
      "analyze public.ruas;",
    ].join("\n"),
    stdio: ["pipe", "inherit", "inherit"],
  },
);
rodar("docker", [
  "exec",
  BANCO,
  "psql",
  "-U",
  "postgres",
  "-tAc",
  "select (select count(*) from public.cruzamentos) || ' cruzamentos, ' || " +
    "(select count(*) from public.ruas) || ' ruas no banco local'",
]);
