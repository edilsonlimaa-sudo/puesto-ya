import {
  CHAVE_TRAVA,
  DURACAO_TRAVA_MS,
  pegarTrava,
  precisaRenovar,
  renovarComTrava,
  type Armazenamento,
} from "../sessao";

function memoria(): Armazenamento & { dados: Map<string, string> } {
  const dados = new Map<string, string>();
  // cada operação cede a vez, como o AsyncStorage (assíncrono, sem atomicidade)
  const ceder = () => new Promise<void>((r) => setTimeout(r, 1));
  return {
    dados,
    async getItem(k) {
      await ceder();
      return dados.get(k) ?? null;
    },
    async setItem(k, v) {
      await ceder();
      dados.set(k, v);
    },
    async removeItem(k) {
      await ceder();
      dados.delete(k);
    },
  };
}

const rapido = {
  confirmarEmMs: 10,
  esperar: (ms: number) =>
    new Promise<void>((r) => setTimeout(r, Math.min(ms, 20))),
};

describe("trava de refresh", () => {
  it("com dois contextos ao mesmo tempo, só um renova", async () => {
    const arm = memoria();
    const renovacoes: string[] = [];
    const releituras: string[] = [];
    const ctx = (dono: string, contexto: "frente" | "tarefa") =>
      renovarComTrava({
        ...rapido,
        arm,
        dono,
        contexto,
        renovar: async () => {
          renovacoes.push(dono);
          await new Promise((r) => setTimeout(r, 30));
        },
        reler: async () => {
          releituras.push(dono);
        },
      });

    const resultados = await Promise.all([
      ctx("app", "frente"),
      ctx("task", "tarefa"),
    ]);

    expect(renovacoes).toHaveLength(1);
    expect(resultados.filter((r) => r === "renovou")).toHaveLength(1);
    expect(releituras).toHaveLength(1);
    expect(arm.dados.has(CHAVE_TRAVA)).toBe(false); // soltou ao terminar
  });

  it("task que não pega a trava pula; app na frente espera e relê", async () => {
    const arm = memoria();
    arm.dados.set(
      CHAVE_TRAVA,
      JSON.stringify({ dono: "outro", ate: Date.now() + 10_000 }),
    );
    const base = { ...rapido, arm, renovar: jest.fn(), reler: jest.fn() };
    expect(
      await renovarComTrava({ ...base, dono: "task", contexto: "tarefa" }),
    ).toBe("pulou");
    expect(
      await renovarComTrava({ ...base, dono: "app", contexto: "frente" }),
    ).toBe("releu");
    expect(base.renovar).not.toHaveBeenCalled();
    expect(base.reler).toHaveBeenCalledTimes(2);
  });

  it("trava vencida (dono morreu) pode ser tomada", async () => {
    const arm = memoria();
    const agora = 1_000_000;
    arm.dados.set(
      CHAVE_TRAVA,
      JSON.stringify({ dono: "morto", ate: agora - 1 }),
    );
    expect(
      await pegarTrava(arm, "novo", { ...rapido, agora: () => agora }),
    ).toBe(true);
    expect(JSON.parse(arm.dados.get(CHAVE_TRAVA)!).ate).toBe(
      agora + DURACAO_TRAVA_MS,
    );
  });
});

describe("precisaRenovar", () => {
  const agora = 1_700_000_000_000;
  it("renova quando faltam menos de 5 min", () => {
    expect(precisaRenovar(agora / 1000 + 4 * 60, agora)).toBe(true);
    expect(precisaRenovar(agora / 1000 + 6 * 60, agora)).toBe(false);
    expect(precisaRenovar(undefined, agora)).toBe(false);
  });
});
