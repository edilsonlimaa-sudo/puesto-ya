// Aviso → notificação (PY-025, PY-055; spec §3; arq §7.2–7.4). Puro: sem React Native,
// para o Jest testar; notificacoes.ts posta e avisoFundo.ts recebe o push.
import type { EnvelopeAviso } from "@/api/tipos";
import { avisos } from "@/textos/es/avisos";
import { confianca } from "@/textos/es/confianca";
import { metros, placa } from "@/textos/formato";
import { distanciaFalada } from "@/textos/voz";

/** Canais da spec §3 (o `localizacao` é do expo-location). ID e importância não mudam depois de publicados. */
export type CanalAndroid = "rodando" | "pedido" | "llegando" | "avisos";

/** Categorias com botões (spec §3): o toque responde sem abrir o app (pela task). */
export type Categoria =
  | "pedido"
  | "tolerancia"
  | "vencido"
  | "sigues"
  | "rodando"
  | "rodando_llegando";
export const CATEGORIA_PEDIDO = "pedido";

/** Um botão: id da ação, texto e se abre o app (só o [Dejar de rodar] da fixa, arq §7.5). */
export interface BotaoNotificacao {
  id: string;
  titulo: string;
  abreApp?: boolean;
}

/** Botões da fixa: o primeiro muda para "Se montó María" a ≤ 150 m (D-054). */
export function botoesFixa(nomeChegando?: string | null): BotaoNotificacao[] {
  return [
    nomeChegando === undefined
      ? { id: "montou", titulo: avisos.a1.seMontoUno }
      : { id: "subiu", titulo: avisos.a1.seMonto(nomeChegando) },
    { id: "baixou", titulo: avisos.a1.seBajoUno },
    { id: "dejar", titulo: avisos.a1.dejarDeRodar, abreApp: true },
  ];
}

/** O que o notificacoes.ts registra no Android. A `rodando_llegando` é registrada na hora, com o nome. */
export const CATEGORIAS: { id: Categoria; acoes: BotaoNotificacao[] }[] = [
  {
    id: "pedido",
    acoes: [
      { id: "no", titulo: avisos.a2.no },
      { id: "si", titulo: avisos.a2.si },
    ],
  },
  {
    id: "tolerancia",
    acoes: [
      { id: "esperar", titulo: avisos.botoes.esperoUnPoco },
      { id: "nao_estava", titulo: avisos.botoes.noEstaba },
    ],
  },
  {
    id: "vencido",
    acoes: [
      { id: "si", titulo: avisos.botoes.si },
      { id: "no", titulo: avisos.botoes.no },
    ],
  },
  {
    id: "sigues",
    acoes: [
      { id: "si", titulo: avisos.botoes.si },
      { id: "dejar", titulo: avisos.botoes.dejarDeRodar },
    ],
  },
  { id: "rodando", acoes: botoesFixa() },
];

