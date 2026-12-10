// Simulador de choferes falsos (PY-029/PY-070, arq §12.3). SÓ contra o Supabase local.
//
//   npm run simulador               30 choferes andando nos traços de linhas/
//   npm run simulador -- --n 10     outra quantidade (até 99)
//   npm run simulador -- --limpar   apaga as contas falsas e sai
//
// Cada chofer é uma conta +58 414 555 90NN criada pela API de admin local e entra
// com um JWT assinado com o segredo local (sem SMS, sem o limite de logins). Chama
// as RPCs de verdade: salvar_perfil, salvar_carro, sair_a_rodar, ping (simulado),
// atualizar_rodar (sentido ao virar no fim do traço; assentos de vez em quando)
// e deixar_de_rodar no Ctrl+C. Responder pedidos (Sí/No/silêncio) entra com o PY-103.
// Os letreiros são de teste: o app nunca conhece rotas.
import { execSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  comprimentoM,
  type Linha,
  type Ponto,
  pontoAoLongo,
} from "../../src/servicos/simulacao.ts";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..", "..");

// ── Configuração do Supabase local ───────────────────────────────────────
interface Local {
  url: string;
  anon: string;
  servico: string;
  segredo: string;
}

function lerLocal(): Local {
  let bruto: string;
  try {
    bruto = execSync("npx supabase status -o json", {
      cwd: RAIZ,
      stdio: ["ignore", "pipe", "ignore"],
    }).toString();
  } catch {
    throw new Error("Supabase local não está rodando (npx supabase status).");
  }
  const j = JSON.parse(bruto) as Record<string, string>;
  const url = j.API_URL;
  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(
      `O simulador só roda contra o Supabase local (veio ${host}).`,
    );
  }
  return {
    url,
    anon: j.ANON_KEY,
    servico: j.SERVICE_ROLE_KEY,
    segredo: j.JWT_SECRET,
  };
}

// ── JWT local (HS256) ────────────────────────────────────────────────────
function b64url(dados: string | Buffer): string {
  return Buffer.from(dados).toString("base64url");
}

function jwt(segredo: string, uid: string, telefone: string): string {
  const agora = Math.floor(Date.now() / 1000);
  const cab = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const corpo = b64url(
    JSON.stringify({
      sub: uid,
      role: "authenticated",
      aud: "authenticated",
      phone: telefone,
      iat: agora,
      exp: agora + 24 * 3600,
    }),
  );
  const ass = createHmac("sha256", segredo).update(`${cab}.${corpo}`).digest();
  return `${cab}.${corpo}.${b64url(ass)}`;
}

// ── Dados de teste ───────────────────────────────────────────────────────
const NOMES = [
  "José",
  "Carlos",
  "Luis",
  "Pedro",
  "Miguel",
  "Jesús",
  "Rafael",
  "Juan",
  "Jorge",
  "Ramón",
  "Ángel",
  "Daniel",
  "Víctor",
  "Manuel",
  "Héctor",
];
const MODELOS = [
  "Aveo",
  "Corolla",
  "Spark",
  "Fiesta",
  "Malibu",
  "Optra",
  "Century",
  "Caprice",
];
const CORES = ["blanco", "gris", "azul", "rojo", "negro", "plateado"];
/** Letreiro de teste para cada traço: [ponta no início, ponta no fim]. */
const PONTAS: Record<string, [string, string]> = {
  "centro-norte": ["Centro", "Los Guaritos"],
  "centro-este": ["Centro", "Tipuro"],
  "sur-centro": ["La Puente", "Centro"],
};

const sortear = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];

function placa(): string {
  const l = () => String.fromCharCode(65 + Math.floor(Math.random() * 26));
  const n = () => String(Math.floor(Math.random() * 10));
  return `${l()}${l()}${n()}${n()}${n()}${l()}${l()}`;
}

function carregarLinhas(): Linha[] {
  const pasta = join(AQUI, "linhas");
  return readdirSync(pasta)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const j = JSON.parse(readFileSync(join(pasta, f), "utf8")) as {
        id: string;
        nome: string;
        pontos: number[][];
      };
      return { ...j, pontos: j.pontos.map(([a, b]) => [a, b] as Ponto) };
    })
    .filter((l) => PONTAS[l.id]);
}

// ── Chamadas ─────────────────────────────────────────────────────────────
type Json = Record<string, unknown>;

