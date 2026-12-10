// Wrappers tipados das RPCs do app (arq §4.2). R12: + os trayectos do chofer; sai sugerir_pontas.
// Este arquivo É o contrato: no SQL, cada parâmetro é `p_<nome>` como aqui.
// As RPCs ainda não implementadas respondem "função não encontrada" (ErroServidor)
// até a tarefa delas; a tarefa entra na lista permitida do seguranca_test.sql.
//
// Depois de toda chamada:
// - `agora` atualiza a diferença de relógio;
// - {ok:false, estado} grava o estado real no Query (o app redesenha);
// - suspenso invalida o estado (rotaPara → C8).
import { calcularDiferenca } from "@/estado/relogio";
import { useLocal } from "@/estado/store";

import { CHAVES, queryClient } from "./consultas";
import { ErroSuspenso, interpretar } from "./resposta";
import { supabase } from "./supabase";
import type {
  AcaoApartado,
  ApartadoChofer,
  ApartadoPassageiro,
  Alvo,
  ConfigApp,
  EstadoAtual,
  EventoCliente,
  ListaVienen,
  MeuTrayecto,
  MotivoReport,
  OperacaoRodar,
  Papel,
  PedidoPassageiro,
  RespostaAvaliar,
  RespostaRodandoAhora,
  RespostaRodar,
  Resposta,
  RespostaEmbarque,
  RespostaPing,
  SessaoEstado,
  Sentido,
  TipoVerificacao,
  Trayecto,
  TrayectoParecido,
  Verificacao,
} from "./tipos";

type Args = Record<string, unknown>;
type RpcSolta = (
  nome: string,
  args?: Args,
) => PromiseLike<{
  data: unknown;
  error: { code?: string; message?: string } | null;
}>;

export async function chamar<T>(
  nome: string,
  args: Args = {},
): Promise<Resposta<T>> {
  const enviado = Date.now();
  const rpcSolta = supabase.rpc.bind(supabase) as unknown as RpcSolta;
  const { data, error } = await rpcSolta(nome, args);
  let r: Resposta<T>;
  try {
    r = interpretar<T>(data, error);
  } catch (e) {
    if (e instanceof ErroSuspenso)
      void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
    throw e;
  }
  useLocal
    .getState()
    .definirDiferencaRelogio(calcularDiferenca(r.agora, enviado, Date.now()));
  if (!r.ok && r.estado) queryClient.setQueryData(CHAVES.estado, r.estado);
  return r;
}

type Vazio = Record<string, never>;

