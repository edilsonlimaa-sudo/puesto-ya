import AsyncStorage from "@react-native-async-storage/async-storage";

import type { AlvoBusca } from "@/api/tipos";

import { gravarLoDeSiempre, lerLoDeSiempre } from "../loDeSiempre";
import {
  apagarSeguidos,
  conferirFusoes,
  deixarDeSeguir,
  lerSeguidos,
  seguirTrayecto,
} from "../trayectosSeguidos";

jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- mock oficial do pacote
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
const mockEventos: { tipo: string; dados?: unknown }[] = [];
jest.mock("@/servicos/eventos", () => ({
  registrarEvento: async (tipo: string, dados?: unknown) => {
    mockEventos.push({ tipo, dados });
  },
}));

const ID = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const alvo = (n: number, sentido: "a" | "b" = "b"): AlvoBusca => ({
  trayecto_id: ID(n),
  sentido,
  ponta_origem: sentido === "b" ? `A${n}` : `B${n}`,
  ponta_destino: sentido === "b" ? `B${n}` : `A${n}`,
  pasa_por: null,
});

beforeEach(async () => {
  await AsyncStorage.clear();
  mockEventos.length = 0;
});

describe("trayectos_seguidos no AsyncStorage", () => {
  it("segue até 5, sem duplicar; só +1/−1 sem id no evento", async () => {
    for (let i = 1; i <= 5; i++)
      expect(await seguirTrayecto(alvo(i))).toBe("ok");
    expect(await seguirTrayecto(alvo(1))).toBe("ja_segue");
    expect(await seguirTrayecto(alvo(6))).toBe("limite");
    expect(await lerSeguidos()).toHaveLength(5);
    expect(mockEventos).toHaveLength(5);
    expect(mockEventos[0]).toEqual({
      tipo: "seguir_alterado",
      dados: { delta: 1 },
    });

    expect(await deixarDeSeguir(alvo(1))).toBe(true);
    expect(await deixarDeSeguir(alvo(1))).toBe(false);
    expect(mockEventos.at(-1)).toEqual({
      tipo: "seguir_alterado",
      dados: { delta: -1 },
    });
    expect(mockEventos).toHaveLength(6);
    expect(JSON.stringify(mockEventos)).not.toContain(ID(1));
  });

  it("Cerrar sesión apaga a lista", async () => {
    await seguirTrayecto(alvo(1));
    await apagarSeguidos();
    expect(await lerSeguidos()).toEqual([]);
  });
});

describe("conferência diária de fusão", () => {
  const agora = Date.parse("2026-12-10T12:00:00Z");

  it("troca seguido e Lo de siempre pelo canônico; oculto sai; marca o dia", async () => {
    await seguirTrayecto(alvo(1));
    await seguirTrayecto(alvo(2));
    await gravarLoDeSiempre([
      {
        ...alvo(1),
        lat: 9.7,
        lng: -63.2,
        esquina_nome: null,
        referencia: null,
      },
    ]);
    const consultados: string[] = [];
    const r = await conferirFusoes({
      agoraMs: agora,
      consultar: async (id) => {
        consultados.push(id);
        if (id === ID(2)) return "indisponivel";
        return {
          id: ID(9),
          ponta_a: "A9",
          ponta_b: "B9",
          pasa_por: null,
          unido_a: ID(9),
          invertido: true,
        };
      },
    });
    expect(consultados).toEqual([ID(1), ID(2)]);
    expect(r).toEqual({ conferiu: true, mudou: true, removidos: 1 });
    const seg = await lerSeguidos();
    expect(seg.map((x) => [x.trayecto_id, x.sentido, x.ponta_destino])).toEqual(
      [[ID(9), "a", "A9"]],
    );
    expect((await lerLoDeSiempre())[0].trayecto_id).toBe(ID(9));

    // no mesmo dia não confere de novo
    const outra = await conferirFusoes({
      agoraMs: agora + 60_000,
      consultar: async () => {
        throw new Error("não devia consultar");
      },
    });
    expect(outra.conferiu).toBe(false);
  });

  it("falha de rede não marca o dia (confere na próxima abertura)", async () => {
    await seguirTrayecto(alvo(1));
    const r = await conferirFusoes({
      agoraMs: agora,
      consultar: async () => undefined,
    });
    expect(r).toEqual({ conferiu: true, mudou: false, removidos: 0 });
    let chamou = false;
    await conferirFusoes({
      agoraMs: agora + 60_000,
      consultar: async () => {
        chamou = true;
        return undefined;
      },
    });
    expect(chamou).toBe(true);
  });
});
