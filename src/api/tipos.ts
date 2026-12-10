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
  | "ja_reportado"
  /** D-089: [Llegué] longe demais do pino (llegue_max_m). */
  | "longe"
  /** D-080: conta não aprovada tentou apartar ou sair a rodar (diálogo de verificacao.ts). */
  | "nao_aprovado"
  /** C3: a cédula já é de outra conta. */
  | "cedula_em_uso"
  /** D-090 (CH1a): o mesmo par já existe a ≤ 20 km; vem com `trayecto`. */
  | "ya_existe";

export type RespostaOk<T> = { ok: true; agora: string } & T;
export type RespostaErro = {
  ok: false;
  erro: CodigoErro;
  agora: string;
  /** Campo recusado em `invalido`/`texto_bloqueado` (C3, C4). */
  campo?: string;
  /**
   * Por que o campo foi recusado, quando o servidor diz (ex.: `vazia`, `longa`, `iguais`;
   * `texto_bloqueado`: palavra/telefone/arroba/link/preco/oculto; `limite`: trayectos/dia).
   */
  motivo?: string;
  /** `ya_existe` (criar_trayecto): o trayecto que já existe, para a CH1b [Es este]. */
  trayecto?: TrayectoParecido;
  estado?: RespostaOk<EstadoAtual>;
};
export type Resposta<T> = RespostaOk<T> | RespostaErro;

// ── config_app ───────────────────────────────────────────────────────────────
export type ChaveParametro =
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
  | "llegue_max_m"
  | "saida_apos_llegue_m";

