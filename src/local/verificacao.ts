// O que a verificação guarda só no celular (spec §1.4 item 5, V6, V7). As fotos em si ficam
// em servicos/fotosVerificacao.ts; aqui, só as duas marcas que a rotaPara lê.
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Verificacao } from "@/api/tipos";
import { chaveV7 } from "@/estado/verificacao";

const CHAVE_ENVIO = "verificacao_envio_pendente";
const CHAVE_V7 = "verificacao_v7_vista";

export interface VerificacaoLocal {
  /** id da verificação cujo [Enviar] foi tocado e ainda não terminou (V6 "Sin señal…"). */
  envioPendente: string | null;
  /** chaveV7 da última rejeição já mostrada na V7 (depois dela, só a faixa). */
  v7Vista: string | null;
}

export async function lerVerificacaoLocal(): Promise<VerificacaoLocal> {
  const [envioPendente, v7Vista] = await Promise.all([
    AsyncStorage.getItem(CHAVE_ENVIO),
    AsyncStorage.getItem(CHAVE_V7),
  ]);
  return { envioPendente, v7Vista };
}

export async function marcarEnvioPendente(id: string | null): Promise<void> {
  if (id) await AsyncStorage.setItem(CHAVE_ENVIO, id);
  else await AsyncStorage.removeItem(CHAVE_ENVIO);
}

export async function marcarV7Vista(
  v: Pick<Verificacao, "id" | "tentativa">,
): Promise<void> {
  await AsyncStorage.setItem(CHAVE_V7, chaveV7(v));
}
