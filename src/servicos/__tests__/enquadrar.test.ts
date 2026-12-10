// D-097 (Rodada 13): o diretor de câmera. Enquadra os desenhos (não só os pontos)
// na área livre, com o Tú parado como âncora, e só mexe a câmera quando há o que
// contar: ponto saindo (urgente), meio nível a ganhar em 2 leituras (suave), marco.
import type { MarcadorMapa } from "../mapa";
import {
  chaveQuadro,
  decidirMovimento,
  DESLOCAMENTO_ZOOM_MAPLIBRE,
  enquadrarCaixas,
  extensaoMarcador,
  foraDoQuadro,
  itensDoQuadro,
  MEMORIA_INICIAL,
  RITMO_PASSAGEIRA_MS,
  type EntradaDecisao,
  type ItemQuadro,
  type Vista,
} from "../mapaCamera";
import { paraMundo, projetar, ZOOM_MIN } from "../mapaTiles";

const ESQUINA = { lat: 9.7457, lng: -63.1832 };
const CARRO = { lat: 9.7418, lng: -63.1845 }; // ~450 m ao sul
const TELA = { largura: 390, altura: 844 };
const MARGEM = { topo: 100, base: 300, esquerda: 0, direita: 0 };

const TU: MarcadorMapa = {
  id: "tu",
  coord: ESQUINA,
  tipo: "voce",
  rotulo: "Tú",
};
const CARRO_M: MarcadorMapa = {
  id: "c1",
  coord: CARRO,
  tipo: "carro",
  rotulo: "600 m",
};

function item(m: MarcadorMapa): ItemQuadro {
  return { coord: m.coord, ext: extensaoMarcador(m) };
}

/** Desenho inteiro dentro da área livre? */
function dentro(it: ItemQuadro, v: Vista, margem = MARGEM) {
  const p = projetar(it.coord, v.centro, v.zoom, TELA.largura, TELA.altura);
  return (
    p.x - it.ext.esq >= margem.esquerda - 1 &&
    p.x + it.ext.dir <= TELA.largura - margem.direita + 1 &&
    p.y - it.ext.cima >= margem.topo - 1 &&
    p.y + it.ext.baixo <= TELA.altura - margem.base + 1
  );
}

describe("extensaoMarcador", () => {
  it("o pino Tú sobe 44 px e o rótulo fica à esquerda; o do carro, à direita", () => {
    const tu = extensaoMarcador(TU);
    expect(tu.cima).toBeGreaterThanOrEqual(44);
    expect(tu.esq).toBeGreaterThan(tu.dir);
    const c = extensaoMarcador(CARRO_M);
    expect(c.dir).toBeGreaterThan(c.esq);
  });
  it("rótulo mais longo ocupa mais, até a borda da caixa (o resto vira …)", () => {
    const curto = extensaoMarcador(CARRO_M);
    const medio = extensaoMarcador({ ...CARRO_M, rotulo: "Malibu rojo" });
    const longo = extensaoMarcador({
      ...CARRO_M,
      rotulo: "ZONA INDUSTRIAL → CENTRO",
    });
    expect(medio.dir).toBeGreaterThan(curto.dir + 30);
    expect(longo.dir).toBe(150 + 8);
  });

  it("carro secundário (P3): menor e sem rótulo", () => {
    const e = extensaoMarcador({ ...CARRO_M, secundario: true });
    expect(e).toEqual({ esq: 22, dir: 22, cima: 16, baixo: 16 });
  });

  it("D-100: carro em foco é maior e tem pílula, mesmo se secundário", () => {
    const normal = extensaoMarcador(CARRO_M);
    const foco = extensaoMarcador({ ...CARRO_M, destaque: true });
    expect(foco.esq).toBeGreaterThan(normal.esq);
    expect(foco.baixo).toBeGreaterThan(normal.baixo);
    expect(foco.cima).toBeGreaterThan(normal.cima);
    expect(foco.dir).toBeGreaterThanOrEqual(normal.dir);
    const sec = extensaoMarcador({
      ...CARRO_M,
      secundario: true,
      destaque: true,
    });
    expect(sec).toEqual(foco);
  });
});

