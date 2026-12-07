// Adaptador da câmera da verificação (D-080; spec V1–V6). Só câmera, nunca galeria: o app
// não pede permissão de fotos nem de mídia (app.json bloqueia READ_MEDIA_*).
// As telas usam o CameraView daqui (traseira na V2/V4/V5, frontal na V3/V6). A prévia da
// frontal é espelhada pelo próprio CameraView; a foto é gravada sem espelhar (mirror=false).
// Na web, o CameraView usa a webcam (prints da trilha); no APK, o módulo nativo do expo-camera
// só existe a partir do build com câmera (PY-330).
import { Camera, CameraView } from "expo-camera";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { requireOptionalNativeModule } from "expo-modules-core";
import { Linking, Platform } from "react-native";

import { QUALIDADE_JPEG, reducao } from "./fotosLogica";

export { CameraView };
export type { CameraType } from "expo-camera";

/** false num APK sem o módulo (build anterior à câmera): a V1 mostra "No pudimos abrir la cámara". */
export const cameraDisponivel: boolean =
  Platform.OS === "web" || !!requireOptionalNativeModule("ExpoCamera");

export type PermCamera = "naoPerguntada" | "concedida" | "negada";

function ler(r: { granted: boolean; canAskAgain: boolean }): PermCamera {
  if (r.granted) return "concedida";
  return r.canAskAgain ? "naoPerguntada" : "negada";
}

export async function lerPermissaoCamera(): Promise<PermCamera> {
  if (!cameraDisponivel) return "negada";
  return ler(await Camera.getCameraPermissionsAsync());
}

/** Chamar depois do texto da V1 ("Para tomar las fotos necesitamos tu cámara…"). */
export async function pedirPermissaoCamera(): Promise<PermCamera> {
  if (!cameraDisponivel) return "negada";
  return ler(await Camera.requestCameraPermissionsAsync());
}

/** [Abrir ajustes] da V1 (o app relê a permissão ao voltar). */
export function abrirAjustesCamera(): void {
  void Linking.openSettings();
}

/**
 * Foto do takePictureAsync → JPEG reduzido (spec §5.2) num arquivo temporário.
 * Quem guarda até o envio é o servicos/fotosVerificacao.ts.
 */
export async function prepararFoto(foto: {
  uri: string;
  width: number;
  height: number;
}): Promise<string> {
  const ctx = ImageManipulator.manipulate(foto.uri);
  const r = reducao(foto.width, foto.height);
  if (r) ctx.resize(r);
  const img = await ctx.renderAsync();
  const salvo = await img.saveAsync({
    compress: QUALIDADE_JPEG,
    format: SaveFormat.JPEG,
  });
  return salvo.uri;
}
