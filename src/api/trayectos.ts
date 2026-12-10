// Regras puras dos trayectos no app (R12; D-090 a D-095; contrato 12-resultado §4).
// Sem React Native: as telas, os módulos locais e o Jest usam daqui.
//
// Sentido "a" = vai para a ponta_a (vem da ponta_b); "b" = vai para a ponta_b.
// É a mesma regra do servidor (rodando_ahora, interno.alvos_json, candidatos).
import type { AlvoBusca, Sentido, Trayecto } from "./tipos";

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Busca com até 3 alvos (D-094 item 4). */
export const MAX_ALVOS = 3;

export function inverterSentido(s: Sentido): Sentido {
  return s === "a" ? "b" : "a";
}

/** De onde vem e para onde vai, no sentido dado. */
export function pontasDoSentido(
  t: Pick<Trayecto, "ponta_a" | "ponta_b">,
  sentido: Sentido,
): { origem: string; destino: string } {
  return sentido === "a"
    ? { origem: t.ponta_b, destino: t.ponta_a }
    : { origem: t.ponta_a, destino: t.ponta_b };
}

/** O par (trayecto, sentido) com as pontas, para desenhar sem rede. */
export function alvoDe(t: Trayecto, sentido: Sentido): AlvoBusca {
  const p = pontasDoSentido(t, sentido);
  return {
    trayecto_id: t.id,
    sentido,
    ponta_origem: p.origem,
    ponta_destino: p.destino,
    pasa_por: t.pasa_por,
  };
}

/** O sentido que vai para `destino` (texto igual depois de normalizar); null se nenhum. */
export function sentidoPara(
  t: Pick<Trayecto, "ponta_a" | "ponta_b">,
  destino: string,
): Sentido | null {
  const d = normalizarTexto(destino);
  if (normalizarTexto(t.ponta_a) === d) return "a";
  if (normalizarTexto(t.ponta_b) === d) return "b";
  return null;
}

/** Igual ao `interno.normalizar` do servidor: sem acento, minúsculas, espaços únicos. */
export function normalizarTexto(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function mesmoAlvo(
  a: { trayecto_id: string; sentido: Sentido },
  b: { trayecto_id: string; sentido: Sentido },
): boolean {
  return a.trayecto_id === b.trayecto_id && a.sentido === b.sentido;
}

function ehTexto(v: unknown): v is string {
  return typeof v === "string" && v.trim() !== "";
}

/** Um alvo válido vindo do disco ou de parâmetro de rota (o formato pode ter mudado). */
export function lerAlvo(v: unknown): AlvoBusca | null {
  const x = v as Partial<AlvoBusca> | null;
  if (
    !x ||
    typeof x !== "object" ||
    typeof x.trayecto_id !== "string" ||
    !UUID_RE.test(x.trayecto_id) ||
    (x.sentido !== "a" && x.sentido !== "b") ||
    !ehTexto(x.ponta_origem) ||
    !ehTexto(x.ponta_destino)
  )
    return null;
  return {
    trayecto_id: x.trayecto_id,
    sentido: x.sentido,
    ponta_origem: x.ponta_origem,
    ponta_destino: x.ponta_destino,
    pasa_por: ehTexto(x.pasa_por) ? x.pasa_por : null,
  };
}

/** P1 → P2: os alvos vão num parâmetro de rota (texto). */
export function alvosParaParam(alvos: AlvoBusca[]): string {
  // só os campos do alvo (o cartão da P1 traz também `carros`)
  return JSON.stringify(
    alvos
      .slice(0, MAX_ALVOS)
      .map(
        ({ trayecto_id, sentido, ponta_origem, ponta_destino, pasa_por }) => ({
          trayecto_id,
          sentido,
          ponta_origem,
          ponta_destino,
          pasa_por,
        }),
      ),
  );
}

/** P2 lê o parâmetro; inválido ou vazio → [] (a P2 volta à P1). */
export function alvosDoParam(v: string | string[] | undefined): AlvoBusca[] {
  if (typeof v !== "string" || !v) return [];
  try {
    const bruto: unknown = JSON.parse(v);
    if (!Array.isArray(bruto)) return [];
    const lidos = bruto.map(lerAlvo);
    if (lidos.some((a) => a === null)) return [];
    const alvos = lidos as AlvoBusca[];
    return alvos
      .filter((a, i) => alvos.findIndex((b) => mesmoAlvo(a, b)) === i)
      .slice(0, MAX_ALVOS);
  } catch {
    return [];
  }
}

/**
 * "Lo de siempre" guarda o alvo do carro em que ela subiu (arq §9.6). O apartado traz só
 * as pontas copiadas da sessão do chofer: o alvo é o da busca com as mesmas pontas
 * (normalizadas); senão o de mesmo destino; senão o primeiro. null sem alvos.
 */
export function alvoDoCarro<T extends AlvoBusca>(
  alvos: T[],
  carro: { ponta_origem: string; ponta_destino: string },
): T | null {
  const o = normalizarTexto(carro.ponta_origem);
  const d = normalizarTexto(carro.ponta_destino);
  return (
    alvos.find(
      (a) =>
        normalizarTexto(a.ponta_destino) === d &&
        normalizarTexto(a.ponta_origem) === o,
    ) ??
    alvos.find((a) => normalizarTexto(a.ponta_destino) === d) ??
    alvos[0] ??
    null
  );
}