describe("enquadrarCaixas", () => {
  it("sem âncora: os desenhos inteiros cabem na área livre", () => {
    const its = [item(TU), item(CARRO_M)];
    const v = enquadrarCaixas(its, null, TELA, MARGEM, 18)!;
    for (const it of its) expect(dentro(it, v)).toBe(true);
  });

  it("com âncora: o Tú fica no meio da área livre e o carro cabe", () => {
    const tu = item(TU);
    const v = enquadrarCaixas([item(CARRO_M)], tu, TELA, MARGEM, 18)!;
    expect(dentro(item(CARRO_M), v)).toBe(true);
    expect(dentro(tu, v)).toBe(true);
    const p = projetar(ESQUINA, v.centro, v.zoom, TELA.largura, TELA.altura);
    // o desenho do Tú centrado: o ponto (a ponta do pino) fica um pouco abaixo do meio
    const meioY = MARGEM.topo + (TELA.altura - MARGEM.topo - MARGEM.base) / 2;
    expect(Math.abs(p.y - meioY)).toBeLessThan(30);
  });

  it("a âncora custa zoom, mas pouco (no máximo ~1 nível)", () => {
    const livre = enquadrarCaixas(
      [item(TU), item(CARRO_M)],
      null,
      TELA,
      MARGEM,
      19,
    )!;
    const ancorado = enquadrarCaixas(
      [item(CARRO_M)],
      item(TU),
      TELA,
      MARGEM,
      19,
    )!;
    expect(ancorado.zoom).toBeLessThanOrEqual(livre.zoom);
    expect(livre.zoom - ancorado.zoom).toBeLessThanOrEqual(1.25);
  });

  it("zoom em passos de 0,25, entre o mínimo e o máximo", () => {
    const v = enquadrarCaixas([item(CARRO_M)], item(TU), TELA, MARGEM, 18)!;
    expect((v.zoom * 4) % 1).toBe(0);
    const colado = enquadrarCaixas(
      [item({ ...CARRO_M, coord: ESQUINA })],
      item(TU),
      TELA,
      MARGEM,
      18,
    )!;
    expect(colado.zoom).toBe(18);
    const longe = { ...CARRO_M, coord: { lat: 10.5, lng: -66.9 } };
    expect(
      enquadrarCaixas([item(longe)], item(TU), TELA, MARGEM, 18)!.zoom,
    ).toBe(ZOOM_MIN);
    expect(
      enquadrarCaixas([item(longe)], item(TU), TELA, MARGEM, 18, 13)!.zoom,
    ).toBe(13);
  });

  it("folha mais alta: menos espaço, zoom menor; sem itens ou sem tela, nada", () => {
    const a = enquadrarCaixas([item(CARRO_M)], item(TU), TELA, MARGEM, 18)!;
    const b = enquadrarCaixas(
      [item(CARRO_M)],
      item(TU),
      TELA,
      { ...MARGEM, base: 560 },
      18,
    )!;
    expect(b.zoom).toBeLessThan(a.zoom);
    expect(enquadrarCaixas([], null, TELA, MARGEM, 18)).toBeNull();
    expect(
      enquadrarCaixas([item(TU)], null, { largura: 0, altura: 0 }, MARGEM, 18),
    ).toBeNull();
  });
});

