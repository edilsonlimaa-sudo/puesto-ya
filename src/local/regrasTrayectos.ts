// Regras puras do que a passageira guarda no celular sobre trayectos (arq §9.6, §9.9;
// D-015, D-093, D-095). Sem AsyncStorage: o Jest testa direto.
// - Seguidos (☆): até 5 pares (trayecto, sentido); seguir de novo não duplica.
// - "Lo de siempre": as 2 combinações (trayecto, sentido, esquina) mais recentes e diferentes.
// - Fusão: a resposta do trayecto_publico troca id e sentido pelo canônico e junta repetidos.
import {
  inverterSentido,
  lerAlvo,
  mesmoAlvo,
  pontasDoSentido,
} from "@/api/trayectos";
import type { AlvoBusca, Sentido, TrayectoPublico } from "@/api/tipos";

// ── Seguidos ────────────────────────────────────────────────────────────────

/** arq §9.9. (v1.1: + aviso: boolean) */
export interface Seguido extends AlvoBusca {
  /** quando começou a seguir (ISO) */
  desde: string;
}

export const MAX_SEGUIDOS = 5;

export type ResultadoSeguir = "ok" | "ja_segue" | "limite";

export function segue(
  lista: Seguido[],
  alvo: { trayecto_id: string; sentido: Sentido },
): boolean {
  return lista.some((x) => mesmoAlvo(x, alvo));
}

/** O novo entra no fim (a ordem da P1 é por carros); repetido não duplica; o 6º é recusado. */
export function incluirSeguido(
  lista: Seguido[],
  novo: Seguido,
): { lista: Seguido[]; resultado: ResultadoSeguir } {
  if (segue(lista, novo)) return { lista, resultado: "ja_segue" };
  if (lista.length >= MAX_SEGUIDOS) return { lista, resultado: "limite" };
  return { lista: [...lista, novo], resultado: "ok" };
}

export function tirarSeguido(
  lista: Seguido[],
  alvo: { trayecto_id: string; sentido: Sentido },
): Seguido[] {
  return lista.filter((x) => !mesmoAlvo(x, alvo));
}

/** O que veio do disco, só com itens válidos e sem repetidos, no máximo 5. */
export function lerListaSeguidos(v: unknown): Seguido[] {
  if (!Array.isArray(v)) return [];
  const lidos: Seguido[] = [];
  for (const x of v) {
    const a = lerAlvo(x);
    if (!a || segue(lidos, a)) continue;
    const desde = (x as { desde?: unknown }).desde;
    lidos.push({ ...a, desde: typeof desde === "string" ? desde : "" });
  }
  return lidos.slice(0, MAX_SEGUIDOS);
}

// ── "¿Lo de siempre?" (PY-207, refeito no R12) ──────────────────────────────

export interface LoDeSiempre extends AlvoBusca {
  lat: number;
  lng: number;
  /** nome da esquina como o servidor guardou na busca ("Av. Orinoco con Av. Juncal") */
  esquina_nome: string | null;
  referencia: string | null;
}

export const MAX_LO_DE_SIEMPRE = 2;
/** Esquinas a menos disso são a mesma (a busca já arredonda a ~50 m, D-058). */
export const MESMA_ESQUINA_M = 60;

function metrosEntre(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const kLat = 111_320;
  const kLng = kLat * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  return Math.hypot((a.lat - b.lat) * kLat, (a.lng - b.lng) * kLng);
}

/** Mesmo par (trayecto, sentido) na mesma esquina. */
export function mesmoLoDeSiempre(a: LoDeSiempre, b: LoDeSiempre): boolean {
  return mesmoAlvo(a, b) && metrosEntre(a, b) < MESMA_ESQUINA_M;
}

/** O novo vai na frente; o igual a ele sai; ficam só os 2 mais recentes. */
export function incluirLoDeSiempre(
  lista: LoDeSiempre[],
  novo: LoDeSiempre,
): LoDeSiempre[] {
  return [novo, ...lista.filter((x) => !mesmoLoDeSiempre(x, novo))].slice(
    0,
    MAX_LO_DE_SIEMPRE,
  );
}

export function quitarLoDeSiempre(
  lista: LoDeSiempre[],
  item: LoDeSiempre,
): LoDeSiempre[] {
  return lista.filter((x) => !mesmoLoDeSiempre(x, item));
}

/**
 * O que veio do disco, só com itens válidos, no máximo 2. Os antigos, só com o texto
 * da ponta (antes do R12), são descartados: não há como achar o trayecto deles (arq §9.6).
 */
export function lerListaLoDeSiempre(v: unknown): LoDeSiempre[] {
  if (!Array.isArray(v)) return [];
  const lidos: LoDeSiempre[] = [];
  for (const x of v) {
    const a = lerAlvo(x);
    const y = x as Partial<LoDeSiempre>;
    if (!a || typeof y.lat !== "number" || typeof y.lng !== "number") continue;
    lidos.push({
      ...a,
      lat: y.lat,
      lng: y.lng,
      esquina_nome: typeof y.esquina_nome === "string" ? y.esquina_nome : null,
      referencia: typeof y.referencia === "string" ? y.referencia : null,
    });
  }
  return lidos.slice(0, MAX_LO_DE_SIEMPRE);
}

// ── Fusão (conferência diária, arq §9.9) ────────────────────────────────────

/** Resposta do trayecto_publico por id; `undefined` = a consulta falhou (fica como está). */
export type RespostasPublico = Map<
  string,
  TrayectoPublico | "indisponivel" | undefined
>;

/** Uma vez por dia: a última conferência completa foi há 24 h ou mais (ou nunca). */
export const INTERVALO_CONFERENCIA_MS = 24 * 60 * 60 * 1000;

export function precisaConferir(
  ultimaEm: string | null,
  agoraMs: number,
): boolean {
  if (!ultimaEm) return true;
  const t = Date.parse(ultimaEm);
  return (
    !Number.isFinite(t) ||
    t > agoraMs ||
    agoraMs - t >= INTERVALO_CONFERENCIA_MS
  );
}

/**
 * Aplica as respostas: `unido_a` → id canônico, sentido invertido se `invertido`, pontas e
 * "Pasa por" do canônico; `indisponivel` (oculto) sai; repetidos depois da troca se juntam
 * (fica o primeiro, na ordem da lista). `mesmo` diz o que é repetido em cada lista.
 */
export function aplicarFusao<T extends AlvoBusca>(
  lista: T[],
  respostas: RespostasPublico,
  mesmo: (a: T, b: T) => boolean,
): T[] {
  const novos: T[] = [];
  for (const item of lista) {
    const r = respostas.get(item.trayecto_id);
    if (r === "indisponivel") continue;
    let atual = item;
    if (r) {
      const sentido =
        r.unido_a && r.invertido ? inverterSentido(item.sentido) : item.sentido;
      const p = pontasDoSentido(r, sentido);
      atual = {
        ...item,
        trayecto_id: r.id,
        sentido,
        ponta_origem: p.origem,
        ponta_destino: p.destino,
        pasa_por: r.pasa_por,
      };
    }
    if (!novos.some((x) => mesmo(x, atual))) novos.push(atual);
  }
  return novos;
}

/** Os ids a consultar, sem repetir. */
export function idsParaConferir(
  ...listas: { trayecto_id: string }[][]
): string[] {
  return [...new Set(listas.flat().map((x) => x.trayecto_id))];
}
