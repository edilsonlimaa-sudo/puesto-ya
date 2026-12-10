// Simulador de choferes falsos (PY-029/PY-070, arq §12.3). SÓ contra o Supabase local.
//
//   npm run simulador               30 choferes andando nos traços de linhas/
//   npm run simulador -- --n 10     outra quantidade (até 99)
//   npm run simulador -- --limpar   apaga as contas falsas e sai
//
// Cada chofer é uma conta +58 414 555 90NN criada pela API de admin local e entra
// com um JWT assinado com o segredo local (sem SMS, sem o limite de logins). Chama
// as RPCs de verdade: salvar_perfil, salvar_carro, meus_trayectos, criar_trayecto /
// entrar_trayecto (ya_existe), sair_a_rodar(trayecto_id, sentido…), ping (simulado),
// atualizar_rodar (sentido ao virar no fim do traço; assentos de vez em quando)
// e deixar_de_rodar no Ctrl+C. Responder pedidos (Sí/No/silêncio) entra com o PY-103.
// Os trayectos são de teste (D-090: quem cria é o chofer; o app nunca conhece rotas).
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
/** Trayecto de teste: ponta no início do traço, ponta no fim e "Pasa por". */
type Letreiro = [string, string, string | null];
/**
 * ~8 trayectos de teste sobre os 3 traços (PY-343). Alguns com "Pasa por"; "El Centro ⇄
 * Los Guaritos" é a grafia duplicada de "Centro ⇄ Los Guaritos", para testar a fusão
 * (painel.unir_trayectos, snippet K-6).
 */
const TRAYECTOS: Record<string, Letreiro[]> = {
  "centro-norte": [
    ["Centro", "Los Guaritos", "Av. Bolívar"],
    ["El Centro", "Los Guaritos", null],
    ["Centro", "Las Cocuizas", null],
  ],
  "centro-este": [
    ["Centro", "Tipuro", "Av. Raúl Leoni"],
    ["Terminal", "Tipuro", null],
  ],
  "sur-centro": [
    ["La Puente", "Centro", null],
    ["Zona Industrial", "Centro", "Av. Bicentenaria"],
    ["La Puente", "Mercado Viejo", null],
  ],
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
    .filter((l) => TRAYECTOS[l.id]);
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
  letreiro: Letreiro;
  /** trayecto (canônico) com que ele roda; o sentido "indo" é o do fim do traço */
  trayectoId: string;
  sentidoIndo: "a" | "b";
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

/** "Zona  Industrial " → "zona industrial", como o interno.normalizar. */
function normalizar(t: string): string {
  return t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

interface TrayectoJson {
  id: string;
  ponta_a: string;
  ponta_b: string;
}

/**
 * O trayecto do letreiro deste chofer: o que ele já tem; senão cria; com `ya_existe`
 * (outro chofer já criou, ou a grafia foi unida), entra no que existe. Devolve o id e o
 * sentido de quem vai do início para o fim do traço.
 */
async function garantirTrayecto(
  cfg: Local,
  token: string,
  linha: Linha,
  [a, b, pasa]: Letreiro,
): Promise<{ id: string; sentidoIndo: "a" | "b" }> {
  const orientar = (t: TrayectoJson) => {
    // na ordem inversa (ou unido invertido), "indo" é para a ponta_a
    const inverso =
      normalizar(t.ponta_a) === normalizar(b) ||
      normalizar(t.ponta_b) === normalizar(a);
    return { id: t.id, sentidoIndo: (inverso ? "a" : "b") as "a" | "b" };
  };
  const meus = ((await rpc(cfg, token, "meus_trayectos", {})).trayectos ??
    []) as TrayectoJson[];
  const par = [normalizar(a), normalizar(b)].sort().join("⇄");
  const meu = meus.find(
    (t) =>
      [normalizar(t.ponta_a), normalizar(t.ponta_b)].sort().join("⇄") === par,
  );
  if (meu) return orientar(meu);
  // o simulador usa um trayecto por chofer: abre vaga se sobrou algum de outra rodada
  for (const t of meus.slice(2)) {
    await rpc(cfg, token, "sair_trayecto", { p_id: t.id });
  }
  const [lat, lng] = linha.pontos[0];
  const r = await rpc(cfg, token, "criar_trayecto", {
    p_ponta_a: a,
    p_ponta_b: b,
    p_pasa_por: pasa,
    p_lat: lat,
    p_lng: lng,
  });
  if (r.ok === true) return orientar(r.trayecto as TrayectoJson);
  if (r.erro === "ya_existe") {
    const t = r.trayecto as TrayectoJson;
    const e = await rpc(cfg, token, "entrar_trayecto", { p_id: t.id });
    if (e.ok !== true) throw new Error(`entrar_trayecto: ${JSON.stringify(e)}`);
    return orientar(e.trayecto as TrayectoJson);
  }
  throw new Error(`criar_trayecto ${a} ⇄ ${b}: ${JSON.stringify(r)}`);
}

async function preparar(
  cfg: Local,
  i: number,
  linha: Linha,
  letreiro: Letreiro,
): Promise<Chofer> {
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
  const tr = await garantirTrayecto(cfg, token, linha, letreiro);
  const total = comprimentoM(linha.pontos);
  const agora = Date.now();
  return {
    i,
    uid,
    token,
    linha,
    letreiro,
    trayectoId: tr.id,
    sentidoIndo: tr.sentidoIndo,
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
  const volta = c.sentidoIndo === "a" ? "b" : "a";
  const r = await rpc(cfg, c.token, "sair_a_rodar", {
    p_trayecto_id: c.trayectoId,
    p_sentido: indo ? c.sentidoIndo : volta,
    p_livres: 1 + Math.floor(Math.random() * 4),
    p_lat: p[0],
    p_lng: p[1],
  });
  if (r.ok !== true) throw new Error(`sair_a_rodar: ${JSON.stringify(r)}`);
  const s = (r.sessao ?? {}) as Json;
  // reabertura devolve a sessão que já existia: alinha o sentido com o movimento
  c.indo = s.sentido === c.sentidoIndo;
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

  // virou no fim do traço: o sentido passa a apontar para a outra ponta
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
    const linha = linhas[(i - 1) % linhas.length];
    const doTraco = TRAYECTOS[linha.id];
    const letreiro =
      doTraco[Math.floor((i - 1) / linhas.length) % doTraco.length];
    const c = await preparar(cfg, i, linha, letreiro);
    await sairARodar(cfg, c);
    choferes.push(c);
  }
  console.log(
    `${n} choferes falsos rodando em ${new Set(choferes.map((c) => c.trayectoId)).size} trayectos (${linhas.map((l) => l.id).join(", ")}). Ctrl+C para parar.`,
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
