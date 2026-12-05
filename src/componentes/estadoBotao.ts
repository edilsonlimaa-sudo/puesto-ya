// Regra do botão de ação (R7, D-053): sem sinal, desligado com "Sin señal.
// Intenta otra vez."; enquanto a ação corre, desligado (um toque = uma chamada;
// nada se repete sozinho). `online` null = NetInfo ainda não respondeu: liga.
import { t } from "@/textos/es";

export interface EntradaBotao {
  online: boolean | null;
  ocupado: boolean;
  desligado?: boolean;
}

export interface EstadoBotao {
  ativo: boolean;
  aviso: string | null;
}

export function estadoBotao({
  online,
  ocupado,
  desligado = false,
}: EntradaBotao): EstadoBotao {
  if (online === false) return { ativo: false, aviso: t.geral.semSinal };
  return { ativo: !ocupado && !desligado, aviso: null };
}
