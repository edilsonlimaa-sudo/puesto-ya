import type { PedidoChofer } from "@/api/tipos";
import { RITMO_CHOFER_MS } from "@/servicos/mapaCamera";

import {
  contadorPassageira,
  fimSemResposta,
  fracaoBarra,
  mapaDoPedido,
  pedidoAberto,
  ZOOM_MAX_CH2,
  podeTocar,
  temMensagem,
  venceu,
} from "../pedido";

const expira = "2026-12-06T12:01:05.000Z"; // recibo + 60 + 5 s (D-096)
const t0 = Date.parse("2026-12-06T12:00:00.000Z");
const ped = {
  id: "p1",
  estado: "entregue",
  cuantos: 1,
  distancia_m: 600,
  esquina_nome: "Av. Orinoco con Av. Juncal",
  referencia: null,
  expira_em: expira,
  recibo_em: "2026-12-06T12:00:00.000Z",
  repostado: false,
  seq: 1,
} as PedidoChofer;

describe("CH2", () => {
  it("só pedido do chofer, criado ou entregue", () => {
    expect(pedidoAberto({ pedido: ped })).toBe(ped);
    expect(pedidoAberto({ pedido: { ...ped, estado: "aceito" } })).toBeNull();
    expect(pedidoAberto({ pedido: null })).toBeNull();
    expect(pedidoAberto(undefined)).toBeNull();
  });

  it("barra de 60 s que acaba 5 s antes do prazo (D-096)", () => {
    expect(fracaoBarra(ped, t0)).toBe(1);
    expect(fracaoBarra(ped, t0 + 30_000)).toBeCloseTo(0.5);
    expect(fracaoBarra(ped, t0 + 60_000)).toBe(0);
    expect(fracaoBarra(ped, t0 + 63_000)).toBe(0);
    expect(venceu(ped, t0 + 64_999)).toBe(false);
    expect(venceu(ped, t0 + 65_000)).toBe(true);
  });

  it("a barra tira a duração do expira_em (sobrescrita por trayecto)", () => {
    const curto = { ...ped, expira_em: "2026-12-06T12:00:25.000Z" }; // 20 + 5 s
    expect(fracaoBarra(curto, t0 + 10_000)).toBeCloseTo(0.5);
    expect(fracaoBarra(curto, t0 + 20_000)).toBe(0);
    const torto = { ...ped, expira_em: "2026-12-06T12:00:02.000Z" };
    expect(fracaoBarra(torto, t0)).toBe(0);
  });

  it("toques ignorados nos primeiros 0,8 s", () => {
    expect(podeTocar(t0, t0 + 799)).toBe(false);
    expect(podeTocar(t0, t0 + 800)).toBe(true);
  });

  it("pedido que sumiu: o último aviso diz por quê", () => {
    expect(fimSemResposta("A4", ped, t0)).toEqual({ tipo: "cancelado" });
    expect(fimSemResposta("A3", ped, t0)).toEqual({ tipo: "perdido" });
    expect(fimSemResposta(undefined, ped, t0 + 66_000)).toEqual({
      tipo: "perdido",
    });
    expect(fimSemResposta("A2", ped, t0)).toEqual({ tipo: "some" });
  });

  it("No e tempo acabado fecham sem mensagem", () => {
    expect(temMensagem({ tipo: "some" })).toBe(false);
    expect(temMensagem({ tipo: "perdido" })).toBe(false);
    expect(temMensagem({ tipo: "semPuestos" })).toBe(true);
  });
});

describe("CH2 antes do recibo", () => {
  const semRecibo = {
    ...ped,
    recibo_em: null,
    expira_em: "2026-12-06T12:00:05.000Z",
  };
  it("barra cheia e sem vencer pelo relógio do app", () => {
    expect(fracaoBarra(semRecibo, t0 + 10_000)).toBe(1);
    expect(venceu(semRecibo, t0 + 10_000)).toBe(false);
  });
  it("sumiu sem recibo: some sem faixa (sem_recibo é silêncio)", () => {
    expect(fimSemResposta(undefined, semRecibo, t0 + 10_000)).toEqual({
      tipo: "some",
    });
    expect(fimSemResposta("A4", semRecibo, t0)).toEqual({ tipo: "cancelado" });
  });
});

describe("contadorPassageira (D-083, PY-325)", () => {
  it("3 ou mais viagens: N viajes en Puesto Ya", () => {
    expect(contadorPassageira({ viagens: 12, cuenta_nueva: false })).toBe(
      "12 viajes en Puesto Ya",
    );
    expect(contadorPassageira({ viagens: 3 })).toBe("3 viajes en Puesto Ya");
  });
  it("menos de 3: Cuenta nueva", () => {
    expect(contadorPassageira({ viagens: null, cuenta_nueva: true })).toBe(
      "Cuenta nueva",
    );
  });
  it("nunca mostra 1 ou 2 viagens (o servidor não manda; se mandar, nada)", () => {
    expect(contadorPassageira({ viagens: 2, cuenta_nueva: false })).toBeNull();
  });
  it("servidor velho, sem os campos: nada", () => {
    expect(contadorPassageira({})).toBeNull();
  });
});

describe("mapa da CH2 (D-087)", () => {
  const margem = { topo: 44, base: 84, esquerda: 48, direita: 96 };
  const carro = { lat: 9.74, lng: -63.184 };
  it("carro e pino Aquí na esquina do pedido, enquadrados", () => {
    const m = mapaDoPedido(
      carro,
      { lat: 9.7457, lng: -63.1832 },
      "Aquí",
      margem,
    );
    expect(m?.marcadores).toEqual([
      { id: "carro", coord: carro, tipo: "carro" },
      {
        id: "esquina",
        coord: { lat: 9.7457, lng: -63.1832 },
        tipo: "voce",
        rotulo: "Aquí",
      },
    ]);
    expect(m?.enquadrar).toEqual({
      ids: ["carro", "esquina"],
      margem,
      zoomMax: ZOOM_MAX_CH2,
      soAfastar: true,
      ritmoMs: RITMO_CHOFER_MS,
    });
  });
  it("sem posição do carro ou sem esquina, só texto", () => {
    expect(
      mapaDoPedido(null, { lat: 9.7, lng: -63.1 }, "Aquí", margem),
    ).toBeNull();
    expect(
      mapaDoPedido(carro, { lat: null, lng: null }, "Aquí", margem),
    ).toBeNull();
    expect(mapaDoPedido(carro, {}, "Aquí", margem)).toBeNull();
  });
});
