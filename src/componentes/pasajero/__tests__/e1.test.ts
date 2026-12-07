import {
  contaComoPulada,
  depoisDeAvaliar,
  duracaoMs,
  fechaAoTocarFora,
  oferecerReportar,
} from "../e1";

describe("E1 · Estrellas (D-047, PY-326)", () => {
  it("prazos: 20 s aberto, 2 s com 3–5 ★, 8 s com 1–2 ★", () => {
    expect(duracaoMs("aberto")).toBe(20_000);
    expect(duracaoMs("semSinal")).toBe(20_000);
    expect(duracaoMs("gracias")).toBe(2_000);
    expect(duracaoMs("graciasReportar")).toBe(8_000);
    expect(duracaoMs("enviando")).toBeNull();
    expect(duracaoMs("fechado")).toBeNull();
  });

  it("1–2 ★ oferecem Reportar; 3–5 não", () => {
    expect([1, 2, 3, 4, 5].map((n) => oferecerReportar(n as 1))).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });

  it("ok e ja_avaliado agradecem igual", () => {
    expect(depoisDeAvaliar(5, { ok: true, ja_avaliado: false } as never)).toBe(
      "gracias",
    );
    expect(depoisDeAvaliar(4, { ok: true, ja_avaliado: true } as never)).toBe(
      "gracias",
    );
    expect(depoisDeAvaliar(2, { ok: true, ja_avaliado: false } as never)).toBe(
      "graciasReportar",
    );
    expect(depoisDeAvaliar(1, { ok: true, ja_avaliado: true } as never)).toBe(
      "graciasReportar",
    );
  });

  it("estado_mudou (passou de 24 h, não subiu) e invalido: some sem mensagem", () => {
    expect(
      depoisDeAvaliar(5, { ok: false, erro: "estado_mudou" } as never),
    ).toBe("fechado");
    expect(depoisDeAvaliar(5, { ok: false, erro: "invalido" } as never)).toBe(
      "fechado",
    );
  });

  it("outro erro: mensagem e as estrelas continuam", () => {
    expect(depoisDeAvaliar(3, { ok: false, erro: "interno" } as never)).toBe(
      "erro",
    );
  });

  it("pulada só quando some sem nota", () => {
    expect(contaComoPulada("aberto")).toBe(true);
    expect(contaComoPulada("semSinal")).toBe(true);
    expect(contaComoPulada("erro")).toBe(true);
    expect(contaComoPulada("gracias")).toBe(false);
    expect(contaComoPulada("graciasReportar")).toBe(false);
    expect(contaComoPulada("enviando")).toBe(false);
  });

  it("tocar fora fecha, menos enquanto a nota está indo", () => {
    expect(fechaAoTocarFora("aberto")).toBe(true);
    expect(fechaAoTocarFora("graciasReportar")).toBe(true);
    expect(fechaAoTocarFora("enviando")).toBe(false);
    expect(fechaAoTocarFora("fechado")).toBe(false);
  });
});
