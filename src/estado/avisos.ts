// Avisos do servidor (PY-111; arq §6.3, §7.2; D-057). Sem React Native aqui: o
// armazenamento chega por parâmetro (servicos/caixaAvisos.ts), para o Jest testar
// e para a task `aviso-fundo` (app no fundo ou morto) usar a mesma regra.
//
// - O conteúdo mostrado é sempre o do aviso mais novo conhecido da entidade (maior
//   `seq`; empate: o enviado por último). A2 atrasado depois do A3 mostra o A3.
// - Mais novo já vencido: a notificação da entidade é cancelada.
// - Efeitos (voz, recibo, abrir a CH2) uma vez por `aviso_id`, e só para o aviso
//   mais novo e ainda válido: Realtime e push chegando juntos não falam duas vezes.
// - Nada é descartado sem resposta: toda chegada devolve o que fazer com a notificação.
import type { CanalAviso, EnvelopeAviso, TipoAviso } from "@/api/tipos";

/** Guarda por 1 h depois de vencer (push atrasado de entidade já encerrada). */
export const GUARDA_MS = 60 * 60 * 1000;
/** Teto de entidades e de aviso_ids lembrados. */
export const CAIXA_MAX = 200;

export interface CaixaAvisos {
  /** mais novo conhecido por entidade */
  porEntidade: Record<string, EnvelopeAviso>;
  /** aviso_id → quando os efeitos rodaram (ms) */
  efeitos: Record<string, number>;
}

export const CAIXA_VAZIA: CaixaAvisos = { porEntidade: {}, efeitos: {} };

export interface Decisao {
  /** o que fazer com a notificação `identifier = entidade_id` */
  acao: "mostrar" | "cancelar";
  entidade_id: string;
  /** conteúdo a mostrar (o mais novo da entidade); null quando cancela */
  aviso: EnvelopeAviso | null;
  /** o que chegou agora é o mais novo da entidade */
  maisNovo: boolean;
  /** primeira vez deste aviso_id, sendo o mais novo e válido: rodar voz/recibo/CH2 */
  rodarEfeitos: boolean;
  canal: CanalAviso;
}

// os do app em interno.avisar: A2–A5, A8–A11, B1, B3a, B3b, B4–B10 (A6, A7 e B11 saíram, D-089)
const TIPO = /^(A([2-58-9]|1[01])|B(1|3[ab]|[4-9]|10))$/;

/** Confere o envelope que veio de fora (Realtime ou push). Inválido = null. */
export function lerEnvelope(x: unknown): EnvelopeAviso | null {
  if (!x || typeof x !== "object") return null;
  const e = x as Record<string, unknown>;
  if (
    typeof e.aviso_id !== "string" ||
    typeof e.entidade_id !== "string" ||
    typeof e.tipo !== "string" ||
    !TIPO.test(e.tipo) ||
    typeof e.seq !== "number" ||
    !Number.isFinite(e.seq) ||
    typeof e.vence_em !== "string" ||
    Number.isNaN(Date.parse(e.vence_em)) ||
    typeof e.enviado_em !== "string" ||
    Number.isNaN(Date.parse(e.enviado_em))
  ) {
    return null;
  }
  const dados =
    e.dados && typeof e.dados === "object" && !Array.isArray(e.dados)
      ? (e.dados as Record<string, unknown>)
      : {};
  return {
    aviso_id: e.aviso_id,
    tipo: e.tipo as TipoAviso,
    entidade_id: e.entidade_id,
    seq: e.seq,
    vence_em: e.vence_em,
    enviado_em: e.enviado_em,
    dados,
  };
}

/** O push traz o envelope em string no `data.aviso` (arq §7.2). */
export function lerEnvelopePush(data: unknown): EnvelopeAviso | null {
  const bruto = (data as { aviso?: unknown } | null)?.aviso;
  if (typeof bruto !== "string") return null;
  try {
    return lerEnvelope(JSON.parse(bruto));
  } catch {
    return null;
  }
}

/** `a` é mais novo que `b` (mesma entidade)? */
export function maisNovoQue(a: EnvelopeAviso, b: EnvelopeAviso): boolean {
  if (a.seq !== b.seq) return a.seq > b.seq;
  return Date.parse(a.enviado_em) > Date.parse(b.enviado_em);
}