export interface ConfigApp {
  parametros: Record<ChaveParametro, number>;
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
  /** D-090: o trayecto da saída. As pontas abaixo são a CÓPIA do letreiro na hora. */
  trayecto_id: string;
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

/** O carro e o chofer, para o passageiro depois do Sí (B1, P5; interno.dados_do_carro). */
export interface CarroDoChofer {
  chofer_id: string;
  nome_chofer: string | null;
  modelo: string | null;
  cor: string | null;
  placa: string | null;
  ponta_origem: string;
  ponta_destino: string;
  /** PY-315 (D-083): "32 viajes en Puesto Ya"; 0 = não mostra. Servidor velho: ausente */
  viagens?: number;
  /** PY-315 (D-047): "★ 4,8", só com 5+ notas em 90 dias; senão null */
  calificacao?: number | null;
}

/** Pedido do lado da passageira (P4; interno.pedido_json). */
export interface PedidoPassageiro {
  id: string;
  busca_id: string;
  estado: EstadoPedido;
  cuantos: number;
  distancia_m: number;
  origem: "lista" | "proximo";
  criado_em: string;
  seq: number;
  chofer: {
    id: string;
    nome: string | null;
    modelo: string | null;
    cor: string | null;
    ponta_origem: string;
    ponta_destino: string;
  };
}

/** Pedido do lado do chofer (CH2; o mesmo do A2, sem o nome da passageira, D-019). */
export interface PedidoChofer {
  id: string;
  estado: EstadoPedido;
  cuantos: number;
  distancia_m: number;
  esquina_nome: string | null;
  referencia: string | null;
  expira_em: string;
  recibo_em: string | null;
  repostado: boolean;
  seq: number;
  /** PY-315 (D-083): viagens dela, só com 3 ou mais ("12 viajes en Puesto Ya") */
  viagens?: number | null;
  /** PY-315: menos de 3 viagens → "Cuenta nueva" */
  cuenta_nueva?: boolean;
  /** PY-332 (D-087): a esquina da busca (grade de ~55 m), para o mapa da CH2 */
  lat?: number | null;
  lng?: number | null;
}

/** Pedido aberto: a forma depende do papel. */
export type PedidoEstado = PedidoPassageiro | PedidoChofer;

/** D-089: `chegou` = o chofer apertou [Llegué]; não há mais tolerância. */
export type EstadoApartado = "ativo" | "perto" | "chegou" | "fechado";
export type ResultadoApartado =
  | "subiu_chofer"
  | "subiu_passageiro"
  | "nao_estava"
  | "cancelado"
  | "nao_chegou" // "José no llegó": só métrica, sem falta (D-089)
  | "sem_aproximacao"
  | "chofer_nao_pode"
  | "chofer_parou"
  | "vencido"
  /** D-089: afastou-se depois do Llegué sem marcar nada (A10 ao chofer, sem push a ela) */
  | "chofer_saiu";

/** Apartado da passageira (P5; interno.apartado_para_passageiro). */
export interface ApartadoPassageiro {
  id: string;
  pedido_id: string;
  busca_id: string;
  estado: EstadoApartado;
  resultado: ResultadoApartado | null;
  puestos: number;
  esquina_nome: string | null;
  referencia: string | null;
  distancia_m: number | null;
  /** D-089: quando o chofer apertou [Llegué] */
  chegou_em?: string | null;
  ultima_queda_em: string | null;
  ultimo_ping_em: string | null;
  aceito_em: string;
  fechado_em: string | null;
  seq: number;
  carro: CarroDoChofer;
  /** D-077: até quando vale o embarque (null = fora dele); servidor velho: ausente */
  embarque_ate?: string | null;
  /** PY-315 (D-082): "PY-4821", para o Compartir */
  codigo?: string;
  /** PY-315 (D-081): caminho da foto do chofer no bucket; só com o apartado ativo */
  foto_chofer?: string | null;
}

/** Apartado visto pelo chofer (CH3; interno.apartado_para_chofer). Nome só depois do Sí. */
export interface ApartadoChofer {
  id: string;
  nome: string | null;
  esquina_nome: string | null;
  referencia: string | null;
  puestos: number;
  estado: EstadoApartado;
  resultado: ResultadoApartado | null;
  /** Resposta ao A10 ("¿Se montó María?"). */
  resposta_vencido: "si" | "no" | null;
  distancia_m: number | null;
  /** D-089: quando apertou [Llegué] */
  chegou_em?: string | null;
  /** D-089: a ≤ llegue_max_m do pino, antes do Llegué: mostra o botão */
  pode_llegar?: boolean;
  seq: number;
  /** esquina do apartado para o pino do mapa da CH3 (D-076); servidor velho: ausente */
  lat?: number | null;
  lng?: number | null;
  /** D-077: até quando vale o embarque (null = fora dele) */
  embarque_ate?: string | null;
  /** PY-315 (D-081): caminho da foto dela no bucket; só com o apartado ativo */
  foto?: string | null;
}

export interface BuscaEstado {
  id: string;
  /** D-094: 1 a 3 pares (trayecto canônico, sentido), com as pontas para desenhar. */
  alvos: AlvoBusca[];
  esquina_nome: string | null;
  referencia: string | null;
  /** a esquina marcada (já na grade de ~55 m): a P3 centra o mapa nela */
  lat: number;
  lng: number;
}

/** C6 › Reportar un viaje de hoy: apartados das últimas 24 h. */
export interface Viagem {
  apartado_id: string;
  aceito_em: string;
  fechado_em: string | null;
  resultado: ResultadoApartado | null;
  esquina_nome: string | null;
  /** Passageira: o nome do chofer; chofer: o da passageira. */
  nome: string | null;
  /** Só na passageira: o carro do chofer (C7 "Sobre José · Malibu blanco AB 123 CD"); chofer: null. */
  modelo: string | null;
  cor: string | null;
  placa: string | null;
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
  /** PY-313 (D-080, D-082). */
  identidade: Identidade;
  verificacao: VerificacaoEstado;
  /** PY-315 · E1 a mostrar (passageira): viagem que subiu há 10 min–24 h, sem nota */
  estrelas_pendente?: EstrelasPendente | null;
  /** PY-315 · C6 do chofer: média (só com 5+ notas) e quantidade em 90 dias */
  calificacao?: Calificacao | null;
}

// ── Sinais de confiança (PY-315; D-047, D-081, D-082, D-083) ─────────────────
export interface EstrelasPendente {
  apartado_id: string;
  nome_chofer: string | null;
  fechado_em: string;
}

export interface Calificacao {
  /** null com menos de 5 notas: "Todavía no tienes calificación…" */
  media: number | null;
  n: number;
}

/** E1: tocar uma estrela já envia; repetir devolve ja_avaliado (a tela agradece igual). */
export interface RespostaAvaliar {
  ja_avaliado: boolean;
}

// ── Identidade e verificação (PY-313; spec C3, V1–V7, §4.4) ──────────────────
/** Dados da C3 nova. Tudo null em conta criada antes da D-080 (passa pela C3 só com estes campos). */
export interface Identidade {
  nombres: string | null;
  apellidos: string | null;
  /** Máscara "V-••••5678"; o número nunca volta ao app. */
  cedula: string | null;
  tem_foto: boolean;
  /** Caminho da foto de perfil aprovada no bucket (FotoPerfil); null sem foto. */
  foto: string | null;
}

export type EstadoConta =
  "sem_enviar" | "en_revision" | "aprobada" | "rechazada" | "bloqueada";

export type TipoVerificacao = "conta" | "carro" | "perfil";

/** Nome do arquivo no bucket: {usuario}/{verificacao}/{peca}.jpg */
export type Peca = "cedula" | "selfie" | "licencia" | "carro" | "perfil";

/** Os seis motivos fixos da V7 (o texto está em t.verificacao.motivos). */
export type MotivoRejeicao =
  "cedula" | "selfie" | "datos" | "licencia" | "placa" | "perfil";

export type Gesto = "uno" | "dos" | "tres" | "pulgar";

/** interno.verificacao_json */
export interface Verificacao {
  id: string;
  tipo: TipoVerificacao;
  estado:
    | "rascunho"
    | "en_revision"
    | "aprobada"
    | "rechazada"
    | "bloqueada"
    | "expirada";
  /** 1, 2 ou 3 (a 3ª rejeição bloqueia). */
  tentativa: number;
  /** Sorteado pelo servidor; o mesmo nos [Repetir] da tentativa (V3). */
  gesto: Gesto | null;
  motivos: MotivoRejeicao[];
  /** Só em rascunho: as peças que ainda não estão no bucket, na ordem das telas. */
  pecas_faltando: Peca[] | null;
  /** Prefixo no bucket: "{usuario}/{verificacao}". */
  pasta: string;
  enviado_em: string | null;
  decidido_em: string | null;
}

export interface VerificacaoEstado {
  estado: EstadoConta;
  /** Parâmetro verificacao_obrigatoria: false até o APK com câmera (PY-330). */
  obrigatoria: boolean;
  /** A verificação da conta mais recente (qualquer estado), ou null se nunca começou. */
  conta: Verificacao | null;
  /** Troca de carro ou de foto aberta (rascunho, en_revision ou rechazada). */
  carro: Verificacao | null;
  perfil: Verificacao | null;
  /** Carro novo esperando a revisão (o atual segue valendo). */
  carro_pendente: {
    modelo: string;
    cor: string;
    placa: string;
    puestos_total: number;
  } | null;
}

// ── Eventos que o app grava (arq §11.1; espelha interno.tipos_evento_cliente) ─
export const TIPOS_EVENTO_CLIENTE = [
  "cadastro_passo",
  "otp_verificado",
  "permissao",
  "c8_exibida",
  "modelo_celular",
  "sessao_encerrada",
  // R12 (D-093): sem id do seguido e sem o texto do filtro (o servidor filtra os dados)
  "trayecto_escolhido", // { n_alvos: 1–3, origem: OrigemEscolha }
  "oferta_vazia", // { celula } (a do rodando_ahora)
  "seguir_alterado", // { delta: 1 | -1 }
  "link_trayecto_compartilhado", // { trayecto_id }; gravado sem usuário
  "trayecto_ya_existe_aceito", // { trayecto_id } ([Es este] depois do ya_existe)
  "esquina_marcada",
  "cuantos_alterado",
  "proximo_aceito",
  "proximo_ver_lista",
  "compartir_viaje",
  "push_latencia",
  "reconexao",
  "estrelas_pedidas", // PY-315: E1 exibida (apartado_id)
  "estrelas_puladas", // PY-315: E1 sumiu sem nota (apartado_id)
  "mapa_gesto", // D-097: { tela: p2|p3|p5, estado } quando o dedo tira o mapa de seguir
] as const;
export type TipoEventoCliente = (typeof TIPOS_EVENTO_CLIENTE)[number];

export interface EventoCliente {
  tipo: TipoEventoCliente;
  ts_cliente: string;
  versao_app?: string;
  dados?: Record<string, unknown>;
}

// ── Trayectos (R12; D-090 a D-095; contrato rodadas/12-resultado.md §4) ──────
// Sentido "a" = vai para a ponta_a (vem da ponta_b); "b" = vai para a ponta_b.

/** interno.trayecto_json: nunca quem criou nem quem roda nele (D-094 item 2). */
export interface Trayecto {
  id: string;
  ponta_a: string;
  ponta_b: string;
  pasa_por: string | null;
}

/** trayectos_parecidos e o `ya_existe` do criar_trayecto (CH1b). */
export interface TrayectoParecido extends Trayecto {
  /** "6 carros este mes": choferes distintos que rodaram nele em 30 dias */
  n_choferes_30d: number;
  /** só no trayectos_parecidos: o chofer já está nele ("Ya es tuyo") */
  meu?: boolean;
}

/** meus_trayectos (CH1, C6 "Mis trayectos"), do último usado para o mais antigo. */
export interface MeuTrayecto extends Trayecto {
  ultima_vez: string;
  /** oculto pelo fundador: a tela não mostra (some sem aviso, spec CH1) */
  oculto: boolean;
  /** sentido da última saída com ele; null se nunca rodou */
  ultimo_sentido: Sentido | null;
}

/**
 * trayecto_publico (link e conferência de fusão, sem sessão). `id` é sempre o canônico;
 * `unido_a` preenchido = o id pedido foi juntado a este; `invertido` = a fusão trocou A e B.
 */
export interface TrayectoPublico extends Trayecto {
  unido_a: string | null;
  invertido: boolean;
}

/** Um par (trayecto, sentido): o que a busca procura e o que se segue. */
export interface Alvo {
  trayecto_id: string;
  sentido: Sentido;
}

/** Alvo com as pontas para desenhar ("→ CENTRO", "desde Zona Industrial"). */
export interface AlvoBusca extends Alvo {
  ponta_origem: string;
  ponta_destino: string;
  pasa_por: string | null;
}

/** Um cartão do rodando_ahora (P1 "Rodando cerca"): só carros com puesto livre. */
export interface TrayectoRodando extends AlvoBusca {
  carros: number;
}

export interface RespostaRodandoAhora {
  /** geohash 6 da posição consultada: o `oferta_vazia` leva só isto */
  celula: string;
  /** até 40 grupos, do que tem mais carros; a tela mostra 8 */
  trayectos: TrayectoRodando[];
}

/** Origem do `trayecto_escolhido` (não distingue seguido de "Lo de siempre"). */
export type OrigemEscolha = "tus_trayectos" | "lista" | "filtro" | "link";

// ── Passageiro ───────────────────────────────────────────────────────────────

/** Rótulo de direção do cartão da P3 (D-075): o servidor só troca depois de ~30 s. */
export type DirecaoCarro = "vem" | "outra" | "parado";

/** Cartão da P3 (colunas de interno.candidatos, arq §4.6; D-075, D-083). */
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
  /** já arredondada no servidor: 100 m abaixo de 1 km, 0,5 km acima (D-075) */
  distancia_m: number;
  /** grade de ~250 m feita no servidor (D-074), nunca a posição exata */
  lat: number;
  lng: number;
  direcao: DirecaoCarro;
  /** a menos de 150 m: aparece sem [Apartar] ("Está llegando", D-075) */
  perto: boolean;
  /** PY-315: "32 viajes en Puesto Ya"; 0 = não mostra */
  viagens?: number;
  /** PY-315: "★ 4,8" só com 5+ notas em 90 dias; senão null (sem nota, nada, nem "Nuevo") */
  calificacao?: number | null;
}

