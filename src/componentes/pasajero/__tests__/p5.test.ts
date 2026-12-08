import type { ApartadoPassageiro, EnvelopeAviso } from "@/api/tipos";
import { pasajero } from "@/textos/es/pasajero";

import {
  apoioEspera,
  atualizarQueda,
  cacheUtil,
  CACHE_VALIDO_MS,
  contagem,
  distanciaAtual,
  estadoAtivo,
  faseP5,
  fotoChofer,
  fracaoBarra,
  mostrarDijoQueSi,
  mostrarReportado,
  msAteFimTolerancia,
  resultadoDoAviso,
  SEM_APROXIMACAO_MS,
  SEM_SINAL_APARTADO_MS,
  semAproximacao,
  textoFim,
  tipoFim,
  subiPrincipal,
  textoCompartir,
  tituloAtivo,
  ultimoPingMs,
  zoomApartado,
  deslocamentoFolha,
  folhaAberta,
  folhaDepoisDoArrasto,
  pontosDoMapa,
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
    expect(zoomApartado(2000)).toBe(13);
    expect(zoomApartado(4500)).toBe(12);
  });
  it('"dijo que sí" só no primeiro minuto', () => {
    const t0 = Date.parse("2026-12-06T10:00:00Z");
    expect(mostrarDijoQueSi("2026-12-06T10:00:00Z", t0 + 30_000)).toBe(true);
    expect(mostrarDijoQueSi("2026-12-06T10:00:00Z", t0 + 61_000)).toBe(false);
  });
});

describe("estadoAtivo (PY-175)", () => {
  const T = Date.parse("2026-12-06T10:05:00Z");
  const base = { distancia: 600, ultimoPing: T - 5_000, agoraServidor: T };
  it("longe / perto pela distância", () => {
    expect(estadoAtivo({ ...base, estado: "ativo" })).toBe("longe");
    expect(estadoAtivo({ ...base, estado: "perto", distancia: 400 })).toBe(
      "perto",
    );
  });
  it("chegando e tolerancia: llegando; tolerancia_vencida: acabou", () => {
    expect(estadoAtivo({ ...base, estado: "chegando" })).toBe("llegando");
    expect(estadoAtivo({ ...base, estado: "tolerancia" })).toBe("llegando");
    expect(estadoAtivo({ ...base, estado: "tolerancia_vencida" })).toBe(
      "acabou",
    );
  });
  it("sem ping há mais de 40 s: sin señal; a tolerância vem antes", () => {
    const velho = { ...base, ultimoPing: T - 41_000 };
    expect(estadoAtivo({ ...velho, estado: "ativo" })).toBe("semSinal");
    expect(
      estadoAtivo({ ...base, ultimoPing: T - 40_000, estado: "ativo" }),
    ).toBe("longe");
    expect(estadoAtivo({ ...velho, estado: "tolerancia" })).toBe("llegando");
    expect(estadoAtivo({ ...base, ultimoPing: null, estado: "ativo" })).toBe(
      "longe",
    );
  });
  it("Ya me subí é o principal só no llegando e no acabou", () => {
    expect(subiPrincipal("llegando")).toBe(true);
    expect(subiPrincipal("acabou")).toBe(true);
    expect(subiPrincipal("longe")).toBe(false);
    expect(subiPrincipal("semSinal")).toBe(false);
  });
  it("ultimoPingMs: o mais novo entre canal e estado", () => {
    expect(
      ultimoPingMs(
        { ultimo_ping_em: "2026-12-06T10:00:00Z" },
        { ultimo_ping_em: "2026-12-06T10:00:10Z" },
      ),
    ).toBe(Date.parse("2026-12-06T10:00:10Z"));
    expect(ultimoPingMs({ ultimo_ping_em: null }, undefined)).toBeNull();
  });
  it("contagem m:ss", () => {
    expect(contagem(60)).toBe("1:00");
    expect(contagem(42)).toBe("0:42");
    expect(contagem(5.9)).toBe("0:05");
    expect(contagem(-3)).toBe("0:00");
  });
  it("textos da spec", () => {
    const p = pasajero.p5;
    expect(p.llegando("José")).toBe(
      "José está llegando. Párate en la esquina: tienes 1 minuto.",
    );
    expect(p.acabou).toBe(
      "Se acabó tu minuto. Si ves el carro, sácale la mano.",
    );
    expect(p.semSinalChofer("José", "300 m")).toBe(
      "Sin señal de José · última vez a 300 m",
    );
    expect(p.semSinalPasajera).toBe(
      "Sin señal. Los datos de tu carro están guardados.",
    );
  });
});

