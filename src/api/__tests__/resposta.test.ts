import {
  ErroSemSessao,
  ErroSemSinal,
  ErroServidor,
  ErroSuspenso,
  interpretar,
} from "../resposta";

describe("interpretar", () => {
  it("devolve {ok:true} e {ok:false} como vieram", () => {
    expect(interpretar({ ok: true, agora: "x", a: 1 }, null)).toEqual({
      ok: true,
      agora: "x",
      a: 1,
    });
    const erro = {
      ok: false,
      erro: "limite",
      agora: "x",
      estado: { ok: true },
    };
    expect(interpretar(erro, null)).toBe(erro);
  });

  it("PY001 vira ErroSuspenso e PY003 vira ErroSemSessao", () => {
    expect(() =>
      interpretar(null, { code: "PY001", message: "suspenso" }),
    ).toThrow(ErroSuspenso);
    expect(() =>
      interpretar(null, { code: "PY003", message: "sem_sessao" }),
    ).toThrow(ErroSemSessao);
  });

  it("falha de fetch vira ErroSemSinal", () => {
    expect(() =>
      interpretar(null, {
        code: "",
        message: "TypeError: Network request failed",
      }),
    ).toThrow(ErroSemSinal);
  });

  it("função inexistente, papel errado e resposta sem {ok} viram ErroServidor", () => {
    expect(() =>
      interpretar(null, {
        code: "PGRST202",
        message: "Could not find the function",
      }),
    ).toThrow(ErroServidor);
    expect(() =>
      interpretar(null, { code: "PY002", message: "papel_errado" }),
    ).toThrow(ErroServidor);
    expect(() => interpretar([1], null)).toThrow(ErroServidor);
  });
});
