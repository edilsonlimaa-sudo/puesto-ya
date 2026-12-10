// Regras puras do chofer rodando (PY-020, PY-066; arq §4.4, §7.5, §9.5; spec CH3).
// Sem React Native: servicoRodando.ts (GPS e notificação fixa) usa isto; o Jest testa.
import type { RespostaPing, SessaoEstado } from "@/api/tipos";
import { LLEGUE_M } from "@/componentes/chofer/regrasApartado";
import { avisos } from "@/textos/es/avisos";

import type { Leitura } from "./localizacao";

/** O que o serviço guarda entre callbacks (a task pode rodar num JS novo). */
export interface InfoRodando {
  origem: string;
  destino: string;
  livres: number;
  /** Date.now() do último ping enviado; null = mandar já */
  ultimoEnvioMs: number | null;
  /** `proximo_intervalo` da última resposta (10 ou 20 s) */
  intervaloS: number;
}

/** De onde vem e para onde vai, pelo sentido (o mesmo cálculo do servidor). */
export function infoDaSessao(
  s: Pick<SessaoEstado, "ponta_a" | "ponta_b" | "sentido" | "livres">,
  antes?: InfoRodando | null,
): InfoRodando {
  return {
    origem: s.sentido === "a" ? s.ponta_b : s.ponta_a,
    destino: s.sentido === "a" ? s.ponta_a : s.ponta_b,
    livres: s.livres,
    ultimoEnvioMs: antes?.ultimoEnvioMs ?? null,
    intervaloS: antes?.intervaloS ?? 10,
  };
}

/** O callback pode trazer um lote: vai só a leitura mais nova (arq §4.4). */
export function ultimaDoLote(lote: Leitura[]): Leitura | null {
  let melhor: Leitura | null = null;
  for (const l of lote) {
    if (!melhor || Date.parse(l.ts) > Date.parse(melhor.ts)) melhor = l;
  }
  return melhor;
}

/** Folga para uma leitura do GPS (3 s) não pular um envio por poucos ms. */
const FOLGA_MS = 2000;

/** Já deu o `proximo_intervalo`? */
export function deveEnviar(info: InfoRodando, agoraMs: number): boolean {
  if (info.ultimoEnvioMs === null) return true;
  return agoraMs - info.ultimoEnvioMs >= info.intervaloS * 1000 - FOLGA_MS;
}

/** O servidor diz se a sessão acabou (deixou de rodar em outro lugar, sem ping) . */
export function sessaoAcabou(r: Pick<RespostaPing, "sessao_estado">): boolean {
  return r.sessao_estado !== "rodando";
}

// ── Notificação fixa A1 ─────────────────────────────────────────────────────
export const ID_FIXA = "rodando";
export type CategoriaFixa = "rodando" | "rodando_llegando";

export interface Fixa {
  titulo: string;
  categoria: CategoriaFixa;
  /** na esquina de um apartado: o primeiro botão é "Se montó María" e fecha esse apartado */
  apartadoChegando?: { id: string; nome: string | null };
}

/**
 * "Rodando · Zona Industrial → Centro · 2 libres"; na esquina de um apartado (depois do
 * [Llegué] ou a ≤ 250 m, como o [María se montó] da CH3; D-089), [Se montó María].
 */
export function fixaRodando(
  info: Pick<InfoRodando, "origem" | "destino" | "livres">,
  distancias: RespostaPing["distancias"] = [],
): Fixa {
  const titulo = avisos.a1.titulo(info.origem, info.destino, info.livres);
  // o mais perto entre os que chegaram (D-054, D-089)
  const chegando = distancias
    .filter(
      (d) =>
        d.estado === "chegou" ||
        (d.estado !== "fechado" &&
          d.distancia_m !== null &&
          d.distancia_m <= LLEGUE_M),
    )
    .sort(
      (a, b) => (a.distancia_m ?? Infinity) - (b.distancia_m ?? Infinity),
    )[0];
  if (!chegando) return { titulo, categoria: "rodando" };
  return {
    titulo,
    categoria: "rodando_llegando",
    apartadoChegando: { id: chegando.apartado_id, nome: chegando.nome },
  };
}