/**
 * Por que um carro exibido saiu da lista (arq §4.6). Sem motivo, ele some sem cartão
 * cinza (D-055). `chegando` e `ja_passou` saíram com a D-075 (o carro fica na lista).
 */
export type MotivoSaida =
  "deixou_de_rodar" | "sem_sinal" | "outro_pedido" | "lotou" | "trocou_sentido";

export interface ListaVienen {
  carros: CarroLista[];
  saidas: { chofer_id: string; motivo: MotivoSaida }[];
}

export type AcaoApartado =
  | { acao: "ja_subi" }
  | {
      acao: "cancelar";
      /** sem_aproximacao: "José no se ha acercado" (D-075); o servidor confere o prazo */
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
  | "manejo_mal" // PY-315 (D-083), só passageira
  | "nao_era_a_pessoa" // PY-315 (D-081), só passageira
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
  /** Apartados ativos da sessão, para a notificação fixa ("[Se montó María]", arq §7.5). */
  distancias: {
    apartado_id: string;
    nome: string | null;
    distancia_m: number | null;
    estado: EstadoApartado;
  }[];
}

export type OperacaoRodar =
  | { op: "sentido"; dados: { confirmado: boolean } }
  /** D-090: troca de trayecto, só parado (no lugar do antigo `letreiro`). */
  | { op: "trayecto"; dados: { trayecto_id: string; sentido: Sentido } }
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

