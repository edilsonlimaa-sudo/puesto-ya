import type { RespostaPing } from "@/api/tipos";

import type { Leitura } from "../localizacao";
import { acaoDaNotificacao, botoesFixa, CATEGORIAS } from "../notificacaoAviso";
import {
  deveEnviar,
  fixaRodando,
  infoDaSessao,
  type InfoRodando,
  sessaoAcabou,
  ultimaDoLote,
} from "../rodandoLogica";

const leitura = (ts: string, lat = 9.7): Leitura => ({
  lat,
  lng: -63.18,
  velKmh: 20,
  precisaoM: 10,
  ts,
  simulado: false,
});

const info = (p: Partial<InfoRodando> = {}): InfoRodando => ({
  origem: "Zona Industrial",
  destino: "Centro",
  livres: 2,
  ultimoEnvioMs: 1_000_000,
  intervaloS: 10,
  ...p,
});

type Dist = RespostaPing["distancias"][number];
const dist = (p: Partial<Dist>): Dist => ({
  apartado_id: "ap-1",
  nome: "María",
  distancia_m: 600,
  estado: "ativo",
  ...p,
});

describe("chofer rodando (PY-020, PY-066)", () => {
  it("pontas pelo sentido, como no servidor", () => {
    const s = { ponta_a: "Centro", ponta_b: "Zona Industrial", livres: 3 };
    expect(infoDaSessao({ ...s, sentido: "a" })).toMatchObject({
      origem: "Zona Industrial",
      destino: "Centro",
      livres: 3,
      ultimoEnvioMs: null,
      intervaloS: 10,
    });
    expect(
      infoDaSessao({ ...s, sentido: "b" }, info({ intervaloS: 20 })),
    ).toMatchObject({
      origem: "Centro",
      destino: "Zona Industrial",
      ultimoEnvioMs: 1_000_000,
      intervaloS: 20,
    });
  });

  it("do lote vai só a leitura mais nova", () => {
    const lote = [
      leitura("2026-12-05T12:00:10Z", 1),
      leitura("2026-12-05T12:00:30Z", 3),
      leitura("2026-12-05T12:00:20Z", 2),
    ];
    expect(ultimaDoLote(lote)?.lat).toBe(3);
    expect(ultimaDoLote([])).toBeNull();
  });

  it("envia quando dá o proximo_intervalo (com 2 s de folga para o GPS de 10 s)", () => {
    expect(deveEnviar(info({ ultimoEnvioMs: null }), 0)).toBe(true);
    expect(deveEnviar(info(), 1_000_000 + 7_000)).toBe(false);
    expect(deveEnviar(info(), 1_000_000 + 8_500)).toBe(true);
    expect(deveEnviar(info({ intervaloS: 20 }), 1_000_000 + 10_100)).toBe(
      false,
    );
    expect(deveEnviar(info({ intervaloS: 20 }), 1_000_000 + 19_000)).toBe(true);
  });

  it("fora para o serviço", () => {
    expect(sessaoAcabou({ sessao_estado: "fora" })).toBe(true);
    expect(sessaoAcabou({ sessao_estado: "rodando" })).toBe(false);
  });

  it("fixa: texto da spec e singular", () => {
    expect(fixaRodando(info())).toEqual({
      titulo: "Rodando · Zona Industrial → Centro · 2 libres",
      categoria: "rodando",
    });
    expect(fixaRodando(info({ livres: 1 })).titulo).toBe(
      "Rodando · Zona Industrial → Centro · 1 libre",
    );
    expect(fixaRodando(info({ livres: 0 })).titulo).toBe(
      "Rodando · Zona Industrial → Centro · 0 libres",
    );
  });

  it("fixa: na esquina de um apartado (Llegué ou ≤ 250 m), [Se montó María] fecha esse apartado (D-054, D-089)", () => {
    const f = fixaRodando(info(), [
      dist({ apartado_id: "longe", estado: "perto", distancia_m: 300 }),
      dist({
        apartado_id: "ana",
        nome: "Ana",
        estado: "perto",
        distancia_m: 120,
      }),
      dist({ apartado_id: "maria", estado: "chegou", distancia_m: 80 }),
    ]);
    expect(f).toMatchObject({
      categoria: "rodando_llegando",
      apartadoChegando: { id: "maria", nome: "María" },
    });
    expect(botoesFixa("María").map((b) => b.titulo)).toEqual([
      "Se montó María",
      "Se bajó uno",
      "Dejar de rodar",
    ]);
    expect(
      fixaRodando(info(), [dist({ estado: "perto", distancia_m: 300 })])
        .categoria,
    ).toBe("rodando");
  });

  it("botões da fixa: assentos sem abrir o app; Dejar de rodar abre a CH3", () => {
    const fixa = CATEGORIAS.find((c) => c.id === "rodando")!;
    expect(fixa.acoes.map((a) => [a.titulo, !!a.abreApp])).toEqual([
      ["Se montó uno", false],
      ["Se bajó uno", false],
      ["Dejar de rodar", true],
    ]);
    const d = { tipo: "A1", entidade_id: "rodando", apartado_id: "maria" };
    expect(acaoDaNotificacao("montou", d)).toEqual({
      tipo: "assentos",
      mov: "montou",
    });
    expect(acaoDaNotificacao("baixou", d)).toEqual({
      tipo: "assentos",
      mov: "baixou",
    });
    expect(acaoDaNotificacao("subiu", d)).toEqual({
      tipo: "acao_apartado",
      apartado: "maria",
      acao: "subiu",
    });
    expect(acaoDaNotificacao("dejar", d)).toEqual({ tipo: "abrir_deixar" });
    expect(
      acaoDaNotificacao("subiu", { tipo: "A1", entidade_id: "rodando" }),
    ).toBeNull();
  });
});
