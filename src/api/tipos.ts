// Contrato entre o app e as RPCs (arq §4.1, §4.2). As trilhas trabalham contra
// estes tipos; quem implementa uma RPC no SQL segue os nomes daqui.
// Campos marcados "forma final no PY-xxx" ainda podem ganhar campos (só crescer, arq §9.8).

export type Papel = "passageiro" | "chofer";
export type Sentido = "a" | "b";

/** Códigos de {ok:false} (arq §4.1). */
export type CodigoErro =
  | "vencido"
  | "estado_mudou"
  | "indisponivel"
  | "muito_perto"
  | "sem_puestos"
  | "tem_apartados"
  | "em_movimento"
  | "rodando"
  | "texto_bloqueado"
  | "limite"
  | "invalido"
  | "suspenso"
  | "ja_reportado";

export type RespostaOk<T> = { ok: true; agora: string } & T;
export type RespostaErro = {
  ok: false;
  erro: CodigoErro;
  agora: string;
  /** Campo recusado em `invalido`/`texto_bloqueado` (C3, C4). */
  campo?: string;
  estado?: RespostaOk<EstadoAtual>;
};
export type Resposta<T> = RespostaOk<T> | RespostaErro;

// ── config_app ───────────────────────────────────────────────────────────────
export type ChaveParametro =
  | "chegada_m"
  | "tolerancia_s"
  | "pedido_resposta_s"
  | "pedido_folga_s"
  | "recibo_pedido_s"
  | "silencios_para_sigues"
  | "velocidade_parado_kmh"
  | "lista_raio_min_m"
  | "ping_vivo_s"
  | "lista_raio_max_m"
  | "aproximacao_m"
  | "aproximacao_pings"
  | "parado_na_lista_s"
  | "lista_max_carros"
  | "arredondar_m"
  | "apartado_max_min"
  | "vencer_apos_tolerancia_min";

export interface ConfigApp {
  parametros: Record<ChaveParametro, number>;
  parametros_ponta: Record<string, Partial<Record<ChaveParametro, number>>>;
  config: {
    versao_minima: string;
    otp_canal: "sms" | "whatsapp";
    contato_suporte: string;
  };
}

// ── estado_atual ─────────────────────────────────────────────────────────────
export type Cadastro = "C3" | "C4" | "completo";

export interface Carro {
  modelo: string;
  cor: string;
  placa: string;
  puestos: number;
}

/** Chofer rodando (forma final no PY-065). */
export interface SessaoEstado {
  id: string;
  estado: "rodando" | "fora";
  /** Só na sessão que acabou de cair: `sem_ping` faz a CH1 abrir com a faixa (spec §1.4 item 6). */
  motivo_fim?:
    "dejar_de_rodar" | "com_apartados" | "suspenso" | "sem_ping" | null;
  ponta_a: string;
  ponta_b: string;
  sentido: Sentido;
  puestos_total: number;
  livres: number;
  ocupados: number;
  apartados_n: number;
  ultimo_ping_em: string | null;
  iniciou_em: string;
  pedidos_recebidos: number;
  seq: number;
}

export type EstadoPedido =
  | "criado"
  | "entregue"
  | "aceito"
  | "recusado"
  | "sem_resposta"
  | "sem_recibo"
  | "sem_puestos"
  | "chofer_saiu"
  | "cancelado";

/** Pedido aberto, do lado de quem pergunta ou de quem responde (forma final no PY-108). */
export interface PedidoEstado {
  id: string;
  estado: EstadoPedido;
  cuantos: number;
  distancia_m: number;
  expira_em: string;
  seq: number;
  /** Passageiro: quem está sendo perguntado. */
  chofer?: { nome: string; carro: Carro };
  /** Chofer: o que a CH2 mostra. */
  esquina_nome?: string | null;
  referencia?: string | null;
}

export type EstadoApartado =
  | "ativo"
  | "perto"
  | "chegando"
  | "tolerancia"
  | "tolerancia_vencida"
  | "fechado";
export type ResultadoApartado =
  | "subiu_chofer"
  | "subiu_passageiro"
  | "nao_estava"
  | "cancelado"
  | "nao_chegou_valido"
  | "nao_chegou_invalido"
  | "sem_aproximacao"
  | "chofer_nao_pode"
  | "chofer_parou"
  | "vencido";

/** Apartado ativo do passageiro (P5; forma final no PY-108). */
export interface ApartadoPassageiro {
  id: string;
  estado: EstadoApartado;
  resultado: ResultadoApartado | null;
  puestos: number;
  chofer: { nome: string; carro: Carro; letreiro: string };
  distancia_m: number | null;
  tolerancia_fim: string | null;
  ultima_queda_em: string | null;
  ultimo_ping_em: string | null;
  seq: number;
}

/** Apartado ativo visto pelo chofer (CH3; forma final no PY-108). */
export interface ApartadoChofer {
  id: string;
  estado: EstadoApartado;
  puestos: number;
  nome: string;
  esquina_nome: string | null;
  referencia: string | null;
  distancia_m: number | null;
  tolerancia_fim: string | null;
  seq: number;
}

