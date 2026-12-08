// Rodapé da C6 com a versão que está rodando: a do APK e, se veio por OTA, qual
// atualização (data e começo do id, os mesmos do painel do EAS). Lógica pura, para o Jest;
// a leitura do expo-updates fica em versaoAtiva.ts.
import { t } from "@/textos/es";

export interface InfoVersao {
  /** "1.0.0" */
  versao: string;
  /** número do build do APK ("6"); null na web/Expo Go */
  build: string | null;
  /** id da atualização OTA ativa; null quando roda o que veio no APK */
  atualizacaoId: string | null;
  /** quando a atualização ativa foi publicada */
  publicadaEm: Date | null;
}

const doisDigitos = (n: number) => String(n).padStart(2, "0");

/** "Versión 1.0.0 (6) · act. 08/12 16:35 · 01a2575e" ou "Versión 1.0.0 (6)" */
export function textoVersao(i: InfoVersao): string {
  const base = i.build ? `${i.versao} (${i.build})` : i.versao;
  if (!i.atualizacaoId) return t.c6.versao(base);
  const d = i.publicadaEm;
  const quando = d
    ? `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)} ${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`
    : null;
  return t.c6.versaoAtualizada(base, quando, i.atualizacaoId.slice(0, 8));
}