export function vencido(a: EnvelopeAviso, agoraServidorMs: number): boolean {
  return Date.parse(a.vence_em) <= agoraServidorMs;
}

/** Tira entidades vencidas há mais de 1 h e efeitos com mais de 1 h; corta no teto. */
export function podarCaixa(c: CaixaAvisos, agoraMs: number): CaixaAvisos {
  const porEntidade = Object.fromEntries(
    Object.entries(c.porEntidade)
      .filter(([, a]) => Date.parse(a.vence_em) > agoraMs - GUARDA_MS)
      .sort(
        ([, a], [, b]) => Date.parse(b.enviado_em) - Date.parse(a.enviado_em),
      )
      .slice(0, CAIXA_MAX),
  );
  const efeitos = Object.fromEntries(
    Object.entries(c.efeitos)
      .filter(([, ms]) => ms > agoraMs - GUARDA_MS)
      .sort(([, a], [, b]) => b - a)
      .slice(0, CAIXA_MAX),
  );
  return { porEntidade, efeitos };
}

/**
 * Regra pura de uma chegada. `agoraServidorMs` já com a diferença do relógio
 * (relogio.ts): `vence_em` é hora do servidor.
 */
export function receber(
  caixa: CaixaAvisos,
  env: EnvelopeAviso,
  canal: CanalAviso,
  agoraServidorMs: number,
): { caixa: CaixaAvisos; decisao: Decisao } {
  const atual = caixa.porEntidade[env.entidade_id];
  const maisNovo =
    !atual || atual.aviso_id === env.aviso_id || maisNovoQue(env, atual);
  const escolhido = maisNovo ? env : atual;
  const valido = !vencido(escolhido, agoraServidorMs);
  const primeiraVez = caixa.efeitos[env.aviso_id] === undefined;
  const rodarEfeitos = maisNovo && valido && primeiraVez;

  const nova: CaixaAvisos = {
    porEntidade: { ...caixa.porEntidade, [env.entidade_id]: escolhido },
    efeitos: rodarEfeitos
      ? { ...caixa.efeitos, [env.aviso_id]: agoraServidorMs }
      : caixa.efeitos,
  };
  return {
    caixa: podarCaixa(nova, agoraServidorMs),
    decisao: {
      acao: valido ? "mostrar" : "cancelar",
      entidade_id: env.entidade_id,
      aviso: valido ? escolhido : null,
      maisNovo,
      rodarEfeitos,
      canal,
    },
  };
}

// ── Caixa persistida (a task de fundo lê e grava a mesma) ─────────────────────

export interface ArmazemCaixa {
  ler: () => Promise<CaixaAvisos>;
  gravar: (c: CaixaAvisos) => Promise<void>;
}

/** Lê o que estiver gravado; lixo vira caixa vazia. */
export function caixaDeTexto(bruto: string | null): CaixaAvisos {
  if (!bruto) return CAIXA_VAZIA;
  try {
    const v = JSON.parse(bruto) as Partial<CaixaAvisos>;
    const porEntidade: Record<string, EnvelopeAviso> = {};
    for (const [k, a] of Object.entries(v.porEntidade ?? {})) {
      const e = lerEnvelope(a);
      if (e && e.entidade_id === k) porEntidade[k] = e;
    }
    const efeitos: Record<string, number> = {};
    for (const [k, ms] of Object.entries(v.efeitos ?? {})) {
      if (typeof ms === "number") efeitos[k] = ms;
    }
    return { porEntidade, efeitos };
  } catch {
    return CAIXA_VAZIA;
  }
}

/**
 * Uma chegada por vez (Realtime e push podem chegar juntos no mesmo JS):
 * lê, decide e grava em fila.
 */
export function criarRecebedor(armazem: ArmazemCaixa) {
  let corrente: Promise<unknown> = Promise.resolve();
  return function receberAviso(
    env: EnvelopeAviso,
    canal: CanalAviso,
    agoraServidorMs: number,
  ): Promise<Decisao> {
    const vez = corrente.then(async () => {
      const r = receber(await armazem.ler(), env, canal, agoraServidorMs);
      await armazem.gravar(r.caixa);
      return r.decisao;
    });
    corrente = vez.catch(() => {});
    return vez;
  };
}
