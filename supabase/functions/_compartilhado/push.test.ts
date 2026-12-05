import {
  classificarErroFcm,
  emLotes,
  mensagemFcm,
  segredoConfere,
  ttlSegundos,
  type AvisoFila,
} from "./push";

const aviso: AvisoFila = {
  id: 7,
  tipo: "A2",
  envelope: { aviso_id: "x", tipo: "A2", entidade_id: "ped-1", seq: 3 },
  vence_em: "2026-12-05T12:00:30Z",
  token: "tok",
};

describe("push", () => {
  it("TTL até o vence_em, nunca negativo", () => {
    const agora = Date.parse("2026-12-05T12:00:00.400Z");
    expect(ttlSegundos(aviso.vence_em, agora)).toBe(29);
    expect(ttlSegundos("2026-12-05T11:59:59Z", agora)).toBe(0);
    expect(ttlSegundos("lixo", agora)).toBe(0);
  });

  it("mensagem só com dados, alta prioridade, colapsada pela entidade", () => {
    const m = mensagemFcm("tok", aviso, 29);
    expect(m.message.android).toEqual({
      priority: "HIGH",
      ttl: "29s",
      collapse_key: "ped-1",
    });
    expect(JSON.parse(m.message.data.aviso)).toEqual(aviso.envelope);
    expect(m.message).not.toHaveProperty("notification");
  });

  it("UNREGISTERED é final; o resto tenta de novo", () => {
    const morto = {
      error: { details: [{ errorCode: "UNREGISTERED" }] },
    };
    expect(classificarErroFcm(400, morto)).toBe("UNREGISTERED");
    expect(classificarErroFcm(404, {})).toBe("UNREGISTERED");
    expect(classificarErroFcm(503, {})).toBe("FCM_503");
  });

  it("segredo e lotes", () => {
    expect(segredoConfere("abc", "abc")).toBe(true);
    expect(segredoConfere("abd", "abc")).toBe(false);
    expect(segredoConfere(null, "abc")).toBe(false);
    expect(segredoConfere("", "")).toBe(false);
    expect(emLotes([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});