describe("cacheUtil (apartado_cache)", () => {
  const c = (over: Partial<ApartadoPassageiro> = {}, salvo_em = 1_000) => ({
    apartado: ap(over),
    esquina: null,
    carro: null,
    distancia_m: 300,
    salvo_em,
  });
  it("recente e aberto: serve", () => {
    expect(cacheUtil(c(), 1_000 + 60_000)?.distancia_m).toBe(300);
  });
  it("velho, fechado ou vazio: não serve", () => {
    expect(cacheUtil(c(), 1_000 + CACHE_VALIDO_MS)).toBeNull();
    expect(cacheUtil(c({ estado: "fechado" }), 2_000)).toBeNull();
    expect(cacheUtil(null, 2_000)).toBeNull();
  });
});

describe("textoCompartir (PY-208)", () => {
  it("texto da spec, com a hora do Sí", () => {
    // 7:12 a. m. no relógio do celular
    const sim = new Date(2026, 11, 6, 7, 12).toISOString();
    expect(textoCompartir(ap({ aceito_em: sim }))).toBe(
      "Voy en un Malibu blanco, placa AB 123 CD, chofer José, letrero " +
        "Zona Industrial → Centro. Lo aparté a las 7:12 a. m. en " +
        "Av. Orinoco con Av. Juncal con Puesto Ya.",
    );
  });
  it("sem placa nem esquina: só o que existe, sem link", () => {
    const sim = new Date(2026, 11, 6, 14, 5).toISOString();
    const a = ap({ aceito_em: sim, esquina_nome: null });
    const txt = textoCompartir({ ...a, carro: { ...a.carro, placa: "" } });
    expect(txt).toBe(
      "Voy en un Malibu blanco, chofer José, letrero Zona Industrial → " +
        "Centro. Lo aparté a las 2:05 p. m. con Puesto Ya.",
    );
    expect(txt).not.toMatch(/http/);
  });
  it('com o código do servidor termina em "Viaje PY-4821." (D-082)', () => {
    const sim = new Date(2026, 11, 6, 7, 12).toISOString();
    expect(textoCompartir(ap({ aceito_em: sim, codigo: "PY-4821" }))).toBe(
      "Voy en un Malibu blanco, placa AB 123 CD, chofer José, letrero " +
        "Zona Industrial → Centro. Lo aparté a las 7:12 a. m. en " +
        "Av. Orinoco con Av. Juncal con Puesto Ya. Viaje PY-4821.",
    );
  });
  it("código com zeros à esquerda vem pronto do servidor", () => {
    expect(textoCompartir(ap({ codigo: "PY-0372" }))).toMatch(
      / Viaje PY-0372.$/,
    );
  });
  it("textos da folha de cancelar", () => {
    expect(pasajero.p5.noLlego("José")).toBe("José no llegó");
    expect(pasajero.p5.porQueCancelas).toBe("¿Por qué cancelas?");
  });
});

