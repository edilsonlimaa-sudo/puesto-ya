import { existsSync } from "node:fs";

import type { ConfigContext, ExpoConfig } from "expo/config";

import { lerAmbiente, validarBuild } from "./src/config/ambiente.ts";

// O app.json continua sendo a base; aqui só entram as guardas do modo local (D-064, PY-300)
// e o google-services.json do Firebase (PY-005).
export default ({ config }: ConfigContext): ExpoConfig => {
  const ambiente = lerAmbiente(process.env.EXPO_PUBLIC_AMBIENTE);
  validarBuild(ambiente, process.env.EAS_BUILD_PROFILE);

  // Nunca no repo (.gitignore): no EAS vem da variável de arquivo GOOGLE_SERVICES_JSON;
  // na máquina, do arquivo na raiz. Sem ele o build sai sem FCM (só o push local).
  const googleServices =
    process.env.GOOGLE_SERVICES_JSON ??
    (existsSync("./google-services.json") ? "./google-services.json" : undefined);

  return {
    ...config,
    android: {
      ...config.android,
      ...(googleServices ? { googleServicesFile: googleServices } : {}),
    },
  } as ExpoConfig;
};
