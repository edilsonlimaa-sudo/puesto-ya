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
      apelidos_ponta: {
        Row: {
          id: number;
          principal: string;
          principal_norm: string | null;
          variante: string;
          variante_norm: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: never;
          principal: string;
          principal_norm?: never;
          variante: string;
          variante_norm?: never;
        };
        Update: {
          id?: never;
          principal?: string;
          principal_norm?: never;
          variante?: string;
          variante_norm?: never;
        };
        Relationships: [];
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
      parametros_ponta: {
        Row: {
          chave: string;
          ponta_norm: string;
          valor: number;
        };
        ComputedFields: never;
        Insert: {
          chave: string;
          ponta_norm: string;
          valor: number;
        };
        Update: {
          chave?: string;
          ponta_norm?: string;
          valor?: number;
        };
        Relationships: [
          {
            foreignKeyName: "parametros_ponta_chave_fkey";
            columns: ["chave"];
            isOneToOne: false;
            referencedRelation: "parametros";
            referencedColumns: ["chave"];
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
      textos_bloqueados: {
        Row: {
          texto: string;
          texto_norm: string | null;
        };
        ComputedFields: never;
        Insert: {
          texto: string;
          texto_norm?: never;
        };
        Update: {
          texto?: string;
          texto_norm?: never;
        };
        Relationships: [];
      };
      usuarios: {
        Row: {
          criado_em: string;
          id: string;
          motivo_suspensao: string | null;
          papel: string | null;
          primeiro_nome: string | null;
          suspenso: boolean;
          telefone: string;
          termos_aceitos_em: string | null;
          testador: boolean;
          teste: boolean;
        };
        ComputedFields: never;
        Insert: {
          criado_em?: string;
          id: string;
          motivo_suspensao?: string | null;
          papel?: string | null;
          primeiro_nome?: string | null;
          suspenso?: boolean;
          telefone: string;
          termos_aceitos_em?: string | null;
          testador?: boolean;
          teste?: boolean;
        };
        Update: {
          criado_em?: string;
          id?: string;
          motivo_suspensao?: string | null;
          papel?: string | null;
          primeiro_nome?: string | null;
          suspenso?: boolean;
          telefone?: string;
          termos_aceitos_em?: string | null;
          testador?: boolean;
          teste?: boolean;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      config_app: { Args: Record<PropertyKey, never>; Returns: Json };
      estado_atual: { Args: { p_com_viagens?: boolean }; Returns: Json };
      otp_consumir: { Args: { p_telefone: string }; Returns: Json };
      otp_liberar: {
        Args: { p_canal?: string; p_instalacao_id: string; p_telefone: string };
        Returns: Json;
      };
      registrar_eventos: { Args: { p_lote: Json }; Returns: Json };
      registrar_push_token: {
        Args: { p_instalacao_id: string; p_token: string };
        Returns: Json;
      };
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
      salvar_perfil: {
        Args: { p_aceito?: boolean; p_nome: string; p_papel?: string };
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
