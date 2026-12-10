import {
  ErroSemSessao,
  ErroSemSinal,
  ErroServidor,
  ErroSuspenso,
  falhaTrayecto,
  interpretar,
} from "../resposta";
import type { RespostaErro } from "../tipos";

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

describe("falhaTrayecto (R12)", () => {
  const erro = (e: Partial<RespostaErro>) =>
    ({ ok: false, agora: "", erro: "invalido", ...e }) as RespostaErro;
  const zi = {
    id: "11111111-1111-1111-1111-111111111111",
    ponta_a: "Zona Industrial",
    ponta_b: "Centro",
    pasa_por: null,
    n_choferes_30d: 6,
  };

  it("ya_existe traz o trayecto para a CH1b", () => {
    expect(falhaTrayecto(erro({ erro: "ya_existe", trayecto: zi }))).toEqual({
      tipo: "ya_existe",
      trayecto: zi,
    });
    expect(falhaTrayecto(erro({ erro: "ya_existe" })).tipo).toBe("erro");
  });

  it("limite: 3 trayectos ou 1 criação por dia", () => {
    expect(
      falhaTrayecto(erro({ erro: "limite", motivo: "trayectos" })).tipo,
    ).toBe("limite_trayectos");
    expect(falhaTrayecto(erro({ erro: "limite", motivo: "dia" })).tipo).toBe(
      "limite_dia",
    );
  });

  it("texto_bloqueado no campo, ou no par oculto", () => {
    expect(
      falhaTrayecto(
        erro({ erro: "texto_bloqueado", campo: "pasa_por", motivo: "preco" }),
      ),
    ).toEqual({ tipo: "texto_bloqueado", campo: "pasa_por" });
    expect(
      falhaTrayecto(
        erro({ erro: "texto_bloqueado", campo: "trayecto", motivo: "oculto" }),
      ),
    ).toEqual({ tipo: "texto_bloqueado", campo: null });
  });

  it("invalido: iguais, longa, vazia, posição, trayecto", () => {
    expect(
      falhaTrayecto(erro({ campo: "ponta_b", motivo: "iguais" })).tipo,
    ).toBe("iguais");
    expect(falhaTrayecto(erro({ campo: "ponta_a", motivo: "longa" }))).toEqual({
      tipo: "longa",
      campo: "ponta_a",
    });
    expect(falhaTrayecto(erro({ campo: "ponta_b", motivo: "vazia" }))).toEqual({
      tipo: "vazia",
      campo: "ponta_b",
    });
    expect(falhaTrayecto(erro({ campo: "posicao" })).tipo).toBe("sem_posicao");
    expect(falhaTrayecto(erro({ campo: "trayecto" })).tipo).toBe(
      "indisponivel",
    );
    expect(falhaTrayecto(erro({ campo: "livres" })).tipo).toBe("erro");
  });

  it("os outros códigos passam direto", () => {
    for (const c of [
      "em_movimento",
      "nao_aprovado",
      "indisponivel",
      "rodando",
      "tem_apartados",
    ] as const)
      expect(falhaTrayecto(erro({ erro: c })).tipo).toBe(c);
    expect(falhaTrayecto(erro({ erro: "vencido" })).tipo).toBe("erro");
  });
});
