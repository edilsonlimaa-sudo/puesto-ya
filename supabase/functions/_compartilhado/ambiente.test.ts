import { lerAmbienteEdge } from "./ambiente";

const env =
  (valores: Record<string, string>) =>
  (chave: string): string | undefined =>
    valores[chave];

describe("lerAmbienteEdge", () => {
  it("aceita local com o Supabase local (kong, dentro do Docker)", () => {
    expect(
      lerAmbienteEdge(
        env({ AMBIENTE: "local", SUPABASE_URL: "http://kong:8000" }),
      ),
    ).toBe("local");
  });

  it("recusa local apontando para a nuvem", () => {
    expect(() =>
      lerAmbienteEdge(
        env({ AMBIENTE: "local", SUPABASE_URL: "https://abcd.supabase.co" }),
      ),
    ).toThrow(/não é local/);
  });

  it("recusa AMBIENTE ausente ou estranho", () => {
    expect(() => lerAmbienteEdge(env({}))).toThrow(/AMBIENTE inválido/);
    expect(() => lerAmbienteEdge(env({ AMBIENTE: "teste" }))).toThrow(
      /AMBIENTE inválido/,
    );
  });

  it("dev e prod não dependem da URL", () => {
    expect(
      lerAmbienteEdge(
        env({ AMBIENTE: "prod", SUPABASE_URL: "https://x.supabase.co" }),
      ),
    ).toBe("prod");
    expect(lerAmbienteEdge(env({ AMBIENTE: "dev" }))).toBe("dev");
  });
});