// ── Avisos e Realtime (arq §6.1; spec §3) ────────────────────────────────────
/**
 * A2–A11 do chofer; B1, B3a (No), B3b (sem resposta), B4–B10 do passageiro. A1 é local; B2 saiu
 * (D-052). A6, A7 e B11 saíram com a D-089; o B5 agora é "José llegó".
 */
export type TipoAviso =
  | `A${2 | 3 | 4 | 5 | 8 | 9 | 10 | 11}`
  | "B1"
  | "B3a"
  | "B3b"
  | `B${4 | 5 | 6 | 7 | 8 | 9 | 10}`;

/** O mesmo envelope chega pelo Realtime (evento `aviso`) e pelo push (`data.aviso`, em string). */
export interface EnvelopeAviso {
  aviso_id: string;
  tipo: TipoAviso;
  /** pedido, apartado ou sessão: a notificação usa como `identifier` */
  entidade_id: string;
  /** cresce a cada transição da entidade: o maior é o mais novo */
  seq: number;
  vence_em: string;
  enviado_em: string;
  /** só dados; o texto é do app (o servidor nunca manda frase) */
  dados: Record<string, unknown>;
}

export type CanalAviso = "realtime" | "push";

/** Evento `posicao` do canal (PY-109), a cada ping do chofer com apartado ativo. */
/** Resposta do posicao_embarque (D-077). Fora das condições: enviado=false e o motivo. */
export interface RespostaEmbarque {
  enviado: boolean;
  motivo?: "fim" | "parou" | "precisao" | "rapido" | "longe_do_pino";
  embarque_ate: string | null;
}

/** Evento `embarque` do canal do chofer: a posição dela no embarque, ou que parou. */
export interface PosicaoEmbarque {
  apartado_id: string;
  lat: number | null;
  lng: number | null;
  precisao_m: number | null;
  parou: boolean;
  /** hora do servidor do envio */
  em: string;
}

export interface PosicaoApartado {
  apartado_id: string;
  lat: number;
  lng: number;
  distancia_m: number;
  estado: EstadoApartado;
  seq: number;
  ultimo_ping_em: string;
}