describe("depois de No me he subido (contrato C7)", () => {
  it("reportado=1 com o apartado: mostra o fim do report", () => {
    expect(
      mostrarReportado({ reportado: "1", apartado: "a1", ativoId: null }),
    ).toBe(true);
    expect(
      mostrarReportado({ reportado: "1", apartado: "a1", ativoId: "a2" }),
    ).toBe(true);
  });
  it("sem o parâmetro, sem o apartado, ou o mesmo apartado ativo: não", () => {
    expect(
      mostrarReportado({ reportado: undefined, apartado: "a1", ativoId: null }),
    ).toBe(false);
    expect(
      mostrarReportado({ reportado: "1", apartado: undefined, ativoId: null }),
    ).toBe(false);
    expect(
      mostrarReportado({ reportado: ["1"], apartado: "a1", ativoId: null }),
    ).toBe(false);
    expect(
      mostrarReportado({ reportado: "1", apartado: "a1", ativoId: "a1" }),
    ).toBe(false);
  });
  it("texto da spec", () => {
    expect(pasajero.p5.reporteRecibido).toBe(
      "Recibimos tu reporte. Lo revisamos nosotros.",
    );
  });
});

describe("msAteFimTolerancia", () => {
  it("1 s depois do fim; prazo vencido sem virar: de novo em 5 s", () => {
    expect(msAteFimTolerancia(42)).toBe(43_000);
    expect(msAteFimTolerancia(1)).toBe(2_000);
    expect(msAteFimTolerancia(0)).toBe(5_000);
  });
});

describe('"José no se ha acercado" (D-048, D-075)', () => {
  const T = Date.parse("2026-12-06T12:00:00Z");
  const base = {
    estado: "ativo" as const,
    aceitoEm: new Date(T).toISOString(),
    ultimaQuedaEm: null,
    quedaLocal: null,
    ultimoPing: T + 3 * 60_000,
    seguirDesde: null,
  };
  it("4 min sem chegar 50 m mais perto desde o Sí", () => {
    expect(
      semAproximacao({ ...base, agoraServidor: T + SEM_APROXIMACAO_MS - 1 }),
    ).toBe(false);
    expect(
      semAproximacao({ ...base, agoraServidor: T + SEM_APROXIMACAO_MS }),
    ).toBe(true);
  });
  it("a queda mais nova vale: a do servidor ou a que a tela viu", () => {
    const agora = T + 5 * 60_000;
    expect(
      semAproximacao({
        ...base,
        ultimoPing: agora,
        ultimaQuedaEm: new Date(T + 2 * 60_000).toISOString(),
        agoraServidor: agora,
      }),
    ).toBe(false);
    expect(
      semAproximacao({
        ...base,
        ultimoPing: agora,
        quedaLocal: T + 2 * 60_000,
        agoraServidor: agora,
      }),
    ).toBe(false);
  });
  it("2 min sem sinal do chofer também", () => {
    expect(
      semAproximacao({
        ...base,
        ultimoPing: T,
        quedaLocal: T + 60_000,
        agoraServidor: T + SEM_SINAL_APARTADO_MS - 1,
      }),
    ).toBe(false);
    expect(
      semAproximacao({
        ...base,
        ultimoPing: T,
        quedaLocal: T + 60_000,
        agoraServidor: T + SEM_SINAL_APARTADO_MS,
      }),
    ).toBe(true);
  });
  it("[Seguir esperando] recomeça a conta; perto do fim (chegando, tolerância) nunca", () => {
    const agora = T + 10 * 60_000;
    expect(
      semAproximacao({ ...base, ultimoPing: agora, agoraServidor: agora }),
    ).toBe(true);
    expect(
      semAproximacao({
        ...base,
        ultimoPing: agora,
        seguirDesde: agora - 60_000,
        agoraServidor: agora,
      }),
    ).toBe(false);
    for (const estado of [
      "chegando",
      "tolerancia",
      "tolerancia_vencida",
    ] as const)
      expect(
        semAproximacao({
          ...base,
          estado,
          ultimoPing: agora,
          agoraServidor: agora,
        }),
      ).toBe(false);
  });
  it("marco local: a primeira distância não é queda; 50 m mais perto é", () => {
    const m0 = atualizarQueda(null, 3000, T);
    expect(m0).toEqual({ distancia: 3000, em: null });
    expect(atualizarQueda(m0, 2970, T + 1)).toBe(m0);
    expect(atualizarQueda(m0, 3400, T + 1)).toBe(m0);
    expect(atualizarQueda(m0, 2950, T + 2)).toEqual({
      distancia: 2950,
      em: T + 2,
    });
    expect(atualizarQueda(m0, null, T + 3)).toBe(m0);
  });
  it("textos: longe diz que ele passa, sem 'ya viene' (D-038)", () => {
    expect(apoioEspera(3500)).toBe("longe");
    expect(apoioEspera(900)).toBe("perto");
    expect(apoioEspera(null)).toBe("perto");
    expect(pasajero.p5.apoioLonge("José")).toMatch(
      /^José dijo que pasa por tu esquina./,
    );
    expect(pasajero.p5.apoioLonge("José")).not.toMatch(/ya viene/i);
    expect(pasajero.p5.semAproximacao("José")).toBe("José no se ha acercado.");
  });
});

