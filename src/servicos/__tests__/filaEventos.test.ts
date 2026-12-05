import type { EventoCliente } from "@/api/tipos";

import {
  adicionar,
  criarFila,
  type DepsFila,
  FILA_LOTE,
  FILA_MAX,
  FILA_VALIDADE_MS,
  type ItemFila,
  paraEnvio,
  podar,
} from "../filaEventos";

const T0 = Date.parse("2026-12-05T12:00:00Z");
const item = (n: number, ts = T0): ItemFila => ({
  id: `i${n}`,
  tipo: "cadastro_passo",
  ts_cliente: new Date(ts).toISOString(),
  dados: { n },
});

describe("buffer puro", () => {
  it("guarda só os 200 mais novos", () => {
    let fila: ItemFila[] = [];
    for (let n = 0; n < FILA_MAX + 5; n++) fila = adicionar(fila, item(n), T0);
    expect(fila).toHaveLength(FILA_MAX);
    expect(fila[0].id).toBe("i5");
    expect(fila.at(-1)?.id).toBe(`i${FILA_MAX + 4}`);
  });

  it("descarta os com mais de 24 h e os de data ilegível", () => {
    const velho = item(1, T0 - FILA_VALIDADE_MS - 1);
    const limite = item(2, T0 - FILA_VALIDADE_MS);
    const ruim = { ...item(3), ts_cliente: "ontem" };
    expect(podar([velho, limite, ruim, item(4)], T0).map((i) => i.id)).toEqual([
      "i2",
      "i4",
    ]);
  });

  it("o id não vai ao servidor", () => {
    expect(paraEnvio([item(1)])[0]).not.toHaveProperty("id");
  });
});

class SemSinal extends Error {}
class LoteRuim extends Error {}

function montar(over: Partial<DepsFila> = {}) {
  let guardada: ItemFila[] = [];
  const enviados: EventoCliente[][] = [];
  let online = true;
  let seq = 0;
  const deps: DepsFila = {
    ler: async () => guardada,
    gravar: async (f) => {
      guardada = f;
    },
    enviar: async (lote) => {
      if (!online) throw new SemSinal();
      enviados.push(lote);
    },
    podeEnviar: async () => true,
    classificarFalha: (e) => (e instanceof LoteRuim ? "descartar" : "manter"),
    agora: () => T0,
    novoId: () => `id${seq++}`,
    ...over,
  };
  const fila = criarFila(deps);
  return {
    fila,
    enviados,
    guardada: () => guardada,
    offline: (v: boolean) => {
      online = !v;
    },
  };
}

const evento = (n: number): EventoCliente => ({
  tipo: "permissao",
  ts_cliente: new Date(T0).toISOString(),
  dados: { n },
});

describe("fila com envio", () => {
  it("modo avião: guarda e manda quando a rede volta", async () => {
    const f = montar();
    f.offline(true);
    await f.fila.registrar(evento(1));
    await f.fila.registrar(evento(2));
    await f.fila.enviar();
    expect(f.enviados).toHaveLength(0);
    expect(f.guardada()).toHaveLength(2);

    f.offline(false);
    await f.fila.enviar();
    expect(f.enviados).toHaveLength(1);
    expect(f.enviados[0].map((e) => e.dados?.n)).toEqual([1, 2]);
    expect(f.guardada()).toHaveLength(0);
  });

  it("manda em lotes de 50", async () => {
    const f = montar();
    for (let n = 0; n < 120; n++) await f.fila.registrar(evento(n));
    await f.fila.enviar();
    expect(f.enviados.map((l) => l.length)).toEqual([FILA_LOTE, FILA_LOTE, 20]);
    expect(f.guardada()).toHaveLength(0);
  });

  it("sem sessão (ou app no fundo): não tenta", async () => {
    const enviar = jest.fn();
    const f = montar({ podeEnviar: async () => false, enviar });
    await f.fila.registrar(evento(1));
    await f.fila.enviar();
    expect(enviar).not.toHaveBeenCalled();
    expect(f.guardada()).toHaveLength(1);
  });

  it("lote que o servidor nunca aceita sai da fila", async () => {
    const f = montar({
      enviar: async () => {
        throw new LoteRuim();
      },
    });
    await f.fila.registrar(evento(1));
    await f.fila.enviar();
    expect(f.guardada()).toHaveLength(0);
  });

  it("evento registrado durante o envio não se perde", async () => {
    let soltar: () => void = () => {};
    const enviados: number[] = [];
    let primeiro = true;
    const f = montar({
      enviar: async (lote) => {
        if (primeiro) {
          primeiro = false;
          await new Promise<void>((r) => (soltar = r));
        }
        enviados.push(...lote.map((e) => e.dados?.n as number));
      },
    });
    await f.fila.registrar(evento(1));
    const envio = f.fila.enviar();
    await new Promise((r) => setTimeout(r, 0));
    await f.fila.registrar(evento(2));
    void f.fila.enviar();
    soltar();
    await envio;
    expect(enviados).toEqual([1, 2]);
    expect(f.guardada()).toHaveLength(0);
  });
});
