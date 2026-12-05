import type { PosicaoApartado } from "@/api/tipos";

import {
  criarMedidorQueda,
  deveAssinar,
  lerPosicao,
  nomeCanal,
  posicaoMaisNova,
} from "../canalLogica";

const pos = (p: Partial<PosicaoApartado> = {}): PosicaoApartado => ({
  apartado_id: "ap-1",
  lat: 9.75,
  lng: -63.18,
  distancia_m: 420,
  estado: "ativo",
  seq: 3,
  ultimo_ping_em: "2026-12-05T12:00:10Z",
  ...p,
});

describe("canal privado (PY-110)", () => {
  it("canal do usuário, só na frente e com sessão (D-057)", () => {
    expect(nomeCanal("u-1")).toBe("usuario:u-1");
    expect(deveAssinar(true, "u-1")).toBe(true);
    expect(deveAssinar(false, "u-1")).toBe(false);
    expect(deveAssinar(true, null)).toBe(false);
  });

  it("posição: fica a de maior seq e, no mesmo seq, o ping mais recente", () => {
    expect(posicaoMaisNova(undefined, pos())).toBe(true);
    expect(
      posicaoMaisNova(
        pos(),
        pos({ seq: 4, ultimo_ping_em: "2026-12-05T12:00:00Z" }),
      ),
    ).toBe(true);
    expect(posicaoMaisNova(pos({ seq: 4 }), pos())).toBe(false);
    expect(
      posicaoMaisNova(pos(), pos({ ultimo_ping_em: "2026-12-05T12:00:20Z" })),
    ).toBe(true);
    expect(posicaoMaisNova(pos(), pos())).toBe(false);
  });

  it("posição inválida é ignorada", () => {
    expect(lerPosicao(pos())).toEqual(pos());
    expect(lerPosicao({ ...pos(), estado: "sumido" })).toBeNull();
    expect(lerPosicao({ ...pos(), lat: "9.7" })).toBeNull();
    expect(lerPosicao({ ...pos(), ultimo_ping_em: "x" })).toBeNull();
    expect(lerPosicao(undefined)).toBeNull();
  });

  it("reconexao mede só a queda com o app na frente", () => {
    const m = criarMedidorQueda();
    expect(m.voltou(1000)).toBeNull();
    m.caiu(10_000);
    m.caiu(15_000); // várias tentativas contam da primeira queda
    expect(m.voltou(42_400)).toBe(32);
    expect(m.voltou(50_000)).toBeNull();
    m.caiu(60_000);
    m.esquecer(); // foi para o fundo
    expect(m.voltou(90_000)).toBeNull();
  });
});
