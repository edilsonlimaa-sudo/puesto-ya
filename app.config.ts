import { existsSync } from "node:fs";

import type { ConfigContext, ExpoConfig } from "expo/config";

import { lerAmbiente, validarBuild } from "./src/config/ambiente.ts";

// O app.json continua sendo a base; aqui só entram as guardas do modo local (D-064, PY-300),
// o google-services.json do Firebase (PY-005) e o manifest final da loja (PY-132).
export default ({ config }: ConfigContext): ExpoConfig => {
  const ambiente = lerAmbiente(process.env.EXPO_PUBLIC_AMBIENTE);
  validarBuild(ambiente, process.env.EAS_BUILD_PROFILE);

  // Nunca no repo (.gitignore): no EAS vem da variável de arquivo GOOGLE_SERVICES_JSON;
  // na máquina, do arquivo na raiz. Sem ele o build sai sem FCM (só o push local).
  const googleServices =
    process.env.GOOGLE_SERVICES_JSON ??
    (existsSync("./google-services.json")
      ? "./google-services.json"
      : undefined);

  // PY-132: o app.json já bloqueia o que a Play barra (localização em segundo plano, SMS,
  // bateria, tela cheia). O SYSTEM_ALERT_WINDOW, que o modelo do Expo põe para as
  // ferramentas de dev, só fica no build `development`. Fora do EAS (o fingerprint que o
  // EAS confere e o `npm run ota`) não há EAS_BUILD_PROFILE: vale como build de loja, senão
  // a runtimeVersion calculada aqui não bate com a do APK.
  const perfil = process.env.EAS_BUILD_PROFILE;
  const daLoja = perfil !== "development";
  const bloqueadas = [
    ...(config.android?.blockedPermissions ?? []),
    ...(daLoja ? ["android.permission.SYSTEM_ALERT_WINDOW"] : []),
  ];

  return {
    ...config,
    android: {
      ...config.android,
      blockedPermissions: bloqueadas,
      ...(googleServices ? { googleServicesFile: googleServices } : {}),
    },
  } as ExpoConfig;
};
