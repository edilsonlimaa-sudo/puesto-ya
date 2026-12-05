import type { ConfigContext, ExpoConfig } from "expo/config";

import { lerAmbiente, validarBuild } from "./src/config/ambiente.ts";

// O app.json continua sendo a base; aqui só entram as guardas do modo local (D-064, PY-300).
export default ({ config }: ConfigContext): ExpoConfig => {
  const ambiente = lerAmbiente(process.env.EXPO_PUBLIC_AMBIENTE);
  validarBuild(ambiente, process.env.EAS_BUILD_PROFILE);

  return config as ExpoConfig;
};