describe("fotoChofer (D-081, PY-324)", () => {
  it("aparece em todos os estados ativos", () => {
    for (const estado of [
      "ativo",
      "perto",
      "chegando",
      "tolerancia",
      "tolerancia_vencida",
    ] as const)
      expect(fotoChofer({ estado, foto_chofer: "c/v/perfil.jpg" })).toBe(
        "c/v/perfil.jpg",
      );
  });
  it("some quando o apartado fecha (ficam carro e placa)", () => {
    expect(
      fotoChofer({ estado: "fechado", foto_chofer: "c/v/perfil.jpg" }),
    ).toBeNull();
  });
  it("sem foto ou servidor velho: null (a inicial)", () => {
    expect(fotoChofer({ estado: "ativo", foto_chofer: null })).toBeNull();
    expect(fotoChofer({ estado: "ativo" })).toBeNull();
  });
});

describe("folha e mapa da P5 (D-086)", () => {
  it("arrastar para cima abre; para baixo resume; pouco não troca", () => {
    expect(folhaDepoisDoArrasto(false, -60, 0)).toBe(true);
    expect(folhaDepoisDoArrasto(true, 60, 0)).toBe(false);
    expect(folhaDepoisDoArrasto(false, -20, 0)).toBe(false);
    expect(folhaDepoisDoArrasto(true, 20, 0)).toBe(true);
  });
  it("um peteleco rápido troca mesmo com pouco arrasto", () => {
    expect(folhaDepoisDoArrasto(false, -15, -0.9)).toBe(true);
    expect(folhaDepoisDoArrasto(true, 15, 0.9)).toBe(false);
  });
  it('"no se ha acercado" abre a folha sozinha', () => {
    expect(folhaAberta(false, true)).toBe(true);
    expect(folhaAberta(false, false)).toBe(false);
    expect(folhaAberta(true, false)).toBe(true);
  });
  it("a folha acompanha o dedo: aberta desce até 320; fechada só respira", () => {
    expect(deslocamentoFolha(true, 150)).toBe(150);
    expect(deslocamentoFolha(true, 900)).toBe(320);
    expect(deslocamentoFolha(false, 200)).toBe(24);
    expect(deslocamentoFolha(false, -400)).toBe(-24);
    expect(deslocamentoFolha(true, -40)).toBe(-10);
  });
  it("o mapa enquadra só o que existe: Tú, o carro e a bolinha dela", () => {
    const e = { lat: 1, lng: 2 };
    const c = { lat: 3, lng: 4 };
    expect(pontosDoMapa(e, c, null)).toEqual([e, c]);
    expect(pontosDoMapa(e, null, null)).toEqual([e]);
    expect(pontosDoMapa(e, c, { id: "x", ...e } as never)).toEqual([e, c, e]);
  });
});
