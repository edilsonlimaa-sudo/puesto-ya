import type { EnvelopeAviso, PedidoPassageiro, Resposta } from "@/api/tipos";
import { pasajero } from "@/textos/es/pasajero";

import { faseP4, falhaProximo, motivoFim, pedidoAberto } from "../p4";

const pedido = (
  id: string,
  estado: PedidoPassageiro["estado"] = "entregue",
): PedidoPassageiro => ({
  id,
  busca_id: "b1",
  estado,
  cuantos: 1,
  distancia_m: 600,
  origem: "lista",
  criado_em: "2026-12-06T10:00:00Z",
  seq: 1,
  chofer: {
    id: "c1",
    nome: "José",
    modelo: "Malibu",
    cor: "blanco",
    ponta_origem: "Zona Industrial",
    ponta_destino: "Centro",
  },
});

const aviso = (
  tipo: EnvelopeAviso["tipo"],
  dados: Record<string, unknown>,
  entidade_id = "p1",
): EnvelopeAviso => ({
  aviso_id: "a1",
  tipo,
  entidade_id,
  seq: 2,
  vence_em: "2026-12-06T10:02:00Z",
  enviado_em: "2026-12-06T10:00:20Z",
  dados,
});

describe("motivoFim", () => {
  it("pelo dados.motivo do B3a/B3b", () => {
    expect(motivoFim("p1", aviso("B3a", { motivo: "recusado" }))).toBe(
      "noPasa",
    );
    expect(motivoFim("p1", aviso("B3a", { motivo: "sem_puestos" }))).toBe(
      "semPuestos",
    );
    expect(motivoFim("p1", aviso("B3a", { motivo: "chofer_saiu" }))).toBe(
      "dejoDeRodar",
    );
    expect(motivoFim("p1", aviso("B3b", { motivo: "sem_resposta" }))).toBe(
      "noRespondio",
    );
    expect(motivoFim("p1", aviso("B3b", { motivo: "sem_recibo" }))).toBe(
      "noRespondio",
    );
  });
  it("sem aviso, de outro pedido ou de outro tipo: no respondió", () => {
    expect(motivoFim("p1", undefined)).toBe("noRespondio");
    expect(motivoFim("p1", aviso("B3a", { motivo: "recusado" }, "p9"))).toBe(
      "noRespondio",
    );
    expect(motivoFim("p1", aviso("B1", {}))).toBe("noRespondio");
  });
  it("motivo desconhecido: pelo tipo", () => {
    expect(motivoFim("p1", aviso("B3a", {}))).toBe("noPasa");
  });
  it("textos da spec", () => {
    const m = pasajero.p4.motivo;
    expect(m.noPasa("José")).toBe("José no pasa por tu esquina.");
    expect(m.noRespondio("José")).toBe("José no respondió.");
    expect(m.semPuestos("José")).toBe("José ya no tiene puesto libre.");
    expect(m.dejoDeRodar("José")).toBe("José dejó de rodar.");
    expect(pasajero.p4.titulo("José")).toBe(
      "Preguntando a José si pasa por tu esquina",
    );
  });
});

describe("faseP4", () => {
  it("aberto: esperando", () => {
    expect(
      faseP4({ aberto: pedido("p1"), ultimo: pedido("p1"), aviso: undefined })
        .fase,
    ).toBe("esperando");
  });
  it("fechou depois de visto: resultado com o motivo", () => {
    expect(
      faseP4({
        aberto: null,
        ultimo: pedido("p1"),
        aviso: aviso("B3a", { motivo: "recusado" }),
      }),
    ).toEqual({ fase: "resultado", pedido: pedido("p1"), motivo: "noPasa" });
  });
  it("nunca visto: nenhum", () => {
    expect(faseP4({ aberto: null, ultimo: null, aviso: undefined })).toEqual({
      fase: "nenhum",
    });
  });
});

describe("pedidoAberto", () => {
  it("só criado/entregue da passageira", () => {
    expect(pedidoAberto(pedido("p1", "criado"))?.id).toBe("p1");
    expect(pedidoAberto(pedido("p1", "entregue"))?.id).toBe("p1");
    expect(pedidoAberto(pedido("p1", "recusado"))).toBeNull();
    expect(pedidoAberto(null)).toBeNull();
    expect(pedidoAberto({ id: "x", estado: "criado" })).toBeNull(); // do chofer
  });
});

describe("falhaProximo", () => {
  const erro = (erro: string) =>
    ({ ok: false, agora: "", erro }) as unknown as Resposta<unknown>;
  it("mapeia os erros do apartar no [Sí, apartar]", () => {
    expect(
      falhaProximo({ ok: true, agora: "" } as Resposta<unknown>),
    ).toBeNull();
    expect(falhaProximo(erro("limite"))).toBe("limite");
    expect(falhaProximo(erro("indisponivel"))).toBe("indisponivel");
    expect(falhaProximo(erro("muito_perto"))).toBe("indisponivel");
    expect(falhaProximo(erro("estado_mudou"))).toBe("estadoMudou");
    expect(falhaProximo(erro("invalido"))).toBe("erro");
  });
});