export interface BuscaEstado {
  id: string;
  ponta: string;
  esquina_nome: string | null;
  referencia: string | null;
}

export interface Viagem {
  apartado_id: string;
  quando: string;
  /** Passageiro: nome e carro do chofer; chofer: nome do passageiro. */
  nome: string;
  carro?: Carro;
}

export interface EstadoAtual {
  usuario: {
    id: string;
    telefone: string;
    nome: string | null;
    papel: Papel | null;
    suspenso: boolean;
  };
  cadastro: Cadastro;
  carro: Carro | null;
  sessao: SessaoEstado | null;
  pedido: PedidoEstado | null;
  apartado: ApartadoPassageiro | null;
  busca: BuscaEstado | null;
  apartados: ApartadoChofer[];
  viagens?: Viagem[];
}

// ── Eventos que o app grava (arq §11.1; espelha interno.tipos_evento_cliente) ─
export const TIPOS_EVENTO_CLIENTE = [
  "cadastro_passo",
  "otp_verificado",
  "permissao",
  "c8_exibida",
  "modelo_celular",
  "sessao_encerrada",
  "destino_escolhido",
  "esquina_marcada",
  "cuantos_alterado",
  "proximo_aceito",
  "proximo_ver_lista",
  "compartir_viaje",
  "push_latencia",
  "reconexao",
] as const;
export type TipoEventoCliente = (typeof TIPOS_EVENTO_CLIENTE)[number];

export interface EventoCliente {
  tipo: TipoEventoCliente;
  ts_cliente: string;
  versao_app?: string;
  dados?: Record<string, unknown>;
}

// ── Passageiro ───────────────────────────────────────────────────────────────
export interface PontaRodando {
  ponta: string;
  carros: number;
}

/** Cartão da P3 (colunas de interno.candidatos, arq §4.6; forma final no PY-085). Sem estrelas (v1.1). */
export interface CarroLista {
  chofer_id: string;
  sessao_id: string;
  nome: string;
  modelo: string;
  cor: string;
  /** de onde vem */
  ponta_origem: string;
  /** para onde vai */
  ponta_destino: string;
  livres: number;
  /** já arredondada a `arredondar_m` */
  distancia_m: number;
  lat: number;
  lng: number;
}

/** Por que um carro exibido saiu da lista (arq §4.6). Sem motivo, ele some sem cartão cinza (D-055). */
export type MotivoSaida =
  | "deixou_de_rodar"
  | "sem_sinal"
  | "outro_pedido"
  | "lotou"
  | "trocou_sentido"
  | "chegando"
  | "ja_passou";

export interface ListaVienen {
  carros: CarroLista[];
  saidas: { chofer_id: string; motivo: MotivoSaida }[];
}

export type AcaoApartado =
  | { acao: "ja_subi" }
  | {
      acao: "cancelar";
      motivo: "nao_preciso" | "nao_chegou" | "sem_aproximacao";
    }
  | { acao: "subiu" }
  | { acao: "nao_estava" }
  | { acao: "nao_vou_poder_passar" }
  | { acao: "vencido_si" }
  | { acao: "vencido_no" };

export type MotivoReport =
  | "me_tratou_mal"
  | "letreiro_falso"
  | "carro_nao_confere"
  | "marcou_que_subi"
  | "outro";

// ── Chofer ───────────────────────────────────────────────────────────────────
export interface RespostaPing {
  proximo_intervalo: number;
  seq: number;
  /** `fora` ou `suspenso`: a task para o serviço (arq §9.5). */
  sessao_estado: "rodando" | "fora";
  /** Para repostar a notificação fixa (arq §7.5). */
  livres: number;
  /** Leitura fora de ordem ou a < 3 s da anterior: nada mudou. */
  ignorado?: boolean;
  distancias: { apartado_id: string; distancia_m: number }[];
}

export type OperacaoRodar =
  | { op: "sentido"; dados: { confirmado: boolean } }
  | { op: "letreiro"; dados: { ponta_a: string; ponta_b: string } }
  | {
      op: "assentos";
      dados: {
        mov: "montou" | "baixou" | "lleno";
        origem: "tela" | "notificacao" | "lleno" | "deshacer";
      };
    }
  | { op: "sigues"; dados: { motivo?: "silencios" | "parado" } };

/** atualizar_rodar e deixar_de_rodar devolvem a sessão como ficou (PY-063). */
export interface RespostaRodar {
  sessao: SessaoEstado | null;
}

// ── Edge pedir-codigo (arq §8.2, PY-047) ──────────────────────────────────
// Sem JWT. Erro de negócio volta com status 200; 5xx → "Algo falló de nuestro lado".
export type PedidoCodigo = {
  telefone: string; // E.164 (normalizarTelefone)
  instalacao_id: string; // Application.getAndroidId()
  canal?: "sms" | "whatsapp"; // reenvio da C2 pelo outro canal
};

export type RespostaPedirCodigo =
  | { ok: true; canal: "sms" | "whatsapp" }
  | { ok: false; erro: "numero_invalido" | "limite" | "teto" | "servidor" };
