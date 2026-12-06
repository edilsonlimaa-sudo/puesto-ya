import type { ApartadoPassageiro, EnvelopeAviso } from "@/api/tipos";
import { pasajero } from "@/textos/es/pasajero";

import {
  distanciaAtual,
  faseP5,
  fracaoBarra,
  mostrarDijoQueSi,
  resultadoDoAviso,
  textoFim,
  tipoFim,
  tituloAtivo,
  zoomApartado,
} from "../p5";

const ap = (over: Partial<ApartadoPassageiro> = {}): ApartadoPassageiro => ({
  id: "a1",
  pedido_id: "p1",
  busca_id: "b1",
  estado: "ativo",
  resultado: null,
  puestos: 1,
  esquina_nome: "Av. Orinoco con Av. Juncal",
  referencia: null,
  distancia_m: 600,
  tolerancia_fim: null,
  ultima_queda_em: null,
  ultimo_ping_em: null,
  aceito_em: "2026-12-06T10:00:00Z",
  fechado_em: null,
  seq: 1,
  carro: {
    chofer_id: "c1",
    nome_chofer: "José",
    modelo: "Malibu",
    cor: "blanco",
    placa: "AB123CD",
    ponta_origem: "Zona Industrial",
    ponta_destino: "Centro",
  },
  ...over,
});

const aviso = (
  tipo: EnvelopeAviso["tipo"],
  entidade_id = "a1",
): EnvelopeAviso => ({
  aviso_id: "x",
  tipo,
  entidade_id,
  seq: 3,
  vence_em: "2026-12-06T10:10:00Z",
  enviado_em: "2026-12-06T10:00:00Z",
  dados: { nome_chofer: "José" },
});

describe("resultadoDoAviso", () => {
  it("B6–B10 do apartado", () => {
    expect(resultadoDoAviso("a1", aviso("B6"))).toBe("nao_estava");
    expect(resultadoDoAviso("a1", aviso("B7"))).toBe("chofer_parou");
    expect(resultadoDoAviso("a1", aviso("B8"))).toBe("subiu_chofer");
    expect(resultadoDoAviso("a1", aviso("B9"))).toBe("vencido");
    expect(resultadoDoAviso("a1", aviso("B10"))).toBe("chofer_nao_pode");
  });
  it("B4/B5 não fecham; aviso de outro apartado não conta", () => {
    expect(resultadoDoAviso("a1", aviso("B4"))).toBeNull();
    expect(resultadoDoAviso("a1", aviso("B8", "a9"))).toBeNull();
    expect(resultadoDoAviso("a1", undefined)).toBeNull();
  });
});

describe("faseP5", () => {
  it("fim local vem primeiro", () => {
    const f = faseP5({
      aberto: ap(),
      ultimo: ap(),
      fimLocal: ap({ estado: "fechado", resultado: "subiu_passageiro" }),
      aviso: undefined,
    });
    expect(f.fase === "fim" && f.resultado).toBe("subiu_passageiro");
  });
  it("aberto: ativo", () => {
    expect(
      faseP5({ aberto: ap(), ultimo: ap(), fimLocal: null, aviso: undefined })
        .fase,
    ).toBe("ativo");
  });
  it("fechou com aviso: fim; sem aviso: nenhum", () => {
    const f = faseP5({
      aberto: null,
      ultimo: ap(),
      fimLocal: null,
      aviso: aviso("B8"),
    });
    expect(f.fase === "fim" && f.resultado).toBe("subiu_chofer");
    expect(
      faseP5({ aberto: null, ultimo: ap(), fimLocal: null, aviso: undefined })
        .fase,
    ).toBe("nenhum");
  });
});

describe("fins", () => {
  it("tipo e texto de cada resultado", () => {
    expect(tipoFim("subiu_passageiro")).toBe("buenViaje");
    expect(tipoFim("subiu_chofer")).toBe("marcoQueSubiste");
    expect(tipoFim("vencido")).toBe("buscarOtro");
    expect(textoFim("cancelado")).toBe("cancelado");
    expect(textoFim("nao_chegou_valido")).toBe("cancelado");
    expect(textoFim("nao_estava")).toBe("noEstabas");
    expect(textoFim("chofer_nao_pode")).toBe("noPuedePasar");
    expect(textoFim("chofer_parou")).toBe("dejoDeRodar");
    expect(textoFim("vencido")).toBe("vencido");
  });
  it("textos da spec", () => {
    const t = pasajero.p5;
    expect(t.vencido("José")).toBe(
      "Tu puesto con José ya no está apartado. Busca otro carro.",
    );
    expect(t.dejoDeRodar("José")).toBe("José dejó de rodar. Busca otro carro.");
    expect(t.marcoQueSubiste("José")).toBe("José marcó que te subiste.");
    expect(t.longe("José", "600 m")).toBe("José está a 600 m");
    expect(t.perto("José", "400 m")).toBe("José se acerca · 400 m");
  });
});

describe("distância e barra", () => {
  it("canal antes do estado", () => {
    expect(distanciaAtual(ap(), undefined)).toBe(600);
    expect(distanciaAtual(ap(), { distancia_m: 450 })).toBe(450);
    expect(distanciaAtual(ap({ distancia_m: null }), undefined)).toBeNull();
  });
  it("longe acima de 400 m", () => {
    expect(tituloAtivo(600)).toBe("longe");
    expect(tituloAtivo(400)).toBe("perto");
    expect(tituloAtivo(null)).toBe("longe");
  });
  it("barra de 0 a 1", () => {
    expect(fracaoBarra(600, 600)).toBe(0);
    expect(fracaoBarra(150, 600)).toBe(0.75);
    expect(fracaoBarra(null, 600)).toBe(0);
  });
  it("zoom pela distância", () => {
    expect(zoomApartado(200)).toBe(16);
    expect(zoomApartado(600)).toBe(15);
    expect(zoomApartado(900)).toBe(14);
  });
  it('"dijo que sí" só no primeiro minuto', () => {
    const t0 = Date.parse("2026-12-06T10:00:00Z");
    expect(mostrarDijoQueSi("2026-12-06T10:00:00Z", t0 + 30_000)).toBe(true);
    expect(mostrarDijoQueSi("2026-12-06T10:00:00Z", t0 + 61_000)).toBe(false);
  });
});