async function rpc(
  cfg: Local,
  token: string,
  nome: string,
  args: Json,
): Promise<Json> {
  const r = await fetch(`${cfg.url}/rest/v1/rpc/${nome}`, {
    method: "POST",
    headers: {
      apikey: cfg.anon,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  const corpo = await r.text();
  if (!r.ok) throw new Error(`${nome} ${r.status}: ${corpo}`);
  return JSON.parse(corpo) as Json;
}

async function admin(
  cfg: Local,
  metodo: string,
  caminho: string,
  corpo?: Json,
) {
  return fetch(`${cfg.url}/auth/v1/admin/${caminho}`, {
    method: metodo,
    headers: {
      apikey: cfg.servico,
      Authorization: `Bearer ${cfg.servico}`,
      "Content-Type": "application/json",
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
}

/** uid fixo por número: rodar de novo reaproveita as contas. */
function uidFalso(i: number): string {
  return `00000000-0000-4000-8000-0000000090${String(i).padStart(2, "0")}`;
}
function telefoneFalso(i: number): string {
  return `+5841455590${String(i).padStart(2, "0")}`;
}

// ── Um chofer ────────────────────────────────────────────────────────────
interface Chofer {
  i: number;
  uid: string;
  token: string;
  linha: Linha;
  total: number;
  velKmh: number;
  /** metros já andados no ciclo de ida e volta, no instante `em` */
  base: number;
  em: number;
  indo: boolean | null;
  proximoPing: number;
  ultimoTs: number;
}

function onde(c: Chofer, agora: number): { p: Ponto; indo: boolean } {
  const andado = c.base + (((agora - c.em) / 1000) * c.velKmh) / 3.6;
  const ciclo = 2 * c.total;
  const no = andado % ciclo;
  const indo = no <= c.total;
  return { p: pontoAoLongo(c.linha.pontos, indo ? no : ciclo - no), indo };
}

async function preparar(cfg: Local, i: number, linha: Linha): Promise<Chofer> {
  const uid = uidFalso(i);
  const tel = telefoneFalso(i);
  const r = await admin(cfg, "POST", "users", {
    id: uid,
    phone: tel,
    phone_confirm: true,
  });
  if (!r.ok && r.status !== 422) {
    throw new Error(`criar ${tel}: ${r.status} ${await r.text()}`);
  }
  const token = jwt(cfg.segredo, uid, tel.slice(1));
  await rpc(cfg, token, "salvar_perfil", {
    p_nome: sortear(NOMES),
    p_papel: "chofer",
    p_aceito: true,
  });
  // com sessão rodando volta {ok:false, erro:'rodando'}: fica o carro que já tinha
  await rpc(cfg, token, "salvar_carro", {
    p_modelo: sortear(MODELOS),
    p_cor: sortear(CORES),
    p_placa: placa(),
    p_puestos: 4,
    p_declaracao: true,
  });
  // D-080: chofer falso já aprovado (com `verificacao_obrigatoria` = 1, quem não está
  // aprovado recebe `nao_aprovado` no sair_a_rodar). Service role, só no local.
  const ap = await fetch(`${cfg.url}/rest/v1/usuarios?id=eq.${uid}`, {
    method: "PATCH",
    headers: {
      apikey: cfg.servico,
      Authorization: `Bearer ${cfg.servico}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({ verificacao: "aprobada" }),
  });
  if (!ap.ok)
    throw new Error(`aprovar ${tel}: ${ap.status} ${await ap.text()}`);
  const total = comprimentoM(linha.pontos);
  const agora = Date.now();
  return {
    i,
    uid,
    token,
    linha,
    total,
    velKmh: 18 + Math.random() * 22,
    base: Math.random() * 2 * total,
    em: agora,
    indo: null,
    proximoPing: agora + Math.random() * 10_000, // espalha os primeiros pings
    ultimoTs: 0,
  };
}

async function sairARodar(cfg: Local, c: Chofer): Promise<void> {
  const { p, indo } = onde(c, Date.now());
  const [a, b] = PONTAS[c.linha.id];
  const r = await rpc(cfg, c.token, "sair_a_rodar", {
    p_ponta_a: a,
    p_ponta_b: b,
    p_sentido: indo ? "b" : "a",
    p_livres: 1 + Math.floor(Math.random() * 4),
    p_lat: p[0],
    p_lng: p[1],
  });
  if (r.ok !== true) throw new Error(`sair_a_rodar: ${JSON.stringify(r)}`);
  const s = (r.sessao ?? {}) as Json;
  // reabertura devolve a sessão que já existia: alinha o sentido com o movimento
  c.indo = s.sentido === "b";
  if (c.indo !== indo) {
    await rpc(cfg, c.token, "atualizar_rodar", {
      p_op: "sentido",
      p_dados: { confirmado: true },
    });
    c.indo = indo;
  }
}

async function pingar(cfg: Local, c: Chofer): Promise<void> {
  const agora = Math.max(Date.now(), c.ultimoTs + 1);
  c.ultimoTs = agora;
  const { p, indo } = onde(c, agora);

  // virou no fim do traço: o letreiro passa a apontar para a outra ponta
  if (c.indo !== null && indo !== c.indo) {
    await rpc(cfg, c.token, "atualizar_rodar", {
      p_op: "sentido",
      p_dados: { confirmado: true },
    });
    c.indo = indo;
  }

  const r = await rpc(cfg, c.token, "ping", {
    p_lat: p[0],
    p_lng: p[1],
    p_vel_kmh: c.velKmh,
    p_precisao_m: 10,
    p_ts_cliente: new Date(agora).toISOString(),
    p_simulado: true,
  });
  if (r.ok !== true) {
    console.warn(`[${c.i}] ping recusado: ${r.erro}`);
    c.proximoPing = Date.now() + 20_000;
    return;
  }
  if (r.sessao_estado === "fora") {
    await sairARodar(cfg, c);
    c.proximoPing = Date.now() + 3_000;
    return;
  }
  c.proximoPing =
    Date.now() + Math.max(3, Number(r.proximo_intervalo) || 20) * 1000;

  // de vez em quando alguém sobe ou desce (a grade só conta quem tem livre, D-069)
  if (Math.random() < 0.04) {
    const mov =
      Number(r.livres) > 0 && Math.random() < 0.6 ? "montou" : "baixou";
    await rpc(cfg, c.token, "atualizar_rodar", {
      p_op: "assentos",
      p_dados: { mov, origem: "tela" },
    });
  }
}

// ── Principal ────────────────────────────────────────────────────────────
function argNumero(nome: string, padrao: number): number {
  const i = process.argv.indexOf(nome);
  return i >= 0 ? Number(process.argv[i + 1]) : padrao;
}

async function limpar(cfg: Local): Promise<void> {
  let n = 0;
  for (let i = 1; i <= 99; i++) {
    const r = await admin(cfg, "DELETE", `users/${uidFalso(i)}`);
    if (r.ok) n++;
  }
  console.log(`${n} contas falsas apagadas.`);
}

async function main(): Promise<void> {
  const cfg = lerLocal();
  if (process.argv.includes("--limpar")) return limpar(cfg);

  const n = Math.min(99, Math.max(1, argNumero("--n", 30)));
  const linhas = carregarLinhas();
  if (linhas.length === 0) throw new Error("nenhum traço em linhas/");

  const choferes: Chofer[] = [];
  for (let i = 1; i <= n; i++) {
    const c = await preparar(cfg, i, linhas[(i - 1) % linhas.length]);
    await sairARodar(cfg, c);
    choferes.push(c);
  }
  console.log(
    `${n} choferes falsos rodando em ${linhas.map((l) => l.id).join(", ")}. Ctrl+C para parar.`,
  );

  let parando = false;
  const parar = async () => {
    if (parando) return;
    parando = true;
    console.log("\nDeixando de rodar…");
    await Promise.allSettled(
      choferes.map((c) =>
        rpc(cfg, c.token, "deixar_de_rodar", { p_confirmado: true }),
      ),
    );
    process.exit(0);
  };
  process.on("SIGINT", () => void parar());
  process.on("SIGTERM", () => void parar());

  let pings = 0;
  let falhas = 0;
  const ocupados = new Set<number>();
  setInterval(() => {
    const agora = Date.now();
    for (const c of choferes) {
      if (parando || ocupados.has(c.i) || c.proximoPing > agora) continue;
      ocupados.add(c.i);
      pingar(cfg, c)
        .then(() => pings++)
        .catch((e: unknown) => {
          falhas++;
          c.proximoPing = Date.now() + 20_000;
          console.warn(`[${c.i}]`, e instanceof Error ? e.message : e);
        })
        .finally(() => ocupados.delete(c.i));
    }
  }, 1000);
  setInterval(() => console.log(`pings: ${pings} · falhas: ${falhas}`), 60_000);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