describe("decidirMovimento", () => {
  const its = [item(TU), item(CARRO_M)];
  const alvo = enquadrarCaixas([item(CARRO_M)], item(TU), TELA, MARGEM, 18)!;
  const base: EntradaDecisao = {
    atual: alvo,
    alvo,
    itens: its,
    tela: TELA,
    margem: MARGEM,
    agora: 100_000,
    memoria: { ...MEMORIA_INICIAL, marco: "" },
    ritmoMs: RITMO_PASSAGEIRA_MS,
    marco: "",
    forcarCorte: false,
    soAfastar: false,
  };

  it("primeiro quadro e volta ao app: corte seco, sem animar", () => {
    expect(decidirMovimento({ ...base, atual: null }).acao).toBe("corte");
    const d = decidirMovimento({ ...base, forcarCorte: true });
    expect(d.acao).toBe("corte");
    expect(d.duracao).toBe(0);
  });

  it("tremor de poucos metros, tudo dentro: nada se mexe", () => {
    const tremeu = {
      ...CARRO_M,
      coord: { lat: CARRO.lat + 0.0001, lng: CARRO.lng },
    };
    const d = decidirMovimento({ ...base, itens: [item(TU), item(tremeu)] });
    expect(d.acao).toBe("nada");
  });

  it("ponto saindo da área livre: afasta na hora (urgente, 500 ms)", () => {
    const fugiu = {
      ...CARRO_M,
      coord: { lat: CARRO.lat - 0.01, lng: CARRO.lng },
    };
    const novoAlvo = enquadrarCaixas(
      [item(fugiu)],
      item(TU),
      TELA,
      MARGEM,
      18,
    )!;
    const d = decidirMovimento({
      ...base,
      alvo: novoAlvo,
      itens: [item(TU), item(fugiu)],
    });
    expect(d.acao).toBe("urgente");
    expect(d.duracao).toBe(500);
    expect(d.vista!.zoom).toBeLessThan(alvo.zoom);
  });

  it("aproximar só com meio nível a ganhar em 2 leituras e fora do ritmo", () => {
    const longe = { ...alvo, zoom: alvo.zoom - 1 };
    // 0,25 de ganho: nada
    const pouco = decidirMovimento({
      ...base,
      atual: { ...alvo, zoom: alvo.zoom - 0.25 },
    });
    expect(pouco.acao).toBe("nada");
    // 1ª leitura com ganho: espera
    const l1 = decidirMovimento({ ...base, atual: longe });
    expect(l1.acao).toBe("nada");
    expect(l1.memoria.aproximar).toBe(1);
    // 2ª leitura, já passou o ritmo: aproxima devagar
    const l2 = decidirMovimento({ ...base, atual: longe, memoria: l1.memoria });
    expect(l2.acao).toBe("suave");
    expect(l2.duracao).toBe(1_200);
    // 2ª leitura, mas mexeu há 3 s: ainda não
    const cedo = decidirMovimento({
      ...base,
      atual: longe,
      memoria: { ...l1.memoria, ultimoEm: base.agora - 3_000 },
    });
    expect(cedo.acao).toBe("nada");
  });

  it("mudança de estado (marco): volta a enquadrar já, mesmo dentro do ritmo", () => {
    const d = decidirMovimento({
      ...base,
      marco: "perto",
      memoria: { ...base.memoria, ultimoEm: base.agora - 1_000 },
    });
    expect(d.acao).toBe("marco");
    expect(d.memoria.marco).toBe("perto");
  });

  it("CH2 (só afasta): nunca aproxima, mas afasta se o carro sair", () => {
    const longe = { ...alvo, zoom: alvo.zoom - 1 };
    const m1 = decidirMovimento({ ...base, atual: longe, soAfastar: true });
    const m2 = decidirMovimento({
      ...base,
      atual: longe,
      soAfastar: true,
      memoria: m1.memoria,
    });
    expect(m2.acao).toBe("nada");
    const fugiu = {
      ...CARRO_M,
      coord: { lat: CARRO.lat - 0.01, lng: CARRO.lng },
    };
    const novoAlvo = enquadrarCaixas(
      [item(fugiu)],
      item(TU),
      TELA,
      MARGEM,
      18,
    )!;
    const d = decidirMovimento({
      ...base,
      soAfastar: true,
      alvo: { ...novoAlvo, zoom: novoAlvo.zoom },
      itens: [item(TU), item(fugiu)],
    });
    expect(d.acao).toBe("urgente");
    expect(d.vista!.zoom).toBeLessThanOrEqual(alvo.zoom);
  });
});

