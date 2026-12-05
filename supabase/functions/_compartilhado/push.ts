// Lógica pura da Edge enviar-push (arq §7.1, §7.2). Sem APIs do Deno: testada pelo Jest.

/** Uma linha devolvida por `reivindicar_push`. */
export interface AvisoFila {
  id: number;
  tipo: string;
  envelope: { entidade_id?: string } & Record<string, unknown>;
  vence_em: string;
  token: string | null;
}

/** TTL do FCM = vence_em − agora, em segundos inteiros (0 = já venceu: não envia). */
export function ttlSegundos(venceEm: string, agoraMs: number): number {
  const s = Math.floor((Date.parse(venceEm) - agoraMs) / 1000);
  return Number.isFinite(s) && s > 0 ? s : 0;
}

/**
 * Push só com dados (§7.2): o app escolhe o texto e o canal; o servidor nunca manda frase.
 * `collapse_key` = entidade: o FCM guarda só o aviso mais novo de cada pedido/apartado.
 */
export function mensagemFcm(token: string, aviso: AvisoFila, ttlS: number) {
  return {
    message: {
      token,
      data: { aviso: JSON.stringify(aviso.envelope) },
      android: {
        priority: "HIGH",
        ttl: `${ttlS}s`,
        collapse_key: String(aviso.envelope.entidade_id ?? aviso.id),
      },
    },
  };
}

/**
 * Erro do FCM HTTP v1 → código para `marcar_push`.
 * `UNREGISTERED` (token morto) é final e apaga o token; o resto tenta de novo (até 3).
 */
export function classificarErroFcm(status: number, corpo: unknown): string {
  const detalhes =
    (corpo as { error?: { details?: { errorCode?: string }[] } })?.error
      ?.details ?? [];
  if (detalhes.some((d) => d?.errorCode === "UNREGISTERED")) {
    return "UNREGISTERED";
  }
  if (status === 404) return "UNREGISTERED";
  return `FCM_${status}`;
}

/** Comparação em tempo constante do segredo que o banco manda no `x-segredo`. */
export function segredoConfere(
  recebido: string | null,
  esperado: string,
): boolean {
  if (!recebido || !esperado || recebido.length !== esperado.length) {
    return false;
  }
  let dif = 0;
  for (let i = 0; i < esperado.length; i++) {
    dif |= recebido.charCodeAt(i) ^ esperado.charCodeAt(i);
  }
  return dif === 0;
}

/** Divide em lotes de até `n` (a Edge envia até 10 em paralelo). */
export function emLotes<T>(itens: T[], n: number): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < itens.length; i += n) lotes.push(itens.slice(i, i + n));
  return lotes;
}

// ── FCM HTTP v1: conta de serviço e OAuth (arq §7.1) ──────────────────────
// A chave vem em base64 (FCM_CONTA_SERVICO_B64) para caber numa linha do supabase/.env.

export interface ContaServico {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri: string;
}

const ESCOPO_FCM = "https://www.googleapis.com/auth/firebase.messaging";

/** Lê a conta de serviço do base64; vazio, lixo ou incompleta = sem FCM (null). */
export function lerContaServico(b64: string | undefined): ContaServico | null {
  if (!b64 || b64.startsWith("env(")) return null;
  try {
    const c = JSON.parse(atob(b64.trim())) as Partial<ContaServico> & {
      type?: string;
    };
    if (
      c.type !== "service_account" ||
      !c.project_id ||
      !c.client_email ||
      !c.private_key?.includes("PRIVATE KEY")
    ) {
      return null;
    }
    return {
      project_id: c.project_id,
      client_email: c.client_email,
      private_key: c.private_key,
      token_uri: c.token_uri ?? "https://oauth2.googleapis.com/token",
    };
  } catch {
    return null;
  }
}

export function urlEnvioFcm(projectId: string): string {
  return `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`;
}

function base64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** PEM PKCS#8 ("BEGIN PRIVATE KEY") → bytes DER para o `importKey("pkcs8")`. */
export function pemParaDer(pem: string): Uint8Array<ArrayBuffer> {
  const corpo = pem
    .replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const bin = atob(corpo);
  const der = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) der[i] = bin.charCodeAt(i);
  return der;
}

/**
 * JWT RS256 que a conta de serviço troca por um access token (vale 1 h).
 * Recebe o `subtle` (Web Crypto) para rodar igual no Deno e no Jest.
 */
export async function jwtContaServico(
  conta: ContaServico,
  agoraS: number,
  subtle: SubtleCrypto,
): Promise<string> {
  const cod = new TextEncoder();
  const cabecalho = base64url(
    cod.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })),
  );
  const claims = base64url(
    cod.encode(
      JSON.stringify({
        iss: conta.client_email,
        scope: ESCOPO_FCM,
        aud: conta.token_uri,
        iat: agoraS,
        exp: agoraS + 3600,
      }),
    ),
  );
  const chave = await subtle.importKey(
    "pkcs8",
    pemParaDer(conta.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const assinatura = await subtle.sign(
    "RSASSA-PKCS1-v1_5",
    chave,
    cod.encode(`${cabecalho}.${claims}`),
  );
  return `${cabecalho}.${claims}.${base64url(new Uint8Array(assinatura))}`;
}

/** Corpo do POST no token_uri (grant jwt-bearer). */
export function corpoTrocaToken(jwt: string): string {
  return new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion: jwt,
  }).toString();
}

/** Access token guardado em memória; renova com 5 min de folga. */
export interface TokenGuardado {
  token: string;
  venceMs: number;
}
export function tokenAindaServe(
  t: TokenGuardado | null,
  agoraMs: number,
): t is TokenGuardado {
  return t !== null && t.venceMs - agoraMs > 5 * 60 * 1000;
}
