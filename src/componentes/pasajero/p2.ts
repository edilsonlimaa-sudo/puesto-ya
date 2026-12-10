// Lógica pura da P2 · ¿En qué esquina esperas? (spec P2; D-051, D-058).
// R12 (PY-353): topo com o destino e o trayecto (ou "· N trayectos"), D-094.
import type { AlvoBusca, Resposta } from "@/api/tipos";
import { pasajero } from "@/textos/es/pasajero";
import { trayectos } from "@/textos/es/trayectos";

import { type LeituraPosicao, type Posicao, trayectoDoAlvo } from "./p1";

const tx = pasajero.p2;

/** Spec P2: GPS com erro maior que isso → "Tu ubicación no es exacta…". */
export const GPS_IMPRECISO_M = 100;
/** Spec P2: pino mais longe que isso do GPS → "Estás a 450 m…". */
export const PINO_LONGE_M = 300;
/** Referencia: até 40 caracteres (criar_busca). */
export const MAX_REFERENCIA = 40;
/** Rua escrita por ela quando o mapa não tem nome (D-088). */
export const MAX_RUA = 40;

/** Sem GPS e sem última esquina: o país inteiro (spec P2), no menor zoom do mapa. */
export const CENTRO_PAIS: Posicao = { lat: 7.0, lng: -66.0 };

export interface EsquinaServidor {
  tipo: "cruzamento" | "rua" | "sem_nome";
  nome: string | null;
}

export interface NomeEsquina {
  /** o que a P2 mostra */
  tela: string;
  /** o que vai para o criar_busca (o chofer vê e ouve); null = vai a rua que ela escreve */
  servidor: string | null;
  /** D-088: sem nome no mapa, a P2 pede "¿En qué calle estás?" (obrigatório) */
  pedeRua: boolean;
}

export function nomeEsquina(e: EsquinaServidor): NomeEsquina {
  const nome = e.nome?.trim() || null;
  if (e.tipo === "cruzamento" && nome)
    return { tela: nome, servidor: nome, pedeRua: false };
  // Só uma rua: a tela diz "Cerca de …"; para o chofer vai a rua, que a voz lê melhor.
  if (e.tipo === "rua" && nome)
    return { tela: tx.cercaDe(nome), servidor: nome, pedeRua: false };
  return { tela: tx.calle, servidor: null, pedeRua: true };
}

/** Distância em metros entre dois pontos (haversine). */
export function distanciaM(a: Posicao, b: Posicao): number {
  const R = 6_371_000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type AvisoGps =
  | { tipo: "semGps" }
  | { tipo: "gpsImpreciso" }
  | { tipo: "pinoLonge"; distanciaM: number };

/**
 * Aviso sobre o GPS embaixo do nome da esquina. Com o GPS impreciso a distância não
 * vale nada, então ele vem antes do "pino longe".
 */
export function avisoGps(gps: LeituraPosicao, pino: Posicao): AvisoGps | null {
  if (gps === "carregando") return null;
  if (gps === null) return { tipo: "semGps" };
  if (gps.precisaoM !== null && gps.precisaoM > GPS_IMPRECISO_M)
    return { tipo: "gpsImpreciso" };
  const d = distanciaM(gps, pino);
  return d > PINO_LONGE_M ? { tipo: "pinoLonge", distanciaM: d } : null;
}

export type FalhaBusca =
  | "limite"
  | "referenciaBloqueada"
  | "ruaBloqueada"
  | "referenciaLonga"
  | "estadoMudou"
  | "erro";

/** O que fazer com um {ok:false} do criar_busca. */
export function falhaCriarBusca(r: Resposta<unknown>): FalhaBusca | null {
  if (r.ok) return null;
  if (r.erro === "limite") return "limite";
  if (r.erro === "texto_bloqueado")
    return r.campo === "esquina" ? "ruaBloqueada" : "referenciaBloqueada";
  if (r.erro === "invalido" && r.campo === "referencia")
    return "referenciaLonga";
  if (r.erro === "estado_mudou") return "estadoMudou";
  return "erro";
}

/** [Esperar aquí] fica desligado por 1 min depois do limite (spec P2). */
export const ESPERA_LIMITE_MS = 60_000;

export function fimDoLimite(agora = Date.now()): number {
  return agora + ESPERA_LIMITE_MS;
}

/** ms até `fim` (nunca negativo). */
export function restante(fim: number, agora = Date.now()): number {
  return Math.max(0, fim - agora);
}

/** A rua escrita por ela (D-088): espaços normais, até 40 caracteres; vazia = null. */
export function limparRua(v: string): string | null {
  const r = v.replace(/\s+/g, " ").trim().slice(0, MAX_RUA);
  return r || null;
}

export function limparReferencia(v: string): string | null {
  const r = v.replace(/\s+/g, " ").trim().slice(0, MAX_REFERENCIA);
  return r || null;
}

// ── Topo (D-094): "→ CENTRO · Zona Industrial ⇄ Centro" ou "→ CENTRO · 3 trayectos" ──

export interface TopoP2 {
  /** "→ CENTRO", em amarelo */
  destino: string;
  /** "· Zona Industrial ⇄ Centro" (o nome do trayecto, na ordem dele) ou "· 3 trayectos" */
  resto: string;
}

/** null sem alvos (a P2 volta à P1). Com 2 ou 3, todos vão para a mesma ponta ([Ver los N…]). */
export function topoP2(alvos: AlvoBusca[]): TopoP2 | null {
  const primeiro = alvos[0];
  if (!primeiro) return null;
  const tr = trayectoDoAlvo(primeiro);
  return {
    destino: trayectos.destino(primeiro.ponta_destino),
    resto:
      alvos.length === 1
        ? tx.topoUm(tr.ponta_a, tr.ponta_b)
        : tx.topoVarios(alvos.length),
  };
}
