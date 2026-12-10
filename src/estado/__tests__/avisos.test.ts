import type { EnvelopeAviso } from "@/api/tipos";

import {
  CAIXA_MAX,
  CAIXA_VAZIA,
  type CaixaAvisos,
  caixaDeTexto,
  criarRecebedor,
  GUARDA_MS,
  lerEnvelope,
  lerEnvelopePush,
  podarCaixa,
  receber,
} from "../avisos";

const T0 = Date.parse("2026-12-05T12:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

function env(p: Partial<EnvelopeAviso> = {}): EnvelopeAviso {
  return {
    aviso_id: "av-1",
    tipo: "A2",
    entidade_id: "ped-1",
    seq: 1,
    vence_em: iso(T0 + 20_000),
    enviado_em: iso(T0),
    dados: {},
    ...p,
  };
}

describe("avisos (PY-111)", () => {
  it("A2 atrasado depois do A3 mostra o A3, sem rodar efeito", () => {
    const a3 = env({
      aviso_id: "av-3",
      tipo: "A3",
      seq: 2,
      enviado_em: iso(T0 + 1000),
    });
    const a2 = env({ aviso_id: "av-2", tipo: "A2", seq: 1 });
    const r1 = receber(CAIXA_VAZIA, a3, "realtime", T0 + 1500);
    expect(r1.decisao).toMatchObject({
      acao: "mostrar",
      maisNovo: true,
      rodarEfeitos: true,
    });
    const r2 = receber(r1.caixa, a2, "push", T0 + 2000);
    expect(r2.decisao.acao).toBe("mostrar");
    expect(r2.decisao.aviso?.tipo).toBe("A3");
    expect(r2.decisao.maisNovo).toBe(false);
    expect(r2.decisao.rodarEfeitos).toBe(false);
  });

  it("a voz não repete: o mesmo aviso pelo Realtime e pelo push roda efeito uma vez", () => {
    const a2 = env();
    const r1 = receber(CAIXA_VAZIA, a2, "realtime", T0 + 100);
    const r2 = receber(r1.caixa, a2, "push", T0 + 300);
    expect(r1.decisao.rodarEfeitos).toBe(true);
    expect(r2.decisao).toMatchObject({
      acao: "mostrar",
      rodarEfeitos: false,
      maisNovo: true,
    });
  });

  it("A2 repostado pelo servidor (novo aviso_id) fala de novo", () => {
    const r1 = receber(CAIXA_VAZIA, env(), "push", T0 + 100);
    const repost = env({
      aviso_id: "av-1b",
      enviado_em: iso(T0 + 10_000),
      dados: { repost: true },
    });
    const r2 = receber(r1.caixa, repost, "push", T0 + 10_100);
    expect(r2.decisao.rodarEfeitos).toBe(true);
    expect(r2.decisao.aviso?.aviso_id).toBe("av-1b");
  });

  it("mais novo vencido cancela a notificação e não roda efeito", () => {
    const r = receber(CAIXA_VAZIA, env(), "push", T0 + 25_000);
    expect(r.decisao).toMatchObject({
      acao: "cancelar",
      aviso: null,
      rodarEfeitos: false,
    });
    expect(r.caixa.efeitos).toEqual({});
  });

  it("aviso antigo chegando depois que o mais novo venceu também cancela", () => {
    const a3 = env({
      aviso_id: "av-3",
      tipo: "A3",
      seq: 2,
      vence_em: iso(T0 + 5000),
    });
    const r1 = receber(CAIXA_VAZIA, a3, "realtime", T0 + 1000);
    const r2 = receber(r1.caixa, env(), "push", T0 + 6000);
    expect(r2.decisao.acao).toBe("cancelar");
  });

  it("entidades diferentes não se misturam", () => {
    const r1 = receber(CAIXA_VAZIA, env({ seq: 5 }), "realtime", T0);
    const r2 = receber(
      r1.caixa,
      env({ aviso_id: "b", entidade_id: "ap-9", tipo: "B5", seq: 1 }),
      "push",
      T0,
    );
    expect(r2.decisao.rodarEfeitos).toBe(true);
    expect(Object.keys(r2.caixa.porEntidade).sort()).toEqual(["ap-9", "ped-1"]);
  });

  it("poda: vencidos há mais de 1 h saem; teto de 200", () => {
    const velho = env({
      entidade_id: "velho",
      vence_em: iso(T0 - GUARDA_MS - 1),
    });
    const c: CaixaAvisos = {
      porEntidade: { velho },
      efeitos: { x: T0 - GUARDA_MS - 1, y: T0 },
    };
    expect(podarCaixa(c, T0)).toEqual({ porEntidade: {}, efeitos: { y: T0 } });
    const muitos: CaixaAvisos = { porEntidade: {}, efeitos: {} };
    for (let i = 0; i < 250; i++) {
      muitos.porEntidade[`e${i}`] = env({
        entidade_id: `e${i}`,
        enviado_em: iso(T0 + i),
      });
    }
    const p = podarCaixa(muitos, T0);
    expect(Object.keys(p.porEntidade)).toHaveLength(CAIXA_MAX);
    expect(p.porEntidade.e249).toBeDefined();
    expect(p.porEntidade.e0).toBeUndefined();
  });

  it("envelope inválido é recusado; push vem em string", () => {
    expect(lerEnvelope(env())).toEqual(env());
    expect(lerEnvelope({ ...env(), tipo: "A1" })).toBeNull();
    expect(lerEnvelope({ ...env(), tipo: "X9" })).toBeNull();
    expect(lerEnvelope({ ...env(), tipo: "B2" })).toBeNull(); // saiu (D-052)
    expect(lerEnvelope({ ...env(), tipo: "B3" })).toBeNull();
    expect(lerEnvelope({ ...env(), tipo: "B12" })).toBeNull();
    // A6, A7 e B11 saíram com a D-089
    for (const tipo of ["A6", "A7", "B11"])
      expect(lerEnvelope({ ...env(), tipo })).toBeNull();
    for (const tipo of ["B3a", "B3b", "A11", "B10", "B5", "B1"]) {
      expect(lerEnvelope({ ...env(), tipo })?.tipo).toBe(tipo);
    }
    expect(lerEnvelope({ ...env(), seq: "3" })).toBeNull();
    expect(lerEnvelope({ ...env(), vence_em: "ontem" })).toBeNull();
    expect(lerEnvelope(null)).toBeNull();
    expect(lerEnvelope({ ...env(), dados: [1] })?.dados).toEqual({});
    expect(lerEnvelopePush({ aviso: JSON.stringify(env()) })).toEqual(env());
    expect(lerEnvelopePush({ aviso: "{quebrado" })).toBeNull();
    expect(lerEnvelopePush({})).toBeNull();
  });

  it("caixa gravada com lixo vira vazia; entradas ruins saem", () => {
    expect(caixaDeTexto(null)).toEqual(CAIXA_VAZIA);
    expect(caixaDeTexto("{oi")).toEqual(CAIXA_VAZIA);
    const bom = env();
    expect(
      caixaDeTexto(
        JSON.stringify({
          porEntidade: { "ped-1": bom, errado: bom, ruim: { tipo: "A2" } },
          efeitos: { a: 1, b: "x" },
        }),
      ),
    ).toEqual({ porEntidade: { "ped-1": bom }, efeitos: { a: 1 } });
  });

  it("recebedor grava em fila: duas chegadas juntas rodam efeito uma vez", async () => {
    let gravado = CAIXA_VAZIA;
    const receberAviso = criarRecebedor({
      ler: async () => gravado,
      gravar: async (c) => {
        await new Promise((r) => setTimeout(r, 5));
        gravado = c;
      },
    });
    const [d1, d2] = await Promise.all([
      receberAviso(env(), "realtime", T0 + 100),
      receberAviso(env(), "push", T0 + 120),
    ]);
    expect([d1.rodarEfeitos, d2.rodarEfeitos]).toEqual([true, false]);
    expect(gravado.efeitos["av-1"]).toBe(T0 + 100);
  });
});
