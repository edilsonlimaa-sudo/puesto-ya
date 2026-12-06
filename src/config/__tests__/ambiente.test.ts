import { lerAmbiente, validarBuild } from "../ambiente";

describe("lerAmbiente", () => {
  it.each(["local", "prod"])("aceita %s", (valor) => {
    expect(lerAmbiente(valor)).toBe(valor);
  });

  it("sem a variável é prod (D-073): a nuvem dispensa EXPO_PUBLIC_AMBIENTE", () => {
    expect(lerAmbiente(undefined)).toBe("prod");
    expect(lerAmbiente("")).toBe("prod");
  });

  it.each(["LOCAL", "producao", " local", "dev"])(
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
    expect(() => validarBuild("prod", perfil)).not.toThrow();
  });

  it("development e fora do EAS aceitam qualquer ambiente", () => {
    expect(() => validarBuild("local", "development")).not.toThrow();
    expect(() => validarBuild("local", undefined)).not.toThrow();
  });
});
