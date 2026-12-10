// Como o app lê o que volta de uma RPC (arq §4.1). Puro: testável sem Supabase.
//   {ok:true}            → devolve
//   {ok:false, estado}   → devolve; quem chamou redesenha com o estado real
//   PY001 suspenso       → ErroSuspenso (o app vai à C8 pelo estado_atual)
//   PY003 sem_sessao     → ErroSemSessao (C1)
//   falha de rede        → ErroSemSinal ("Sin señal. Intenta otra vez.")
//   qualquer outra coisa → ErroServidor ("Algo falló de nuestro lado.")

import type { Resposta } from "./tipos";

export class ErroRpc extends Error {
  constructor(
    message: string,
    readonly codigo: string | null = null,
  ) {
    super(message);
    this.name = new.target.name;
  }
}
export class ErroSuspenso extends ErroRpc {}
export class ErroSemSessao extends ErroRpc {}
export class ErroSemSinal extends ErroRpc {}
export class ErroServidor extends ErroRpc {}

interface ErroPostgrest {
  code?: string;
  message?: string;
}

function ehFalhaDeRede(erro: ErroPostgrest): boolean {
  // supabase-js devolve o TypeError do fetch como { message: "TypeError: Network request failed", code: "" }
  return !erro.code && /network|fetch|timeout|abort/i.test(erro.message ?? "");
}

export function interpretar<T>(
  data: unknown,
  erro: ErroPostgrest | null,
): Resposta<T> {
  if (erro) {
    if (erro.code === "PY001") throw new ErroSuspenso("suspenso", erro.code);
    if (erro.code === "PY003") throw new ErroSemSessao("sem_sessao", erro.code);
    if (ehFalhaDeRede(erro))
      throw new ErroSemSinal(erro.message ?? "sem sinal");
    throw new ErroServidor(
      erro.message ?? "erro do servidor",
      erro.code ?? null,
    );
  }
  if (
    data &&
    typeof data === "object" &&
    typeof (data as { ok?: unknown }).ok === "boolean"
  ) {
    return data as Resposta<T>;
  }
  throw new ErroServidor("resposta sem {ok}");
}
