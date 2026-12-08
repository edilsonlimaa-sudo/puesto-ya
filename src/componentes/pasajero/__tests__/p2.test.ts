import type { Resposta } from "@/api/tipos";
import { pasajero } from "@/textos/es/pasajero";
import { metros } from "@/textos/formato";

import {
  avisoGps,
  distanciaM,
  falhaCriarBusca,
  limparReferencia,
  limparRua,
  MAX_RUA,
  MAX_REFERENCIA,
  nomeEsquina,
} from "../p2";

const ESQUINA = { lat: 9.7393, lng: -63.2026 };
/** ~0,001° de latitude ≈ 111 m */
const aNorte = (m: number) => ({
  lat: ESQUINA.lat + m / 111_195,
  lng: ESQUINA.lng,
});

describe("nomeEsquina", () => {
  it("cruzamento: o nome nos dois lados", () => {
    expect(
      nomeEsquina({
        tipo: "cruzamento",
        nome: "Avenida Bella Vista con Avenida Libertador",
      }),
    ).toEqual({
      tela: "Avenida Bella Vista con Avenida Libertador",
      servidor: "Avenida Bella Vista con Avenida Libertador",
      pedeRua: false,
    });
  });
  it('só uma rua: "Cerca de …" na tela, a rua para o chofer', () => {
    expect(nomeEsquina({ tipo: "rua", nome: "Avenida Orinoco" })).toEqual({
      tela: "Cerca de Avenida Orinoco",
      servidor: "Avenida Orinoco",
      pedeRua: false,
    });
  });
  it("sem nome (ou nome vazio): pede a rua a ela (D-088)", () => {
    const esperado = { tela: pasajero.p2.calle, servidor: null, pedeRua: true };
    expect(nomeEsquina({ tipo: "sem_nome", nome: null })).toEqual(esperado);
    expect(nomeEsquina({ tipo: "rua", nome: "  " })).toEqual(esperado);
  });
});

describe("distanciaM", () => {
  it("mede ~450 m para o norte", () => {
    expect(distanciaM(ESQUINA, aNorte(450))).toBeCloseTo(450, -1);
  });
  it("zero no mesmo ponto", () => {
    expect(distanciaM(ESQUINA, ESQUINA)).toBe(0);
  });
});

describe("avisoGps", () => {
  const gps = (m: number, precisaoM: number | null = 10) => ({
    ...aNorte(m),
    precisaoM,
  });

  it("GPS ainda lendo: nada", () => {
    expect(avisoGps("carregando", ESQUINA)).toBeNull();
  });
  it("sem GPS", () => {
    expect(avisoGps(null, ESQUINA)).toEqual({ tipo: "semGps" });
  });
  it("GPS impreciso (> 100 m) vem antes da distância", () => {
    expect(avisoGps(gps(500, 150), ESQUINA)).toEqual({ tipo: "gpsImpreciso" });
    expect(avisoGps(gps(0, 100), ESQUINA)).toBeNull();
  });
  it("pino a mais de 300 m do GPS", () => {
    const a = avisoGps(gps(450), ESQUINA);
    expect(a?.tipo).toBe("pinoLonge");
    if (a?.tipo === "pinoLonge") {
      expect(pasajero.p2.pinoLonge(metros(a.distanciaM))).toBe(
        "Estás a 450 m. Camina hasta la esquina antes de apartar: cuando llegue el carro tendrás solo 1 minuto.",
      );
    }
    expect(avisoGps(gps(250), ESQUINA)).toBeNull();
  });
  it("sem precisão informada: só a distância conta", () => {
    expect(avisoGps(gps(100, null), ESQUINA)).toBeNull();
  });
});

describe("falhaCriarBusca", () => {
  const erro = (e: Partial<Extract<Resposta<unknown>, { ok: false }>>) =>
    ({ ok: false, agora: "", ...e }) as Resposta<unknown>;

  it("ok não é falha", () => {
    expect(
      falhaCriarBusca({ ok: true, agora: "" } as Resposta<unknown>),
    ).toBeNull();
  });
  it("mapeia os erros do criar_busca", () => {
    expect(falhaCriarBusca(erro({ erro: "limite" }))).toBe("limite");
    expect(
      falhaCriarBusca(erro({ erro: "texto_bloqueado", campo: "referencia" })),
    ).toBe("referenciaBloqueada");
    expect(
      falhaCriarBusca(erro({ erro: "texto_bloqueado", campo: "esquina" })),
    ).toBe("ruaBloqueada");
    expect(
      falhaCriarBusca(erro({ erro: "invalido", campo: "referencia" })),
    ).toBe("referenciaLonga");
    expect(falhaCriarBusca(erro({ erro: "estado_mudou" }))).toBe("estadoMudou");
    expect(falhaCriarBusca(erro({ erro: "invalido", campo: "posicao" }))).toBe(
      "erro",
    );
  });
});

describe("limparReferencia", () => {
  it("vazia vira null", () => {
    expect(limparReferencia("   ")).toBeNull();
  });
  it("junta espaços e corta em 40", () => {
    expect(limparReferencia("  frente a   la farmacia ")).toBe(
      "frente a la farmacia",
    );
    expect(limparReferencia("x".repeat(50))).toHaveLength(MAX_REFERENCIA);
  });
});

describe("limparRua (D-088)", () => {
  it("vazia vira null: [Esperar aquí] fica desligado", () => {
    expect(limparRua("  ")).toBeNull();
  });
  it("junta espaços e corta em 40", () => {
    expect(limparRua("  Calle   3  ")).toBe("Calle 3");
    expect(limparRua("x".repeat(60))).toHaveLength(MAX_RUA);
  });
});
