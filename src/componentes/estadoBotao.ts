// Regra do botão de ação (R7, D-053): sem sinal, desligado com "Sin señal.
// Intenta otra vez."; enquanto a ação corre, desligado (um toque = uma chamada;
// nada se repete sozinho). `online` null = NetInfo ainda não respondeu: liga.
import { t } from "@/textos/es";

export interface EntradaBotao {
  online: boolean | null;
  ocupado: boolean;
  desligado?: boolean;
  /**
   * Texto sem sinal (PY-190). Sem valor: "Sin señal. Intenta otra vez.". Texto: o da
   * tela (spec C7…). null: nenhum, a tela mostra o próprio aviso (P3, P4).
   */
  avisoSemSinal?: string | null;
}

export interface EstadoBotao {
  ativo: boolean;
  aviso: string | null;
}

export function estadoBotao({
  online,
  ocupado,
  desligado = false,
  avisoSemSinal,
}: EntradaBotao): EstadoBotao {
  if (online === false) {
    return {
      ativo: false,
      aviso: avisoSemSinal === undefined ? t.geral.semSinal : avisoSemSinal,
    };
  }
  return { ativo: !ocupado && !desligado, aviso: null };
}