export interface NotificacaoAviso {
  canal: CanalAndroid;
  titulo: string;
  corpo?: string;
  /** botões: A2 [No] [Sí, paso], A7 [Espero un poco más] [No estaba], A9 [Sí] [Dejar de rodar], A10 [Sí] [No] */
  categoria?: Categoria;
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

function pedido(env: EnvelopeAviso): NotificacaoAviso {
  const d = env.dados;
  const esquina = texto(d.esquina_nome);
  const referencia = texto(d.referencia);
  const cuantos = Math.min(3, Math.max(1, numero(d.cuantos) ?? 1));
  const dist = numero(d.distancia_m);
  const linha =
    avisos.personas(cuantos) + (dist === null ? "" : `, a ${metros(dist)}`);
  // Contador dela (PY-315, D-083): "12 viajes en Puesto Ya" ou "Cuenta nueva". A voz não lê.
  const viagens = numero(d.viagens);
  const contador =
    viagens !== null && viagens >= 3
      ? confianca.viajes(viagens)
      : d.cuenta_nueva === true
        ? confianca.cuentaNueva
        : null;
  return {
    canal: "pedido",
    titulo: avisos.a2.titulo(esquina),
    corpo: [referencia, linha, contador].filter(Boolean).join(" · "),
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
      return simples(avisos.a7(nome), {
        voz: avisos.a7(nome),
        categoria: "tolerancia",
      });
    case "A8":
      return simples(avisos.a8(nome), { voz: avisos.a8(nome) });
    case "A9":
      return simples(avisos.a9, { categoria: "sigues" });
    case "A10":
      return simples(avisos.a10(nome), { categoria: "vencido" });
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
    case "B11": {
      // "José está aquí" · "Corsa gris · AB 123 CD"
      const carro = [texto(d.modelo), texto(d.cor)].filter(Boolean).join(" ");
      const p = texto(d.placa);
      const corpo = [carro, p ? placa(p) : null].filter(Boolean).join(" · ");
      return {
        canal: "llegando",
        titulo: avisos.b11(chofer),
        ...(corpo ? { corpo } : {}),
        tirarAntes: false,
      };
    }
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

/** O que vai no `data` da notificação postada: o bastante para a ação e para tirar a vencida. */
export function dadosDaNotificacao(env: EnvelopeAviso): Record<string, string> {
  const d: Record<string, string> = {
    tipo: env.tipo,
    entidade_id: env.entidade_id,
    aviso_id: env.aviso_id,
    vence_em: env.vence_em,
  };
  if (env.dados.motivo === "silencios" || env.dados.motivo === "parado")
    d.motivo = env.dados.motivo;
  return d;
}

export type AcaoNotificacao =
  | { tipo: "responder_pedido"; pedido: string; resposta: "si" | "no" }
  | {
      tipo: "acao_apartado";
      apartado: string;
      acao: "nao_estava" | "vencido_si" | "vencido_no" | "subiu";
    }
  /** fixa A1: [Se montó uno] / [Se bajó uno] */
  | { tipo: "assentos"; mov: "montou" | "baixou" }
  /** fixa A1: [Dejar de rodar] abre a CH3 no diálogo (arq §7.5) */
  | { tipo: "abrir_deixar" }
  | { tipo: "sigues"; motivo?: "silencios" | "parado" }
  | { tipo: "deixar_de_rodar"; motivo?: "silencios" | "parado" }
  /** A7 "Espero un poco más": nada no servidor; tira a notificação e avisa a CH3 (spec CH3) */
  | { tipo: "esperar"; apartado: string };

/** Toque num botão → o que fazer. Toque no corpo ou botão desconhecido → null (abre o app). */
export function acaoDaNotificacao(
  acao: string,
  dados: unknown,
): AcaoNotificacao | null {
  const d = (dados ?? {}) as Record<string, unknown>;
  if (typeof d.entidade_id !== "string") return null;
  const id = d.entidade_id;
  // a fixa não tem aviso por trás: entidade_id = sessão
  const motivo =
    d.motivo === "silencios" || d.motivo === "parado" ? d.motivo : undefined;
  switch (d.tipo) {
    case "A1":
      if (acao === "montou" || acao === "baixou")
        return { tipo: "assentos", mov: acao };
      if (acao === "dejar") return { tipo: "abrir_deixar" };
      return acao === "subiu" && typeof d.apartado_id === "string"
        ? { tipo: "acao_apartado", apartado: d.apartado_id, acao: "subiu" }
        : null;
    case "A2":
      return acao === "si" || acao === "no"
        ? { tipo: "responder_pedido", pedido: id, resposta: acao }
        : null;
    case "A7":
      if (acao === "esperar") return { tipo: "esperar", apartado: id };
      return acao === "nao_estava"
        ? { tipo: "acao_apartado", apartado: id, acao: "nao_estava" }
        : null;
    case "A10":
      if (acao === "si")
        return { tipo: "acao_apartado", apartado: id, acao: "vencido_si" };
      return acao === "no"
        ? { tipo: "acao_apartado", apartado: id, acao: "vencido_no" }
        : null;
    case "A9":
      if (acao === "si") return { tipo: "sigues", motivo };
      return acao === "dejar" ? { tipo: "deixar_de_rodar", motivo } : null;
    default:
      return null;
  }
}

/** Notificações postadas cujo aviso já venceu (D-037: aviso vencido não fica na tela). */
export function idsVencidos(
  postadas: { identifier: string; data: unknown }[],
  agoraServidorMs: number,
): string[] {
  return postadas
    .filter((n) => {
      const v = (n.data as { vence_em?: unknown } | null)?.vence_em;
      return typeof v === "string" && Date.parse(v) <= agoraServidorMs;
    })
    .map((n) => n.identifier);
}
