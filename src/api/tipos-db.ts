export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      admins: {
        Row: {
          criado_em: string;
          usuario_id: string;
        };
        ComputedFields: never;
        Insert: {
          criado_em?: string;
          usuario_id: string;
        };
        Update: {
          criado_em?: string;
          usuario_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "admins_usuario_id_fkey";
            columns: ["usuario_id"];
            isOneToOne: true;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
        ];
      };
      apartados: {
        Row: {
          aceito_em: string;
          busca_id: string;
          chegou_em: string | null;
          chofer_id: string | null;
          distancia_atual_m: number | null;
          embarque_ultimo_em: string | null;
          esquina: unknown;
          esquina_exata: unknown;
          esquina_nome: string | null;
          estado: string;
          fechado_em: string | null;
          id: string;
          marco_queda_m: number | null;
          menor_distancia_m: number | null;
          nasceu_perto: boolean;
          passageiro_id: string | null;
          pedido_id: string;
          perto_em: string | null;
          puestos: number;
          referencia: string | null;
          resposta_vencido: string | null;
          resultado: string | null;
          seq: number;
          sessao_id: string;
          subida_contestada: boolean;
          teto_em: string;
          trocou_sentido: boolean;
          ultima_queda_em: string | null;
        };
        ComputedFields: never;
        Insert: {
          aceito_em: string;
          busca_id: string;
          chegou_em?: string | null;
          chofer_id?: string | null;
          distancia_atual_m?: number | null;
          embarque_ultimo_em?: string | null;
          esquina: unknown;
          esquina_exata?: unknown;
          esquina_nome?: string | null;
          estado?: string;
          fechado_em?: string | null;
          id?: string;
          marco_queda_m?: number | null;
          menor_distancia_m?: number | null;
          nasceu_perto?: boolean;
          passageiro_id?: string | null;
          pedido_id: string;
          perto_em?: string | null;
          puestos: number;
          referencia?: string | null;
          resposta_vencido?: string | null;
          resultado?: string | null;
          seq?: number;
          sessao_id: string;
          subida_contestada?: boolean;
          teto_em: string;
          trocou_sentido?: boolean;
          ultima_queda_em?: string | null;
        };
        Update: {
          aceito_em?: string;
          busca_id?: string;
          chegou_em?: string | null;
          chofer_id?: string | null;
          distancia_atual_m?: number | null;
          embarque_ultimo_em?: string | null;
          esquina?: unknown;
          esquina_exata?: unknown;
          esquina_nome?: string | null;
          estado?: string;
          fechado_em?: string | null;
          id?: string;
          marco_queda_m?: number | null;
          menor_distancia_m?: number | null;
          nasceu_perto?: boolean;
          passageiro_id?: string | null;
          pedido_id?: string;
          perto_em?: string | null;
          puestos?: number;
          referencia?: string | null;
          resposta_vencido?: string | null;
          resultado?: string | null;
          seq?: number;
          sessao_id?: string;
          subida_contestada?: boolean;
          teto_em?: string;
          trocou_sentido?: boolean;
          ultima_queda_em?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "apartados_busca_id_fkey";
            columns: ["busca_id"];
            isOneToOne: false;
            referencedRelation: "buscas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "apartados_chofer_id_fkey";
            columns: ["chofer_id"];
            isOneToOne: false;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "apartados_passageiro_id_fkey";
            columns: ["passageiro_id"];
            isOneToOne: false;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "apartados_pedido_id_fkey";
            columns: ["pedido_id"];
            isOneToOne: true;
            referencedRelation: "pedidos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "apartados_sessao_id_fkey";
            columns: ["sessao_id"];
            isOneToOne: false;
            referencedRelation: "sessoes_rodar";
            referencedColumns: ["id"];
          },
        ];
      };
      avaliacoes: {
        Row: {
          apartado_id: string;
          chofer_id: string;
          criado_em: string;
          nota: number;
          passageiro_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          apartado_id: string;
          chofer_id: string;
          criado_em?: string;
          nota: number;
          passageiro_id?: string | null;
        };
        Update: {
          apartado_id?: string;
          chofer_id?: string;
          criado_em?: string;
          nota?: number;
          passageiro_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "avaliacoes_apartado_id_fkey";
            columns: ["apartado_id"];
            isOneToOne: true;
            referencedRelation: "apartados";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "avaliacoes_chofer_id_fkey";
            columns: ["chofer_id"];
            isOneToOne: false;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "avaliacoes_passageiro_id_fkey";
            columns: ["passageiro_id"];
            isOneToOne: false;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
        ];
      };
      buscas: {
        Row: {
          alvos: string[] | null;
          arredondada: boolean;
          criada_em: string;
          encerrada_em: string | null;
          encerrada_motivo: string | null;
          esquina: unknown;
          esquina_exata: unknown;
          esquina_nome: string | null;
          id: string;
          passageiro_id: string | null;
          referencia: string | null;
          ultima_consulta_em: string | null;
        };
        ComputedFields: never;
        Insert: {
          alvos?: string[] | null;
          arredondada?: boolean;
          criada_em?: string;
          encerrada_em?: string | null;
          encerrada_motivo?: string | null;
          esquina: unknown;
          esquina_exata?: unknown;
          esquina_nome?: string | null;
          id?: string;
          passageiro_id?: string | null;
          referencia?: string | null;
          ultima_consulta_em?: string | null;
        };
        Update: {
          alvos?: string[] | null;
          arredondada?: boolean;
          criada_em?: string;
          encerrada_em?: string | null;
          encerrada_motivo?: string | null;
          esquina?: unknown;
          esquina_exata?: unknown;
          esquina_nome?: string | null;
          id?: string;
          passageiro_id?: string | null;
          referencia?: string | null;
          ultima_consulta_em?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "buscas_passageiro_id_fkey";
            columns: ["passageiro_id"];
            isOneToOne: false;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
        ];
      };
      carros: {
        Row: {
          atualizado_em: string;
          chofer_id: string;
          cor: string;
          declaracao_em: string;
          modelo: string;
          placa: string;
          puestos_total: number;
        };
        ComputedFields: never;
        Insert: {
          atualizado_em?: string;
          chofer_id: string;
          cor: string;
          declaracao_em: string;
          modelo: string;
          placa: string;
          puestos_total: number;
        };
        Update: {
          atualizado_em?: string;
          chofer_id?: string;
          cor?: string;
          declaracao_em?: string;
          modelo?: string;
          placa?: string;
          puestos_total?: number;
        };
        Relationships: [
          {
            foreignKeyName: "carros_chofer_id_fkey";
            columns: ["chofer_id"];
            isOneToOne: true;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
        ];
      };
      carros_pendentes: {
        Row: {
          chofer_id: string;
          cor: string;
          criado_em: string;
          declaracao_em: string;
          modelo: string;
          placa: string;
          puestos_total: number;
        };
        ComputedFields: never;
        Insert: {
          chofer_id: string;
          cor: string;
          criado_em?: string;
          declaracao_em: string;
          modelo: string;
          placa: string;
          puestos_total: number;
        };
        Update: {
          chofer_id?: string;
          cor?: string;
          criado_em?: string;
          declaracao_em?: string;
          modelo?: string;
          placa?: string;
          puestos_total?: number;
        };
        Relationships: [
          {
            foreignKeyName: "carros_pendentes_chofer_id_fkey";
            columns: ["chofer_id"];
            isOneToOne: true;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
        ];
      };
      config: {
        Row: {
          chave: string;
          descricao: string | null;
          valor: string;
        };
        ComputedFields: never;
        Insert: {
          chave: string;
          descricao?: string | null;
          valor: string;
        };
        Update: {
          chave?: string;
          descricao?: string | null;
          valor?: string;
        };
        Relationships: [];
      };
      cruzamentos: {
        Row: {
          geo: unknown;
          id: number;
          rua_1: string;
          rua_2: string;
        };
        ComputedFields: never;
        Insert: {
          geo: unknown;
          id: number;
          rua_1: string;
          rua_2: string;
        };
        Update: {
          geo?: unknown;
          id?: number;
          rua_1?: string;
          rua_2?: string;
        };
        Relationships: [];
      };
      direcao_exibida: {
        Row: {
          bruta: string;
          bruta_desde: string;
          busca_id: string;
          direcao: string;
          sessao_id: string;
        };
        ComputedFields: never;
        Insert: {
          bruta: string;
          bruta_desde: string;
          busca_id: string;
          direcao: string;
          sessao_id: string;
        };
        Update: {
          bruta?: string;
          bruta_desde?: string;
          busca_id?: string;
          direcao?: string;
          sessao_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "direcao_exibida_busca_id_fkey";
            columns: ["busca_id"];
            isOneToOne: false;
            referencedRelation: "buscas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "direcao_exibida_sessao_id_fkey";
            columns: ["sessao_id"];
            isOneToOne: false;
            referencedRelation: "sessoes_rodar";
            referencedColumns: ["id"];
          },
        ];
      };
      eventos: {
        Row: {
          dados: NonNullable<Json>;
          id: number;
          papel: string | null;
          tipo: string;
          ts: string;
          ts_cliente: string | null;
          usuario_id: string | null;
          versao_app: string | null;
        };
        ComputedFields: never;
        Insert: {
          dados?: NonNullable<Json>;
          id?: never;
          papel?: string | null;
          tipo: string;
          ts?: string;
          ts_cliente?: string | null;
          usuario_id?: string | null;
          versao_app?: string | null;
        };
        Update: {
          dados?: NonNullable<Json>;
          id?: never;
          papel?: string | null;
          tipo?: string;
          ts?: string;
          ts_cliente?: string | null;
          usuario_id?: string | null;
          versao_app?: string | null;
        };
        Relationships: [];
      };
      fila_push: {
        Row: {
          aviso_id: string;
          criado_em: string;
          envelope: NonNullable<Json>;
          enviado_em: string | null;
          erro: string | null;
          id: number;
          reivindicado_em: string | null;
          simulado: boolean;
          tentativas: number;
          tipo: string;
          usuario_id: string;
          vence_em: string;
        };
        ComputedFields: never;
        Insert: {
          aviso_id: string;
          criado_em?: string;
          envelope: NonNullable<Json>;
          enviado_em?: string | null;
          erro?: string | null;
          id?: never;
          reivindicado_em?: string | null;
          simulado?: boolean;
          tentativas?: number;
          tipo: string;
          usuario_id: string;
          vence_em: string;
        };
        Update: {
          aviso_id?: string;
          criado_em?: string;
          envelope?: NonNullable<Json>;
          enviado_em?: string | null;
          erro?: string | null;
          id?: never;
          reivindicado_em?: string | null;
          simulado?: boolean;
          tentativas?: number;
          tipo?: string;
          usuario_id?: string;
          vence_em?: string;
        };
        Relationships: [];
      };
      liquidez: {
        Row: {
          carros_por_trayecto: NonNullable<Json>;
          carros_rodando: number;
          celula: string;
          foto_em: string;
        };
        ComputedFields: never;
        Insert: {
          carros_por_trayecto: NonNullable<Json>;
          carros_rodando: number;
          celula: string;
          foto_em: string;
        };
        Update: {
          carros_por_trayecto?: NonNullable<Json>;
          carros_rodando?: number;
          celula?: string;
          foto_em?: string;
        };
        Relationships: [];
      };
      otp_envios: {
        Row: {
          canal: string;
          criado_em: string;
          estado: string;
          id: number;
          instalacao_id: string;
          telefone: string;
        };
        ComputedFields: never;
        Insert: {
          canal: string;
          criado_em?: string;
          estado: string;
          id?: never;
          instalacao_id: string;
          telefone: string;
        };
        Update: {
          canal?: string;
          criado_em?: string;
          estado?: string;
          id?: never;
          instalacao_id?: string;
          telefone?: string;
        };
        Relationships: [];
      };
      parametros: {
        Row: {
          chave: string;
          descricao: string;
          maximo: number | null;
          minimo: number | null;
          valor: number;
        };
        ComputedFields: never;
        Insert: {
          chave: string;
          descricao: string;
          maximo?: number | null;
          minimo?: number | null;
          valor: number;
        };
        Update: {
          chave?: string;
          descricao?: string;
          maximo?: number | null;
          minimo?: number | null;
          valor?: number;
        };
        Relationships: [];
      };
      parametros_trayecto: {
        Row: {
          chave: string;
          trayecto_id: string;
          valor: number;
        };
        ComputedFields: never;
        Insert: {
          chave: string;
          trayecto_id: string;
          valor: number;
        };
        Update: {
          chave?: string;
          trayecto_id?: string;
          valor?: number;
        };
        Relationships: [
          {
            foreignKeyName: "parametros_trayecto_chave_fkey";
            columns: ["chave"];
            isOneToOne: false;
            referencedRelation: "parametros";
            referencedColumns: ["chave"];
          },
          {
            foreignKeyName: "parametros_trayecto_trayecto_id_fkey";
            columns: ["trayecto_id"];
            isOneToOne: false;
            referencedRelation: "trayectos";
            referencedColumns: ["id"];
          },
        ];
      };
      pedidos: {
        Row: {
          apartado_id: string | null;
          busca_id: string;
          chofer_id: string | null;
          criado_em: string;
          cuantos: number;
          distancia_m: number;
          estado: string;
          expira_em: string;
          id: string;
          origem: string;
          passageiro_id: string | null;
          pedido_anterior_id: string | null;
          recibo_canal: string | null;
          recibo_em: string | null;
          repostado_em: string | null;
          respondido_em: string | null;
          seq: number;
          sessao_id: string;
        };
        ComputedFields: never;
        Insert: {
          apartado_id?: string | null;
          busca_id: string;
          chofer_id?: string | null;
          criado_em?: string;
          cuantos: number;
          distancia_m: number;
          estado?: string;
          expira_em: string;
          id?: string;
          origem: string;
          passageiro_id?: string | null;
          pedido_anterior_id?: string | null;
          recibo_canal?: string | null;
          recibo_em?: string | null;
          repostado_em?: string | null;
          respondido_em?: string | null;
          seq?: number;
          sessao_id: string;
        };
        Update: {
          apartado_id?: string | null;
          busca_id?: string;
          chofer_id?: string | null;
          criado_em?: string;
          cuantos?: number;
          distancia_m?: number;
          estado?: string;
          expira_em?: string;
          id?: string;
          origem?: string;
          passageiro_id?: string | null;
          pedido_anterior_id?: string | null;
          recibo_canal?: string | null;
          recibo_em?: string | null;
          repostado_em?: string | null;
          respondido_em?: string | null;
          seq?: number;
          sessao_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pedidos_apartado_fk";
            columns: ["apartado_id"];
            isOneToOne: false;
            referencedRelation: "apartados";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pedidos_busca_id_fkey";
            columns: ["busca_id"];
            isOneToOne: false;
            referencedRelation: "buscas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pedidos_chofer_id_fkey";
            columns: ["chofer_id"];
            isOneToOne: false;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pedidos_passageiro_id_fkey";
            columns: ["passageiro_id"];
            isOneToOne: false;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pedidos_pedido_anterior_id_fkey";
            columns: ["pedido_anterior_id"];
            isOneToOne: false;
            referencedRelation: "pedidos";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pedidos_sessao_id_fkey";
            columns: ["sessao_id"];
            isOneToOne: false;
            referencedRelation: "sessoes_rodar";
            referencedColumns: ["id"];
          },
        ];
      };
      posicoes_chofer: {
        Row: {
          anterior_em: string | null;
          atualizado_em: string;
          chofer_id: string;
          geo: unknown;
          m1_em: string | null;
          m1_geo: unknown;
          m2_em: string | null;
          m2_geo: unknown;
          m3_em: string | null;
          m3_geo: unknown;
          parado_desde: string | null;
          precisao_m: number | null;
          sessao_id: string;
          ultimo_movimento_em: string | null;
          ultimo_ts_cliente: string | null;
          velocidade_kmh: number | null;
        };
        ComputedFields: never;
        Insert: {
          anterior_em?: string | null;
          atualizado_em: string;
          chofer_id: string;
          geo: unknown;
          m1_em?: string | null;
          m1_geo?: unknown;
          m2_em?: string | null;
          m2_geo?: unknown;
          m3_em?: string | null;
          m3_geo?: unknown;
          parado_desde?: string | null;
          precisao_m?: number | null;
          sessao_id: string;
          ultimo_movimento_em?: string | null;
          ultimo_ts_cliente?: string | null;
          velocidade_kmh?: number | null;
        };
        Update: {
          anterior_em?: string | null;
          atualizado_em?: string;
          chofer_id?: string;
          geo?: unknown;
          m1_em?: string | null;
          m1_geo?: unknown;
          m2_em?: string | null;
          m2_geo?: unknown;
          m3_em?: string | null;
          m3_geo?: unknown;
          parado_desde?: string | null;
          precisao_m?: number | null;
          sessao_id?: string;
          ultimo_movimento_em?: string | null;
          ultimo_ts_cliente?: string | null;
          velocidade_kmh?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "posicoes_chofer_sessao_id_fkey";
            columns: ["sessao_id"];
            isOneToOne: true;
            referencedRelation: "sessoes_rodar";
            referencedColumns: ["id"];
          },
        ];
      };
      push_tokens: {
        Row: {
          atualizado_em: string;
          instalacao_id: string;
          token: string;
          usuario_id: string;
        };
        ComputedFields: never;
        Insert: {
          atualizado_em?: string;
          instalacao_id: string;
          token: string;
          usuario_id: string;
        };
        Update: {
          atualizado_em?: string;
          instalacao_id?: string;
          token?: string;
          usuario_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_tokens_usuario_id_fkey";
            columns: ["usuario_id"];
            isOneToOne: true;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
        ];
      };
      reports: {
        Row: {
          apartado_id: string | null;
          autor_id: string | null;
          contra_usuario_id: string | null;
          criado_em: string;
          id: string;
          motivo: string;
          nota: string | null;
          revisado: boolean;
          texto: string | null;
        };
        ComputedFields: never;
        Insert: {
          apartado_id?: string | null;
          autor_id?: string | null;
          contra_usuario_id?: string | null;
          criado_em?: string;
          id?: string;
          motivo: string;
          nota?: string | null;
          revisado?: boolean;
          texto?: string | null;
        };
        Update: {
          apartado_id?: string | null;
          autor_id?: string | null;
          contra_usuario_id?: string | null;
          criado_em?: string;
          id?: string;
          motivo?: string;
          nota?: string | null;
          revisado?: boolean;
          texto?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reports_apartado_id_fkey";
            columns: ["apartado_id"];
            isOneToOne: false;
            referencedRelation: "apartados";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_autor_id_fkey";
            columns: ["autor_id"];
            isOneToOne: false;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_contra_usuario_id_fkey";
            columns: ["contra_usuario_id"];
            isOneToOne: false;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
        ];
      };
      ruas: {
        Row: {
          geo: unknown;
          id: number;
          nome: string;
        };
        ComputedFields: never;
        Insert: {
          geo: unknown;
          id: number;
          nome: string;
        };
        Update: {
          geo?: unknown;
          id?: number;
          nome?: string;
        };
        Relationships: [];
      };
      sessoes_rodar: {
        Row: {
          apartados_n: number;
          aviso_sem_ping_em: string | null;
          celula_inicio: string | null;
          chofer_id: string | null;
          estado: string;
          gps_simulado: boolean;
          id: string;
          iniciou_em: string;
          livres: number;
          motivo_fim: string | null;
          ocupados: number;
          pedidos_recebidos: number;
          ponta_a: string;
          ponta_a_norm: string;
          ponta_b: string;
          ponta_b_norm: string;
          puestos_total: number;
          sem_sinal_forcado: boolean;
          sentido: string;
          seq: number;
          sigues_parada_avisado: boolean;
          silencios_seguidos: number;
          terminou_em: string | null;
          trayecto_id: string;
          ultimo_pedido_em: string | null;
          ultimo_ping_em: string | null;
        };
        ComputedFields: never;
        Insert: {
          apartados_n?: number;
          aviso_sem_ping_em?: string | null;
          celula_inicio?: string | null;
          chofer_id?: string | null;
          estado?: string;
          gps_simulado?: boolean;
          id?: string;
          iniciou_em?: string;
          livres: number;
          motivo_fim?: string | null;
          ocupados: number;
          pedidos_recebidos?: number;
          ponta_a: string;
          ponta_a_norm: string;
          ponta_b: string;
          ponta_b_norm: string;
          puestos_total: number;
          sem_sinal_forcado?: boolean;
          sentido: string;
          seq?: number;
          sigues_parada_avisado?: boolean;
          silencios_seguidos?: number;
          terminou_em?: string | null;
          trayecto_id: string;
          ultimo_pedido_em?: string | null;
          ultimo_ping_em?: string | null;
        };
        Update: {
          apartados_n?: number;
          aviso_sem_ping_em?: string | null;
          celula_inicio?: string | null;
          chofer_id?: string | null;
          estado?: string;
          gps_simulado?: boolean;
          id?: string;
          iniciou_em?: string;
          livres?: number;
          motivo_fim?: string | null;
          ocupados?: number;
          pedidos_recebidos?: number;
          ponta_a?: string;
          ponta_a_norm?: string;
          ponta_b?: string;
          ponta_b_norm?: string;
          puestos_total?: number;
          sem_sinal_forcado?: boolean;
          sentido?: string;
          seq?: number;
          sigues_parada_avisado?: boolean;
          silencios_seguidos?: number;
          terminou_em?: string | null;
          trayecto_id?: string;
          ultimo_pedido_em?: string | null;
          ultimo_ping_em?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "sessoes_rodar_chofer_id_fkey";
            columns: ["chofer_id"];
            isOneToOne: false;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sessoes_rodar_trayecto_id_fkey";
            columns: ["trayecto_id"];
            isOneToOne: false;
            referencedRelation: "trayectos";
            referencedColumns: ["id"];
          },
        ];
      };
      textos_bloqueados: {
        Row: {
          so_trayecto: boolean;
          texto: string;
          texto_norm: string | null;
        };
        ComputedFields: never;
        Insert: {
          so_trayecto?: boolean;
          texto: string;
          texto_norm?: never;
        };
        Update: {
          so_trayecto?: boolean;
          texto?: string;
          texto_norm?: never;
        };
        Relationships: [];
      };
      trayecto_choferes: {
        Row: {
          chofer_id: string;
          trayecto_id: string;
          ultima_vez: string;
        };
        ComputedFields: never;
        Insert: {
          chofer_id: string;
          trayecto_id: string;
          ultima_vez: string;
        };
        Update: {
          chofer_id?: string;
          trayecto_id?: string;
          ultima_vez?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trayecto_choferes_chofer_id_fkey";
            columns: ["chofer_id"];
            isOneToOne: false;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trayecto_choferes_trayecto_id_fkey";
            columns: ["trayecto_id"];
            isOneToOne: false;
            referencedRelation: "trayectos";
            referencedColumns: ["id"];
          },
        ];
      };
      trayectos: {
        Row: {
          criado_em: string;
          criado_por: string | null;
          id: string;
          invertido: boolean;
          oculto: boolean;
          pasa_por: string | null;
          pasa_por_norm: string | null;
          ponta_a: string;
          ponta_a_norm: string | null;
          ponta_b: string;
          ponta_b_norm: string | null;
          ultimo_uso: string;
          unido_a: string | null;
          zona_aprox: unknown;
        };
        ComputedFields: never;
        Insert: {
          criado_em?: string;
          criado_por?: string | null;
          id?: string;
          invertido?: boolean;
          oculto?: boolean;
          pasa_por?: string | null;
          pasa_por_norm?: never;
          ponta_a: string;
          ponta_a_norm?: never;
          ponta_b: string;
          ponta_b_norm?: never;
          ultimo_uso?: string;
          unido_a?: string | null;
          zona_aprox: unknown;
        };
        Update: {
          criado_em?: string;
          criado_por?: string | null;
          id?: string;
          invertido?: boolean;
          oculto?: boolean;
          pasa_por?: string | null;
          pasa_por_norm?: never;
          ponta_a?: string;
          ponta_a_norm?: never;
          ponta_b?: string;
          ponta_b_norm?: never;
          ultimo_uso?: string;
          unido_a?: string | null;
          zona_aprox?: unknown;
        };
        Relationships: [
          {
            foreignKeyName: "trayectos_criado_por_fkey";
            columns: ["criado_por"];
            isOneToOne: false;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trayectos_unido_a_fkey";
            columns: ["unido_a"];
            isOneToOne: false;
            referencedRelation: "trayectos";
            referencedColumns: ["id"];
          },
        ];
      };
      usuarios: {
        Row: {
          apellidos: string | null;
          cedula_cifrada: string | null;
          cedula_hash: string | null;
          cedula_mascara: string | null;
          criado_em: string;
          foto_perfil: string | null;
          id: string;
          motivo_suspensao: string | null;
          nombres: string | null;
          papel: string | null;
          primeiro_nome: string | null;
          suspenso: boolean;
          telefone: string;
          termos_aceitos_em: string | null;
          testador: boolean;
          teste: boolean;
          verificacao: string;
          viagens: number;
        };
        ComputedFields: never;
        Insert: {
          apellidos?: string | null;
          cedula_cifrada?: string | null;
          cedula_hash?: string | null;
          cedula_mascara?: string | null;
          criado_em?: string;
          foto_perfil?: string | null;
          id: string;
          motivo_suspensao?: string | null;
          nombres?: string | null;
          papel?: string | null;
          primeiro_nome?: string | null;
          suspenso?: boolean;
          telefone: string;
          termos_aceitos_em?: string | null;
          testador?: boolean;
          teste?: boolean;
          verificacao?: string;
          viagens?: number;
        };
        Update: {
          apellidos?: string | null;
          cedula_cifrada?: string | null;
          cedula_hash?: string | null;
          cedula_mascara?: string | null;
          criado_em?: string;
          foto_perfil?: string | null;
          id?: string;
          motivo_suspensao?: string | null;
          nombres?: string | null;
          papel?: string | null;
          primeiro_nome?: string | null;
          suspenso?: boolean;
          telefone?: string;
          termos_aceitos_em?: string | null;
          testador?: boolean;
          teste?: boolean;
          verificacao?: string;
          viagens?: number;
        };
        Relationships: [];
      };
      verificacoes: {
        Row: {
          cedula_digitada: string | null;
          criado_em: string;
          decidido_em: string | null;
          decidido_por: string | null;
          enviado_em: string | null;
          estado: string;
          gesto: string;
          id: string;
          motivos: string[];
          nascimento: string | null;
          tentativa: number;
          tipo: string;
          usuario_id: string;
        };
        ComputedFields: never;
        Insert: {
          cedula_digitada?: string | null;
          criado_em?: string;
          decidido_em?: string | null;
          decidido_por?: string | null;
          enviado_em?: string | null;
          estado?: string;
          gesto: string;
          id?: string;
          motivos?: string[];
          nascimento?: string | null;
          tentativa?: number;
          tipo: string;
          usuario_id: string;
        };
        Update: {
          cedula_digitada?: string | null;
          criado_em?: string;
          decidido_em?: string | null;
          decidido_por?: string | null;
          enviado_em?: string | null;
          estado?: string;
          gesto?: string;
          id?: string;
          motivos?: string[];
          nascimento?: string | null;
          tentativa?: number;
          tipo?: string;
          usuario_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "verificacoes_usuario_id_fkey";
            columns: ["usuario_id"];
            isOneToOne: false;
            referencedRelation: "usuarios";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      acao_apartado: {
        Args: { p_acao: string; p_apartado: string; p_motivo?: string };
        Returns: Json;
      };
      apagar_conta: { Args: Record<PropertyKey, never>; Returns: Json };
      apartar: {
        Args: {
          p_busca: string;
          p_chofer: string;
          p_cuantos: number;
          p_origem?: string;
          p_pedido_anterior?: string;
        };
        Returns: Json;
      };
      aprovar_conta_de_prueba: { Args: { p_usuario: string }; Returns: Json };
      atualizar_rodar: {
        Args: { p_dados?: Json; p_op: string };
        Returns: Json;
      };
      avaliar: { Args: { p_apartado: string; p_nota: number }; Returns: Json };
      cancelar_pedido: { Args: { p_pedido: string }; Returns: Json };
      config_app: { Args: Record<PropertyKey, never>; Returns: Json };
      criar_busca: {
        Args: {
          p_alvos: Json;
          p_esquina_nome?: string;
          p_lat: number;
          p_lng: number;
          p_referencia?: string;
        };
        Returns: Json;
      };
      criar_trayecto: {
        Args: {
          p_lat: number;
          p_lng: number;
          p_pasa_por: string;
          p_ponta_a: string;
          p_ponta_b: string;
        };
        Returns: Json;
      };
      dar_outro_intento: { Args: { p_usuario: string }; Returns: Json };
      decidir_verificacao: {
        Args: {
          p_aprovar: boolean;
          p_motivos?: string[];
          p_verificacao: string;
        };
        Returns: Json;
      };
      deixar_de_rodar: {
        Args: { p_confirmado?: boolean; p_motivo_sigues?: string };
        Returns: Json;
      };
      entrar_trayecto: { Args: { p_id: string }; Returns: Json };
      enviar_verificacao: { Args: { p_verificacao: string }; Returns: Json };
      esquina_mais_proxima: {
        Args: { p_lat: number; p_lng: number };
        Returns: Json;
      };
      estado_atual: { Args: { p_com_viagens?: boolean }; Returns: Json };
      fila_verificacao: { Args: Record<PropertyKey, never>; Returns: Json };
      foto_permitida: {
        Args: { p_acao: string; p_nome: string };
        Returns: boolean;
      };
      fotos_para_apagar: { Args: { p_limite?: number }; Returns: Json };
      iniciar_verificacao: { Args: { p_tipo: string }; Returns: Json };
      llegue: { Args: { p_apartado: string }; Returns: Json };
      marcar_fotos_apagadas: { Args: { p_caminhos: string[] }; Returns: Json };
      marcar_push: {
        Args: {
          p_erro?: string;
          p_id: number;
          p_ok: boolean;
          p_simulado?: boolean;
        };
        Returns: Json;
      };
      meus_trayectos: { Args: Record<PropertyKey, never>; Returns: Json };
      otp_consumir: { Args: { p_telefone: string }; Returns: Json };
      otp_liberar: {
        Args: { p_canal?: string; p_instalacao_id: string; p_telefone: string };
        Returns: Json;
      };
      ping: {
        Args: {
          p_lat: number;
          p_lng: number;
          p_precisao_m: number;
          p_simulado?: boolean;
          p_ts_cliente: string;
          p_vel_kmh: number;
        };
        Returns: Json;
      };
      posicao_embarque: {
        Args: {
          p_apartado: string;
          p_lat: number;
          p_lng: number;
          p_precisao_m?: number;
        };
        Returns: Json;
      };
      recibo: {
        Args: { p_canal: string; p_id: string; p_tipo: string };
        Returns: Json;
      };
      registrar_eventos: { Args: { p_lote: Json }; Returns: Json };
      registrar_push_token: {
        Args: { p_instalacao_id: string; p_token: string };
        Returns: Json;
      };
      reivindicar_push: { Args: { p_limite?: number }; Returns: Json };
      reportar: {
        Args: { p_apartado: string; p_motivo: string; p_texto?: string };
        Returns: Json;
      };
      responder_pedido: {
        Args: { p_pedido: string; p_resposta: string };
        Returns: Json;
      };
      rodando_ahora: { Args: { p_lat: number; p_lng: number }; Returns: Json };
      sair_a_rodar: {
        Args: {
          p_lat: number;
          p_livres: number;
          p_lng: number;
          p_sentido: string;
          p_trayecto_id: string;
        };
        Returns: Json;
      };
      sair_trayecto: { Args: { p_id: string }; Returns: Json };
      salvar_carro: {
        Args: {
          p_cor: string;
          p_declaracao: boolean;
          p_modelo: string;
          p_placa: string;
          p_puestos: number;
        };
        Returns: Json;
      };
      salvar_identidade: {
        Args: {
          p_aceito?: boolean;
          p_apellidos: string;
          p_cedula: string;
          p_nascimento: string;
          p_nombres: string;
          p_papel?: string;
        };
        Returns: Json;
      };
      salvar_perfil: {
        Args: { p_aceito?: boolean; p_nome: string; p_papel?: string };
        Returns: Json;
      };
      trayecto_publico: { Args: { p_id: string }; Returns: Json };
      trayectos_parecidos: {
        Args: {
          p_lat: number;
          p_lng: number;
          p_ponta_a: string;
          p_ponta_b: string;
        };
        Returns: Json;
      };
      vienen_hacia_ti: {
        Args: {
          p_busca: string;
          p_cuantos: number;
          p_exibidos?: string[];
          p_modo?: string;
          p_pedido_anterior?: string;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
