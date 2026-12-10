// Como o app lê o que volta de uma RPC (arq §4.1). Puro: testável sem Supabase.
//   {ok:true}            → devolve
//   {ok:false, estado}   → devolve; quem chamou redesenha com o estado real
//   PY001 suspenso       → ErroSuspenso (o app vai à C8 pelo estado_atual)
//   PY003 sem_sessao     → ErroSemSessao (C1)
//   falha de rede        → ErroSemSinal ("Sin señal. Intenta otra vez.")
//   qualquer outra coisa → ErroServidor ("Algo falló de nuestro lado.")

import type { Resposta, RespostaErro, TrayectoParecido } from "./tipos";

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

// ── Recusas dos trayectos (R12; spec CH1, CH1a, CH1b, C6; contrato §4) ──────────
// As telas mostram a frase do estado; quem decide o estado é esta função (pura).

/** Campo de texto da CH1a. */
export type CampoTrayecto = "ponta_a" | "ponta_b" | "pasa_por";

export type FalhaTrayecto =
  /** criar_trayecto: o mesmo par a ≤ 20 km → CH1b só com este cartão e [Es este] */
  | { tipo: "ya_existe"; trayecto: TrayectoParecido }
  /** "Puedes tener hasta 3 trayectos. Deja uno para agregar otro." */
  | { tipo: "limite_trayectos" }
  /** "Ya agregaste un trayecto hoy. Mañana puedes agregar otro." */
  | { tipo: "limite_dia" }
  /** "Ese texto no se puede usar…"; `campo` null quando é o par inteiro (oculto pelo fundador) */
  | { tipo: "texto_bloqueado"; campo: CampoTrayecto | null }
  /** "Escribe dos puntas distintas." */
  | { tipo: "iguais" }
  /** ponta > 30: "Muy largo. Escríbelo corto…"; pasa_por > 60: "Muy largo. Escribe uno o dos lugares." */
  | { tipo: "longa"; campo: CampoTrayecto }
  /** ponta vazia (a tela já não deixa; só por garantia) */
  | { tipo: "vazia"; campo: CampoTrayecto }
  /** "Con el carro parado puedes agregar tu trayecto." / "…cambiar de trayecto." */
  | { tipo: "em_movimento" }
  /** conta sem aprovar (D-080): o diálogo da verificação */
  | { tipo: "nao_aprovado" }
  /** sem posição válida: "Activa tu ubicación para agregar tu trayecto." */
  | { tipo: "sem_posicao" }
  /** oculto ou inexistente (entrar, rodar, trocar): some da lista */
  | { tipo: "indisponivel" }
  /** sair_trayecto rodando com ele: "Para dejar este trayecto, primero toca Dejar de rodar." */
  | { tipo: "rodando" }
  /** trocar de trayecto com alguém esperando (CH3) */
  | { tipo: "tem_apartados" }
  | { tipo: "erro" };

function campoTrayecto(c: string | undefined): CampoTrayecto | null {
  return c === "ponta_a" || c === "ponta_b" || c === "pasa_por" ? c : null;
}

/** Lê a recusa de criar_trayecto, trayectos_parecidos, entrar/sair_trayecto, sair_a_rodar e atualizar_rodar('trayecto'). */
export function falhaTrayecto(r: RespostaErro): FalhaTrayecto {
  const campo = campoTrayecto(r.campo);
  switch (r.erro) {
    case "ya_existe":
      return r.trayecto
        ? { tipo: "ya_existe", trayecto: r.trayecto }
        : { tipo: "erro" };
    case "limite":
      return r.motivo === "dia"
        ? { tipo: "limite_dia" }
        : { tipo: "limite_trayectos" };
    case "texto_bloqueado":
      return { tipo: "texto_bloqueado", campo };
    case "invalido":
      if (r.campo === "posicao") return { tipo: "sem_posicao" };
      if (r.motivo === "iguais") return { tipo: "iguais" };
      if (campo && r.motivo === "longa") return { tipo: "longa", campo };
      if (campo && r.motivo === "vazia") return { tipo: "vazia", campo };
      // trayecto que não é dele (lista velha): a tela relê meus_trayectos
      if (r.campo === "trayecto") return { tipo: "indisponivel" };
      return { tipo: "erro" };
    case "em_movimento":
    case "nao_aprovado":
    case "indisponivel":
    case "rodando":
    case "tem_apartados":
      return { tipo: r.erro };
    default:
      return { tipo: "erro" };
  }
}