export const rpc = {
  // ── Comuns ────────────────────────────────────────────────────────────────
  configApp: () => chamar<ConfigApp>("config_app"),
  estadoAtual: (comViagens = false) =>
    chamar<EstadoAtual>("estado_atual", { p_com_viagens: comViagens }),
  salvarPerfil: (a: { nome: string; papel?: Papel; aceito?: boolean }) =>
    chamar<Vazio>("salvar_perfil", {
      p_nome: a.nome,
      p_papel: a.papel ?? null,
      p_aceito: a.aceito ?? false,
    }),
  salvarCarro: (a: {
    modelo: string;
    cor: string;
    placa: string;
    puestos: number;
    declaracao: boolean;
  }) =>
    chamar<{ em_revisao: boolean }>("salvar_carro", {
      p_modelo: a.modelo,
      p_cor: a.cor,
      p_placa: a.placa,
      p_puestos: a.puestos,
      p_declaracao: a.declaracao,
    }),
  /** PY-313 · C3 nova. papel e aceito só no primeiro cadastro (conta antiga e V7 "datos": omitir). */
  salvarIdentidade: (a: {
    nombres: string;
    apellidos: string;
    /** "V12345678" ou "E…"; o servidor tira pontos, espaços e hífen. */
    cedula: string;
    /** "AAAA-MM-DD" */
    nascimento: string;
    papel?: Papel;
    aceito?: boolean;
  }) =>
    chamar<Vazio>("salvar_identidade", {
      p_nombres: a.nombres,
      p_apellidos: a.apellidos,
      p_cedula: a.cedula,
      p_nascimento: a.nascimento,
      p_papel: a.papel ?? null,
      p_aceito: a.aceito ?? false,
    }),
  /** PY-313 · V1 (conta), V5 na troca de carro, V6 na troca de foto. Abre ou retoma; na V7, nova tentativa. */
  iniciarVerificacao: (tipo: TipoVerificacao) =>
    chamar<{ verificacao: Verificacao }>("iniciar_verificacao", {
      p_tipo: tipo,
    }),
  /** PY-313 · [Enviar]: só depois de subir as fotos (servicos/fotosVerificacao.ts). */
  enviarVerificacao: (verificacaoId: string) =>
    chamar<{ verificacao: Verificacao }>("enviar_verificacao", {
      p_verificacao: verificacaoId,
    }),
  registrarPushToken: (a: { token: string; instalacaoId: string }) =>
    chamar<Vazio>("registrar_push_token", {
      p_token: a.token,
      p_instalacao_id: a.instalacaoId,
    }),
  registrarEventos: (lote: EventoCliente[]) =>
    chamar<{ aceitos: number; recusados: number }>("registrar_eventos", {
      p_lote: lote,
    }),
  /** PY-081 */
  esquinaMaisProxima: (a: { lat: number; lng: number }) =>
    chamar<{ tipo: "cruzamento" | "rua" | "sem_nome"; nome: string | null }>(
      "esquina_mais_proxima",
      {
        p_lat: a.lat,
        p_lng: a.lng,
      },
    ),
  /** PY-200 */
  reportar: (a: { apartado: string; motivo: MotivoReport; texto?: string }) =>
    chamar<{ report_id: string }>("reportar", {
      p_apartado: a.apartado,
      p_motivo: a.motivo,
      p_texto: a.texto ?? null,
    }),
  /** PY-205 */
  apagarConta: () => chamar<Vazio>("apagar_conta"),
  /** PY-315 · E1: só a passageira, até 24 h depois de subir */
  avaliar: (a: { apartado: string; nota: 1 | 2 | 3 | 4 | 5 }) =>
    chamar<RespostaAvaliar>("avaliar", {
      p_apartado: a.apartado,
      p_nota: a.nota,
    }),

  // ── Passageiro ────────────────────────────────────────────────────────────
  /** PY-340 · P1: grupos (trayecto canônico, sentido) com carro livre a ≤ 5 km, até 40. */
  rodandoAhora: (a: { lat: number; lng: number }) =>
    chamar<RespostaRodandoAhora>("rodando_ahora", {
      p_lat: a.lat,
      p_lng: a.lng,
    }),
  /**
   * PY-341 · P2 [Esperar aquí] e "Lo de siempre": 1 a 3 alvos (D-094 item 4).
   * Erros: invalido {campo: alvos|posicao|referencia}, indisponivel (oculto),
   * texto_bloqueado {campo: referencia|esquina}, estado_mudou, limite.
   */
  criarBusca: (a: {
    alvos: Alvo[];
    lat: number;
    lng: number;
    esquinaNome: string | null;
    referencia: string | null;
  }) =>
    chamar<{ busca_id: string }>("criar_busca", {
      p_alvos: a.alvos.map((x) => ({
        trayecto_id: x.trayecto_id,
        sentido: x.sentido,
      })),
      p_lat: a.lat,
      p_lng: a.lng,
      p_esquina_nome: a.esquinaNome,
      p_referencia: a.referencia,
    }),
  /** PY-085 */
  vienenHaciaTi: (a: {
    busca: string;
    cuantos: number;
    exibidos: string[];
    modo: "abertura" | "lista" | "proximo";
    pedidoAnterior?: string;
  }) =>
    chamar<ListaVienen>("vienen_hacia_ti", {
      p_busca: a.busca,
      p_cuantos: a.cuantos,
      p_exibidos: a.exibidos,
      p_modo: a.modo,
      p_pedido_anterior: a.pedidoAnterior ?? null,
    }),
  /** PY-102 */
  apartar: (a: {
    busca: string;
    chofer: string;
    cuantos: number;
    origem: "lista" | "proximo";
    pedidoAnterior?: string;
  }) =>
    chamar<{ pedido: PedidoPassageiro }>("apartar", {
      p_busca: a.busca,
      p_chofer: a.chofer,
      p_cuantos: a.cuantos,
      p_origem: a.origem,
      p_pedido_anterior: a.pedidoAnterior ?? null,
    }),
  /** PY-104 */
  cancelarPedido: (pedido: string) =>
    chamar<{ pedido: PedidoPassageiro }>("cancelar_pedido", {
      p_pedido: pedido,
    }),
  /** PY-309 · D-077: a posição dela no embarque, só para o chofer; nulos = parar */
  posicaoEmbarque: (
    apartado: string,
    p: { lat: number; lng: number; precisaoM: number | null } | null,
  ) =>
    chamar<RespostaEmbarque>("posicao_embarque", {
      p_apartado: apartado,
      p_lat: p?.lat ?? null,
      p_lng: p?.lng ?? null,
      p_precisao_m: p?.precisaoM ?? null,
    }),
  /** PY-309 · D-077: [Aquí estoy] do chofer a ≤ 150 m → B11 para ela */
  /** PY-335 (D-089): [Llegué]; `longe` acima de llegue_max_m */
  llegue: (apartado: string) =>
    chamar<{ apartado: ApartadoChofer }>("llegue", { p_apartado: apartado }),
  /** PY-107 */
  acaoApartado: (apartado: string, a: AcaoApartado) =>
    chamar<{
      apartado: ApartadoPassageiro | ApartadoChofer;
      /** só nas ações do chofer */
      sessao?: SessaoEstado;
    }>("acao_apartado", {
      p_apartado: apartado,
      p_acao: a.acao,
      p_motivo: "motivo" in a ? a.motivo : null,
    }),

  // ── Chofer ────────────────────────────────────────────────────────────────
  /**
   * PY-339 · CH1 [Salir a rodar] com um trayecto da lista dele. Erros: nao_aprovado,
   * invalido {campo: trayecto|sentido|livres|posicao|carro}, indisponivel (oculto).
   */
  sairARodar: (a: {
    trayectoId: string;
    sentido: Sentido;
    livres: number;
    lat: number;
    lng: number;
  }) =>
    chamar<{ sessao: SessaoEstado; proximo_intervalo: number }>(
      "sair_a_rodar",
      {
        p_trayecto_id: a.trayectoId,
        p_sentido: a.sentido,
        p_livres: a.livres,
        p_lat: a.lat,
        p_lng: a.lng,
      },
    ),
  /** PY-062 */
  ping: (a: {
    lat: number;
    lng: number;
    velKmh: number | null;
    precisaoM: number | null;
    tsCliente: string;
    simulado: boolean;
  }) =>
    chamar<RespostaPing>("ping", {
      p_lat: a.lat,
      p_lng: a.lng,
      p_vel_kmh: a.velKmh,
      p_precisao_m: a.precisaoM,
      p_ts_cliente: a.tsCliente,
      p_simulado: a.simulado,
    }),
  /** PY-063; PY-339: op `trayecto` (só parado) → em_movimento, tem_apartados, invalido, indisponivel */
  atualizarRodar: (o: OperacaoRodar) =>
    chamar<RespostaRodar>("atualizar_rodar", { p_op: o.op, p_dados: o.dados }),
  /** PY-063 */
  /** `motivoSigues`: só no [Dejar de rodar] do A9 (evento sigues_rodando). */
  deixarDeRodar: (confirmado: boolean, motivoSigues?: "silencios" | "parado") =>
    chamar<RespostaRodar>("deixar_de_rodar", {
      p_confirmado: confirmado,
      p_motivo_sigues: motivoSigues ?? null,
    }),
  // ── Trayectos do chofer (PY-338; D-090, D-094) ───────────────────────────
  /**
   * CH1a/CH1b [No, el mío es otro]: cria e já entra. Erros: nao_aprovado;
   * invalido {campo: ponta_a|ponta_b|pasa_por, motivo: vazia|longa | ponta_b iguais | posicao};
   * texto_bloqueado {campo, motivo}; em_movimento; limite {motivo: trayectos|dia};
   * ya_existe {trayecto (com n_choferes_30d)}. Use `falhaTrayecto` (resposta.ts).
   */
  criarTrayecto: (a: {
    pontaA: string;
    pontaB: string;
    pasaPor: string | null;
    lat: number;
    lng: number;
  }) =>
    chamar<{ trayecto: Trayecto }>("criar_trayecto", {
      p_ponta_a: a.pontaA,
      p_ponta_b: a.pontaB,
      p_pasa_por: a.pasaPor,
      p_lat: a.lat,
      p_lng: a.lng,
    }),
  /** CH1a [Seguir] → CH1b "¿Es uno de estos?": até 5, a ≤ 20 km, usados em 60 dias. */
  trayectosParecidos: (a: {
    pontaA: string;
    pontaB: string;
    lat: number;
    lng: number;
  }) =>
    chamar<{ trayectos: TrayectoParecido[] }>("trayectos_parecidos", {
      p_ponta_a: a.pontaA,
      p_ponta_b: a.pontaB,
      p_lat: a.lat,
      p_lng: a.lng,
    }),
  /** CH1b [Es este]: idempotente. Erros: nao_aprovado, indisponivel, limite {motivo: trayectos}. */
  entrarTrayecto: (id: string) =>
    chamar<{ trayecto: Trayecto }>("entrar_trayecto", { p_id: id }),
  /** "¿Dejar este trayecto?" [Sí, dejar]. Erro: rodando (rodando com ele). */
  sairTrayecto: (id: string) => chamar<Vazio>("sair_trayecto", { p_id: id }),
  /** CH1 "Tus trayectos" e C6 "Mis trayectos" (inclui os ocultos, com `oculto`). */
  meusTrayectos: () => chamar<{ trayectos: MeuTrayecto[] }>("meus_trayectos"),
  // trayecto_publico NÃO passa por aqui: vai sem sessão (api/trayectoPublico.ts, D-093).

  /** PY-103 */
  responderPedido: (pedido: string, resposta: "si" | "no") =>
    // Sí: o apartado (com o nome da passageira); No: vazio
    chamar<{ apartado?: ApartadoChofer }>("responder_pedido", {
      p_pedido: pedido,
      p_resposta: resposta,
    }),
  /** PY-025/PY-027 */
  recibo: (a: {
    tipo: "pedido";
    id: string;
    /** O toque na resposta já vale como recibo: não chame `recibo` com ele. */
    canal: "realtime" | "push";
  }) =>
    chamar<{
      estado: string;
      expira_em?: string;
    }>("recibo", {
      p_tipo: a.tipo,
      p_id: a.id,
      p_canal: a.canal,
    }),
};

export type Rpc = typeof rpc;