describe("foraDoQuadro, itensDoQuadro e chaveQuadro", () => {
  it("o rótulo cortado na borda conta como fora", () => {
    const v = enquadrarCaixas([item(CARRO_M)], item(TU), TELA, MARGEM, 18)!;
    // o carro empurrado até a borda direita: o ponto cabe, o rótulo não
    const c = paraMundo(v.centro, v.zoom);
    const p = paraMundo(CARRO, v.zoom);
    const deslocado = { ...v, centro: v.centro };
    expect(foraDoQuadro([item(CARRO_M)], deslocado, TELA, MARGEM)).toBe(false);
    const naBorda = {
      ...v,
      centro: {
        lat: v.centro.lat,
        lng:
          v.centro.lng -
          ((TELA.largura / 2 - 20 - (p.x - c.x)) / (256 * 2 ** v.zoom)) * 360,
      },
    };
    expect(foraDoQuadro([item(CARRO_M)], naBorda, TELA, MARGEM)).toBe(true);
  });

  it("separa a âncora e ignora ids sem marcador", () => {
    const r = itensDoQuadro([TU, CARRO_M], ["tu", "c1", "minha"], "tu");
    expect(r.ancora?.coord).toEqual(ESQUINA);
    expect(r.itens).toHaveLength(1);
  });

  it("chave: ruído de centímetros não muda; o carro andar muda", () => {
    const a = chaveQuadro([item(CARRO_M)], item(TU), TELA, MARGEM, "");
    const quase = {
      ...CARRO_M,
      coord: { lat: CARRO.lat + 0.000001, lng: CARRO.lng },
    };
    expect(chaveQuadro([item(quase)], item(TU), TELA, MARGEM, "")).toBe(a);
    const andou = {
      ...CARRO_M,
      coord: { lat: CARRO.lat + 0.0002, lng: CARRO.lng },
    };
    expect(chaveQuadro([item(andou)], item(TU), TELA, MARGEM, "")).not.toBe(a);
  });
});

describe("escala do MapLibre (blocos de 512 px)", () => {
  // projeção do MapLibre, escrita à parte (sem mapaTiles): mundo = 512·2^z
  function projetarMapLibre(c: typeof ESQUINA, v: Vista) {
    const mundo = (q: typeof ESQUINA) => {
      const s = Math.sin((q.lat * Math.PI) / 180);
      const k = 512 * 2 ** v.zoom;
      return {
        x: ((q.lng + 180) / 360) * k,
        y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * k,
      };
    };
    const a = mundo(c);
    const o = mundo(v.centro);
    return { x: a.x - o.x + TELA.largura / 2, y: a.y - o.y + TELA.altura / 2 };
  }
  // P3 no celular: cabeçalho até 123 px, folha de 430 px
  const P3 = { topo: 123, base: 430, esquerda: 0, direita: 0 };
  const meioY = P3.topo + (TELA.altura - P3.topo - P3.base) / 2;

  it("convertida, a vista põe o Tú no meio da área livre e o carro fora da UI", () => {
    const d = DESLOCAMENTO_ZOOM_MAPLIBRE;
    const conta = enquadrarCaixas(
      [item(CARRO_M)],
      item(TU),
      TELA,
      P3,
      16 + d,
      12 + d,
    )!;
    const v = { ...conta, zoom: conta.zoom - d }; // o que vai para o MapLibre
    expect(v.zoom).toBeLessThanOrEqual(16);
    const tu = projetarMapLibre(ESQUINA, v);
    expect(Math.abs(tu.y - meioY)).toBeLessThan(30);
    const c = projetarMapLibre(CARRO, v);
    expect(c.y).toBeGreaterThan(P3.topo);
    expect(c.y).toBeLessThan(TELA.altura - P3.base);
  });

  it("sem converter (o erro de antes): o Tú ia parar atrás do cabeçalho", () => {
    const v = enquadrarCaixas([item(CARRO_M)], item(TU), TELA, P3, 16, 12)!;
    const tu = projetarMapLibre(ESQUINA, v);
    // a cabeça do pino (44 px acima da ponta) fica embaixo do cabeçalho
    expect(tu.y - extensaoMarcador(TU).cima).toBeLessThan(P3.topo);
    // e o meio da área livre fica longe: ~100 px abaixo
    expect(meioY - tu.y).toBeGreaterThan(90);
  });
});
