// Chave de ambiente das Edge Functions (D-064, PY-300).
// Sem APIs do Deno aqui: a lógica é pura e testada pelo Jest do app.
// Uso numa Edge: `const AMBIENTE = lerAmbienteEdge((k) => Deno.env.get(k));`

export type AmbienteEdge = "local" | "dev" | "prod";

const VALIDOS: readonly string[] = ["local", "dev", "prod"];

/** Hosts com que o Supabase local fala com as Edges (Docker). Na nuvem é https://<ref>.supabase.co. */
const HOSTS_LOCAIS = ["kong", "127.0.0.1", "localhost", "host.docker.internal"];

function urlLocal(url: string | undefined): boolean {
  if (!url) return false;
  try {
    return HOSTS_LOCAIS.includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * - `AMBIENTE` ausente ou estranho → erro (o modo local nunca liga sozinho);
 * - `AMBIENTE=local` com `SUPABASE_URL` da nuvem → erro (o modo local nunca liga na nuvem).
 */
export function lerAmbienteEdge(
  get: (chave: string) => string | undefined,
): AmbienteEdge {
  const valor = get("AMBIENTE");
  if (!valor || !VALIDOS.includes(valor)) {
    throw new Error(
      `AMBIENTE inválido na Edge: ${JSON.stringify(valor)} (use local | dev | prod).`,
    );
  }
  if (valor === "local" && !urlLocal(get("SUPABASE_URL"))) {
    throw new Error("AMBIENTE=local, mas SUPABASE_URL não é local: recusado.");
  }
  return valor as AmbienteEdge;
}
