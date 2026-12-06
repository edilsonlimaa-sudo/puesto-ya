import type { EnvelopeAviso } from "@/api/tipos";

import { a9Pendente, a10Pendente, mostrarPocos } from "../avisosCH3";

const env = (
  id: string,
  tipo: string,
  vence: string,
  dados: Record<string, unknown> = { nome: "María" },
  enviado = "2026-12-06T10:00:00Z",
) =>
  ({
    aviso_id: `av-${id}`,
    tipo,
    entidade_id: id,
    seq: 1,
    vence_em: vence,
    enviado_em: enviado,
    dados,
  }) as EnvelopeAviso;
const agora = Date.parse("2026-12-06T10:05:00Z");

describe("A10 pendente", () => {
  it("pega o A10 válido e não respondido", () => {
    const c = {
      p: env("p", "A2", "2026-12-06T11:00:00Z"),
      m: env("m", "A10", "2026-12-06T10:30:00Z"),
    };
    expect(a10Pendente(c, {}, agora)).toEqual({
      avisoId: "av-m",
      apartadoId: "m",
      nome: "María",
    });
    expect(a10Pendente(c, { "av-m": true }, agora)).toBeNull();
  });
  it("vencido não pergunta", () => {
    expect(
      a10Pendente({ m: env("m", "A10", "2026-12-06T10:01:00Z") }, {}, agora),
    ).toBeNull();
  });
});

describe("A9 pendente", () => {
  it("devolve o motivo do servidor", () => {
    const c = {
      s: env("s", "A9", "2026-12-06T10:10:00Z", { motivo: "parado" }),
    };
    expect(a9Pendente(c, {}, agora)).toEqual({
      avisoId: "av-s",
      entidadeId: "s",
      motivo: "parado",
    });
  });
  it("respondido aqui não volta; um A9 novo (outro aviso_id) volta", () => {
    const velho = env("s", "A9", "2026-12-06T10:10:00Z", {});
    expect(a9Pendente({ s: velho }, { "av-s": true }, agora)).toBeNull();
    const novo = { ...velho, aviso_id: "av-s2" };
    expect(a9Pendente({ s: novo }, { "av-s": true }, agora)?.avisoId).toBe(
      "av-s2",
    );
  });
});

describe("Todavía somos pocos", () => {
  const ini = "2026-12-06T10:00:00Z";
  it("só depois de 30 min sem nenhum pedido", () => {
    const s = { iniciou_em: ini, pedidos_recebidos: 0 };
    expect(mostrarPocos(s, Date.parse("2026-12-06T10:29:59Z"))).toBe(false);
    expect(mostrarPocos(s, Date.parse("2026-12-06T10:30:00Z"))).toBe(true);
  });
  it("um pedido no turno tira e não volta", () => {
    expect(
      mostrarPocos(
        { iniciou_em: ini, pedidos_recebidos: 1 },
        Date.parse("2026-12-06T12:00:00Z"),
      ),
    ).toBe(false);
  });
});
