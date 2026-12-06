// Aviso → notificação (PY-025, PY-055; spec §3; arq §7.2–7.4). Puro: sem React Native,
// para o Jest testar; notificacoes.ts posta e avisoFundo.ts recebe o push.
import type { EnvelopeAviso } from "@/api/tipos";
import { avisos } from "@/textos/es/avisos";
import { metros } from "@/textos/formato";

/** Canais da spec §3 (o `localizacao` é do expo-location). ID e importância não mudam depois de publicados. */
export type CanalAndroid = "rodando" | "pedido" | "llegando" | "avisos";

export const CATEGORIA_PEDIDO = "pedido";
export const ACAO_SI = "si";
export const ACAO_NO = "no";

export interface NotificacaoAviso {
  canal: CanalAndroid;
  titulo: string;
  corpo?: string;
  /** ações [No] [Sí, paso] (só A2) */
  categoria?: typeof CATEGORIA_PEDIDO;
  /** fala uma vez por aviso_id (efeito) */
  voz?: string;
  /** recibo ao servidor (efeito): A2 → pedido, B5 → chegada */
  recibo?: "pedido" | "chegada";
  /**
   * Tira a anterior antes de postar: A3/A4 substituem o A2 sem som, e só trocar
   * o conteúdo não corta o som de ~10 s do canal `pedido` (spec CH2).
   */
  tirarAntes: boolean;
}

const texto = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim() : null;
const numero = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/** "Av. Orinoco con Av. Juncal" → "Orinoco con Juncal" (spec: sem "Av." na voz). */
export function semAvenida(esquina: string): string {
  return esquina.replace(/(^|\s)Avs?\.\s*/g, "$1").trim();
}

/** "a seiscientos metros" fica com o motor de voz: o número vai em algarismos. */
function distanciaFalada(m: number): string {
  const r = Math.round(m / 50) * 50;
  if (r >= 1000)
    return `${String(Math.round(r / 100) / 10).replace(".", ",")} kilómetros`;
  return `${r} metros`;
}

function pedido(env: EnvelopeAviso): NotificacaoAviso {
  const d = env.dados;
  const esquina = texto(d.esquina_nome);
  const referencia = texto(d.referencia);
  const cuantos = Math.min(3, Math.max(1, numero(d.cuantos) ?? 1));
  const dist = numero(d.distancia_m);
  const linha = [
    avisos.personas(cuantos) + (dist === null ? "" : `, a ${metros(dist)}`),
  ];
  return {
    canal: "pedido",
    titulo: avisos.a2.titulo(esquina),
    corpo: referencia ? `${referencia} · ${linha[0]}` : linha[0],
    categoria: CATEGORIA_PEDIDO,
    voz:
      dist === null
        ? undefined
        : avisos.voz.pedido(
            esquina ? semAvenida(esquina) : avisos.voz.semEsquina,
            referencia
              ? referencia.charAt(0).toLowerCase() + referencia.slice(1)
              : null,
            avisos.voz.pessoas[cuantos],
            distanciaFalada(dist),
          ),
    recibo: "pedido",
    tirarAntes: false,
  };
}

/** Monta a notificação do aviso. O texto é sempre do app (o servidor nunca manda frase). */
export function notificacaoDe(env: EnvelopeAviso): NotificacaoAviso {
  const d = env.dados;
  const nome = texto(d.nome);
  const chofer = texto(d.nome_chofer);
  const simples = (
    titulo: string,
    extra: Partial<NotificacaoAviso> = {},
  ): NotificacaoAviso => ({
    canal: "avisos",
    titulo,
    tirarAntes: false,
    ...extra,
  });

  switch (env.tipo) {
    case "A2":
      return pedido(env);
    case "A3":
      return { canal: "rodando", titulo: avisos.a3, tirarAntes: true };
    case "A4":
      return { canal: "rodando", titulo: avisos.a4, tirarAntes: true };
    case "A5":
      return simples(avisos.a5(nome), { voz: avisos.a5(nome) });
    case "A6":
      return simples(avisos.a6(nome), { voz: avisos.a6(nome) });
    case "A7":
      return simples(avisos.a7(nome), { voz: avisos.a7(nome) });
    case "A8":
      return simples(avisos.a8(nome), { voz: avisos.a8(nome) });
    case "A9":
      return simples(avisos.a9);
    case "A10":
      return simples(avisos.a10(nome));
    case "A11":
      return simples(avisos.a11);
    case "B1":
      return simples(avisos.b1(chofer));
    case "B3a":
      return simples(avisos.b3a(chofer), {
        corpo: avisos.b3Apoio(d.tem_proximo === true),
      });
    case "B3b":
      return simples(avisos.b3b(chofer), {
        corpo: avisos.b3Apoio(d.tem_proximo === true),
      });
    case "B4":
      return simples(avisos.b4(chofer, metros(numero(d.distancia_m) ?? 400)));
    case "B5":
      return {
        canal: "llegando",
        titulo: avisos.b5(chofer),
        recibo: "chegada",
        tirarAntes: false,
      };
    case "B6":
      return simples(avisos.b6(chofer));
    case "B7":
      return simples(avisos.b7(chofer));
    case "B8":
      return simples(avisos.b8(chofer));
    case "B9":
      return simples(avisos.b9(chofer));
    case "B10":
      return simples(avisos.b10(chofer));
  }
}

/**
 * Acha o envelope no que o expo-notifications entrega à task (o formato muda entre
 * versões: `data.aviso`, `data.data.aviso`, `notification.data.aviso` ou `dataString`).
 * Devolve o objeto ainda não conferido (lerEnvelope confere).
 */
export function avisoDoPayload(x: unknown, profundidade = 0): unknown {
  if (!x || typeof x !== "object" || profundidade > 4) return null;
  const o = x as Record<string, unknown>;
  if (typeof o.aviso === "string") {
    try {
      return JSON.parse(o.aviso);
    } catch {
      return null;
    }
  }
  if (typeof o.dataString === "string") {
    try {
      const achado = avisoDoPayload(JSON.parse(o.dataString), profundidade + 1);
      if (achado) return achado;
    } catch {
      // segue procurando
    }
  }
  for (const v of Object.values(o)) {
    const achado = avisoDoPayload(v, profundidade + 1);
    if (achado) return achado;
  }
  return null;
}

/** Toque em [No] / [Sí, paso] → resposta ao pedido. Outra ação ou toque no corpo → null. */
export function respostaDaAcao(
  acao: string,
  dados: unknown,
): { pedido: string; resposta: "si" | "no" } | null {
  if (acao !== ACAO_SI && acao !== ACAO_NO) return null;
  const d = (dados ?? {}) as Record<string, unknown>;
  if (d.tipo !== "A2" || typeof d.entidade_id !== "string") return null;
  return { pedido: d.entidade_id, resposta: acao };
}
