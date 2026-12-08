// Lê do APK e do expo-updates a versão que está rodando agora (C6, rodapé).
import * as Application from "expo-application";
import * as Updates from "expo-updates";

import { VERSAO_APP } from "@/estado/useDestino";

import { type InfoVersao, textoVersao } from "./versao";

export function versaoAtiva(): string {
  const ota = Updates.isEnabled && !Updates.isEmbeddedLaunch;
  const info: InfoVersao = {
    versao: VERSAO_APP,
    build: Application.nativeBuildVersion ?? null,
    atualizacaoId: ota ? (Updates.updateId ?? null) : null,
    publicadaEm: ota ? (Updates.createdAt ?? null) : null,
  };
  return textoVersao(info);
}
