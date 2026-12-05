import { lerAmbiente, validarBuild } from "../ambiente";

describe("lerAmbiente", () => {
  it.each(["local", "dev", "prod"])("aceita %s", (valor) => {
    expect(lerAmbiente(valor)).toBe(valor);
  });

  it.each([undefined, "", "LOCAL", "producao", " local"])(
    "recusa %p (nunca cai em local sozinho)",
    (valor) => {
      expect(() => lerAmbiente(valor)).toThrow(/EXPO_PUBLIC_AMBIENTE inválido/);
    },
  );
});

describe("validarBuild", () => {
  it.each(["production", "preview"])("perfil %s exige prod", (perfil) => {
    expect(() => validarBuild("local", perfil)).toThrow(
      /exige EXPO_PUBLIC_AMBIENTE=prod/,
    );
    expect(() => validarBuild("dev", perfil)).toThrow();
    expect(() => validarBuild("prod", perfil)).not.toThrow();
  });

  it("development e fora do EAS aceitam qualquer ambiente", () => {
    expect(() => validarBuild("local", "development")).not.toThrow();
    expect(() => validarBuild("local", undefined)).not.toThrow();
  });
});
