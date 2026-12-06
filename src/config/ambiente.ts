// Modo local explícito (D-064, PY-300; D-073): só o .env.local (escrito pelo
// `npm run env:local`) liga o modo local. Sem a variável, o app é prod (a nuvem,
// .env ou variáveis do EAS). Este arquivo não importa nada de React Native: é usado
// também pelo app.config.ts.

export const AMBIENTES = ["local", "prod"] as const;
export type Ambiente = (typeof AMBIENTES)[number];

/** Perfis do EAS que só podem ser montados contra o backend de produção (arq §10). */
const PERFIS_SO_PROD = ["production", "preview"];

/**
 * Sem valor = prod. Valor estranho é erro. O modo local nunca liga por falta de
 * configuração: só com `local` escrito de propósito.
 */
export function lerAmbiente(valor: string | undefined): Ambiente {
  if (valor === undefined || valor === "") return "prod";
  if ((AMBIENTES as readonly string[]).includes(valor)) {
    return valor as Ambiente;
  }
  throw new Error(
    `EXPO_PUBLIC_AMBIENTE inválido: ${JSON.stringify(valor)}. ` +
      `Use ${AMBIENTES.join(" | ")} (em local: rode \`npm run env:local\`).`,
  );
}

/** Usada pelo app.config.ts: o build `production`/`preview` falha fora de `prod`. */
export function validarBuild(
  ambiente: Ambiente,
  perfilEas: string | undefined,
): void {
  if (perfilEas && PERFIS_SO_PROD.includes(perfilEas) && ambiente !== "prod") {
    throw new Error(
      `Build "${perfilEas}" exige EXPO_PUBLIC_AMBIENTE=prod (está "${ambiente}").`,
    );
  }
}

/** Ambiente do app em execução. O acesso direto a process.env.EXPO_PUBLIC_* é o que o Expo embute no bundle. */
export function ambienteAtual(): Ambiente {
  return lerAmbiente(process.env.EXPO_PUBLIC_AMBIENTE);
}
