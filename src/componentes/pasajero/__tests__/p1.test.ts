import type { TrayectoRodando } from "@/api/tipos";
import { pasajero } from "@/textos/es/pasajero";
import { trayectos } from "@/textos/es/trayectos";

import {
  estadoGrade,
  filtrarTrayectos,
  limparTexto,
  MAX_TEXTO,
  type EntradaGrade,
} from "../p1";

const AQUI = { lat: 9.7393, lng: -63.2026, precisaoM: 10 };
const base: EntradaGrade = {
  posicao: AQUI,
  online: true,
  trayectos: undefined,
  falha: null,
};

function tr(
  destino: string,
  carros: number,
  origem = "Zona Industrial",
  pasa_por: string | null = null,
): TrayectoRodando {
  return {
    trayecto_id: `00000000-0000-0000-0000-${String(carros).padStart(12, "0")}`,
    sentido: "b",
    ponta_origem: origem,
    ponta_destino: destino,
    pasa_por,
    carros,
  };
}

describe("estadoGrade (P1)", () => {
  it("carrega enquanto o GPS lê ou a grade não chegou", () => {
    expect(estadoGrade({ ...base, posicao: "carregando" }).tipo).toBe(
      "carregando",
    );
    expect(estadoGrade(base).tipo).toBe("carregando");
  });

  it("sem posição → pede a localização", () => {
    expect(estadoGrade({ ...base, posicao: null }).tipo).toBe("semLocalizacao");
  });

  it("sem internet ganha de tudo, mesmo com grade velha", () => {
    expect(
      estadoGrade({ ...base, online: false, trayectos: [tr("Centro", 3)] })
        .tipo,
    ).toBe("semSinal");
  });

  it("falha sem grade anterior: sem sinal ou erro do servidor", () => {
    expect(estadoGrade({ ...base, falha: "semSinal" }).tipo).toBe("semSinal");
    expect(estadoGrade({ ...base, falha: "erro" }).tipo).toBe("erro");
  });

  it("falha numa atualização mantém a grade que já estava", () => {
    const e = estadoGrade({
      ...base,
      falha: "semSinal",
      trayectos: [tr("UDO", 5)],
    });
    expect(e).toEqual({ tipo: "comCarros", trayectos: [tr("UDO", 5)] });
  });

  it("lista vazia → grade vazia (D-050)", () => {
    expect(estadoGrade({ ...base, trayectos: [] }).tipo).toBe("vazia");
  });

  it("nunca mostra trayecto com 0 carros", () => {
    const e = estadoGrade({
      ...base,
      trayectos: [tr("Centro", 2), tr("Vazia", 0)],
    });
    expect(
      e.tipo === "comCarros" && e.trayectos.map((x) => x.ponta_destino),
    ).toEqual(["Centro"]);
  });
});

describe("limparTexto", () => {
  it("tira e junta espaços", () => {
    expect(limparTexto("  zona   industrial ")).toBe("zona industrial");
    expect(limparTexto("   ")).toBe("");
  });
  it(`corta em ${MAX_TEXTO}`, () => {
    expect(limparTexto("x".repeat(40))).toHaveLength(MAX_TEXTO);
  });
});

describe("filtrarTrayectos (só no celular, D-091)", () => {
  const lista = [
    tr("Centro", 3, "Zona Industrial", "Av. Bolívar, Hospital"),
    tr("Los Guaritos", 2, "Centro"),
    tr("UDO", 1, "Tipuro"),
  ];
  it("vazio devolve todos", () => {
    expect(filtrarTrayectos(lista, "  ")).toHaveLength(3);
  });
  it("pedaço de palavra, sem acento nem caixa, nas pontas e no Pasa por", () => {
    expect(filtrarTrayectos(lista, "hosp").map((x) => x.carros)).toEqual([3]);
    expect(filtrarTrayectos(lista, "BOLIVAR").map((x) => x.carros)).toEqual([
      3,
    ]);
    expect(filtrarTrayectos(lista, "centro").map((x) => x.carros)).toEqual([
      3, 2,
    ]);
    expect(filtrarTrayectos(lista, "Juanico")).toEqual([]);
  });
});

describe("textos da P1 (R12)", () => {
  it("título, subtítulo e campo do contrato", () => {
    expect(pasajero.p1.titulo).toBe("¿Cuál te sirve?");
    expect(pasajero.p1.subtitulo).toBe(
      "Trayectos con carros cerca de ti ahora.",
    );
    expect(pasajero.p1.placeholder).toBe("Filtra: Centro, UDO, Hospital…");
  });
  it("cartão: → CENTRO, desde … · pasa por …, N carros", () => {
    expect(trayectos.destino("Centro")).toBe("→ CENTRO");
    expect(pasajero.p1.desde("Zona Industrial", "Av. Bolívar")).toBe(
      "desde Zona Industrial · pasa por Av. Bolívar",
    );
    expect(pasajero.p1.desde("Zona Industrial", null)).toBe(
      "desde Zona Industrial",
    );
    expect(trayectos.carros(1)).toBe("1 carro");
    expect(trayectos.carros(3)).toBe("3 carros");
  });
  it("filtro vazio e o botão dos N trayectos", () => {
    expect(pasajero.p1.filtroVazio("Hospital")).toBe(
      "Ningún carro cerca dice «Hospital». Pregunta en la parada cuál letrero te sirve.",
    );
    expect(pasajero.p1.verLosN(2, "Centro")).toBe(
      "Ver los 2 trayectos que van a Centro",
    );
  });
  it("topo da P2", () => {
    expect(pasajero.p2.topoUm("Zona Industrial", "Centro")).toBe(
      "· Zona Industrial ⇄ Centro",
    );
    expect(pasajero.p2.topoVarios(3)).toBe("· 3 trayectos");
  });
});
