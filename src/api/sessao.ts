// Trava de refresh único (arq §8.3, 07-revisao).
// Dois contextos JS (app na frente e task de fundo) renovando ao mesmo tempo
// queimam o refresh token um do outro. Quem pega a trava renova e grava a
// sessão; quem não pega espera 2 s (frente) ou pula (task) e relê a sessão.
//
// O AsyncStorage não tem "compare-and-set": quem escreve espera um pouco e
// relê; se a trava não é mais sua, outro contexto escreveu depois e venceu.

export interface Armazenamento {
  getItem(chave: string): Promise<string | null>;
  setItem(chave: string, valor: string): Promise<void>;
  removeItem(chave: string): Promise<void>;
}

export const CHAVE_TRAVA = "refresh_trava";
export const DURACAO_TRAVA_MS = 15_000;
export const ESPERA_FRENTE_MS = 2_000;
export const RENOVAR_ANTES_MS = 5 * 60_000;

interface Trava {
  dono: string;
  ate: number;
}

export interface OpcoesTrava {
  agora?: () => number;
  /** Espera entre escrever e reler a trava. */
  confirmarEmMs?: number;
  esperar?: (ms: number) => Promise<void>;
}

const esperarPadrao = (ms: number) =>
  new Promise<void>((r) => setTimeout(r, ms));

async function lerTrava(arm: Armazenamento): Promise<Trava | null> {
  const bruto = await arm.getItem(CHAVE_TRAVA);
  if (!bruto) return null;
  try {
    const t = JSON.parse(bruto) as Trava;
    return typeof t.dono === "string" && typeof t.ate === "number" ? t : null;
  } catch {
    return null;
  }
}

export async function pegarTrava(
  arm: Armazenamento,
  dono: string,
  opcoes: OpcoesTrava = {},
): Promise<boolean> {
  const agora = opcoes.agora ?? Date.now;
  const esperar = opcoes.esperar ?? esperarPadrao;
  const atual = await lerTrava(arm);
  if (atual && atual.dono !== dono && atual.ate > agora()) return false;
  await arm.setItem(
    CHAVE_TRAVA,
    JSON.stringify({ dono, ate: agora() + DURACAO_TRAVA_MS }),
  );
  await esperar(opcoes.confirmarEmMs ?? 50);
  return (await lerTrava(arm))?.dono === dono;
}

export async function soltarTrava(
  arm: Armazenamento,
  dono: string,
): Promise<void> {
  if ((await lerTrava(arm))?.dono === dono) await arm.removeItem(CHAVE_TRAVA);
}

/** Vence em menos de 5 min (ou já venceu)? `expiraEmSeg` é o `expires_at` da sessão. */
export function precisaRenovar(
  expiraEmSeg: number | undefined,
  agoraMs: number,
): boolean {
  if (expiraEmSeg === undefined) return false;
  return expiraEmSeg * 1000 - agoraMs < RENOVAR_ANTES_MS;
}

export type Contexto = "frente" | "tarefa";
export type ResultadoRenovacao = "renovou" | "releu" | "pulou";

export interface RenovarComTrava extends OpcoesTrava {
  arm: Armazenamento;
  dono: string;
  contexto: Contexto;
  /** Renova de verdade (supabase.auth.refreshSession). */
  renovar: () => Promise<void>;
  /** Relê a sessão do armazenamento (supabase.auth.getSession). */
  reler: () => Promise<void>;
}

export async function renovarComTrava(
  o: RenovarComTrava,
): Promise<ResultadoRenovacao> {
  const esperar = o.esperar ?? esperarPadrao;
  if (await pegarTrava(o.arm, o.dono, o)) {
    try {
      await o.renovar();
      return "renovou";
    } finally {
      await soltarTrava(o.arm, o.dono);
    }
  }
  if (o.contexto === "tarefa") {
    await o.reler(); // pula este ping; o próximo usa a sessão que o outro gravou
    return "pulou";
  }
  await esperar(ESPERA_FRENTE_MS);
  await o.reler();
  return "releu";
}
