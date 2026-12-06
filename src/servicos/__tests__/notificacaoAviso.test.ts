import type { EnvelopeAviso, TipoAviso } from "@/api/tipos";

import {
  avisoDoPayload,
  notificacaoDe,
  respostaDaAcao,
  semAvenida,
} from "../notificacaoAviso";

const env = (
  tipo: TipoAviso,
  dados: Record<string, unknown> = {},
): EnvelopeAviso => ({
  aviso_id: "av-1",
  tipo,
  entidade_id: "ent-1",
  seq: 1,
  vence_em: "2026-12-05T12:00:30Z",
  enviado_em: "2026-12-05T12:00:00Z",
  dados,
});

const TODOS: TipoAviso[] = [
  "A2",
  "A3",
  "A4",
  "A5",
  "A6",
  "A7",
  "A8",
  "A9",
  "A10",
  "A11",
  "B1",
  "B3a",
  "B3b",
  "B4",
  "B5",
  "B6",
  "B7",
  "B8",
  "B9",
  "B10",
];

describe("notificação do aviso (spec §3)", () => {
  it("A2: título, texto, ações, voz sem Av. e recibo", () => {
    const n = notificacaoDe(
      env("A2", {
        esquina_nome: "Av. Orinoco con Av. Juncal",
        referencia: "Frente a la farmacia",
        cuantos: 1,
        distancia_m: 612,
      }),
    );
    expect(n).toEqual({
      canal: "pedido",
      titulo: "¿Pasas por Av. Orinoco con Av. Juncal?",
      corpo: "Frente a la farmacia · 1 persona, a 600 m",
      categoria: "pedido",
      voz: "¿Pasas por Orinoco con Juncal, frente a la farmacia? Una persona, a 600 metros.",
      recibo: "pedido",
      tirarAntes: false,
    });
  });

  it("A2 sem referência e sem nome de esquina", () => {
    const n = notificacaoDe(
      env("A2", { esquina_nome: null, cuantos: 2, distancia_m: 300 }),
    );
    expect(n.titulo).toBe("¿Pasas por aquí?");
    expect(n.corpo).toBe("2 personas, a 300 m");
    expect(n.voz).toBe(
      "¿Pasas por la esquina que te marcamos en el mapa? Dos personas, a 300 metros.",
    );
  });

  it("A3/A4 tiram o A2 e repostam sem som; B5 no canal llegando com recibo", () => {
    expect(notificacaoDe(env("A3"))).toMatchObject({
      canal: "rodando",
      tirarAntes: true,
    });
    expect(notificacaoDe(env("A4")).titulo).toBe("Cancelaron el pedido.");
    expect(notificacaoDe(env("B5", { nome_chofer: "José" }))).toEqual({
      canal: "llegando",
      titulo: "José está llegando. Párate en la esquina: tienes 1 minuto.",
      recibo: "chegada",
      tirarAntes: false,
    });
  });

  it("textos com nome; B3a/B3b com o apoio certo", () => {
    expect(notificacaoDe(env("A5", { nome: "María" })).voz).toBe(
      "María canceló. Ese puesto quedó libre.",
    );
    expect(notificacaoDe(env("B1", { nome_chofer: "José" })).titulo).toBe(
      "¡José dijo que sí! Tu puesto está apartado.",
    );
    expect(
      notificacaoDe(env("B3a", { nome_chofer: "José", tem_proximo: true })),
    ).toMatchObject({
      titulo: "José no pasa por tu esquina.",
      corpo: "Hay otro carro cerca. Toca para verlo.",
    });
    expect(
      notificacaoDe(env("B3b", { nome_chofer: "José", tem_proximo: false })),
    ).toMatchObject({
      titulo: "José no respondió.",
      corpo: "Toca para ver la lista.",
    });
    expect(
      notificacaoDe(env("B4", { nome_chofer: "José", distancia_m: 395 }))
        .titulo,
    ).toBe("José se acerca · 400 m");
  });

  it("todo tipo vira notificação; só A2 tem ações; voz só onde a spec manda", () => {
    for (const tipo of TODOS) {
      const n = notificacaoDe(
        env(tipo, { nome: "María", nome_chofer: "José", distancia_m: 150 }),
      );
      expect(n.titulo.length).toBeGreaterThan(0);
      expect(n.categoria === "pedido").toBe(tipo === "A2");
      expect(!!n.voz).toBe(["A2", "A5", "A6", "A7", "A8"].includes(tipo));
    }
  });

  it("sem Av. na voz", () => {
    expect(semAvenida("Av. Orinoco con Av. Juncal")).toBe("Orinoco con Juncal");
    expect(semAvenida("Calle 5 con Avs. Bolívar")).toBe("Calle 5 con Bolívar");
    expect(semAvenida("Avenida Raúl Leoni")).toBe("Avenida Raúl Leoni");
  });

  it("acha o envelope em qualquer formato do expo-notifications", () => {
    const e = env("A2");
    const s = JSON.stringify(e);
    expect(avisoDoPayload({ data: { aviso: s } })).toEqual(e);
    expect(
      avisoDoPayload({ notification: { data: { aviso: s, from: "x" } } }),
    ).toEqual(e);
    expect(
      avisoDoPayload({ data: { dataString: JSON.stringify({ aviso: s }) } }),
    ).toEqual(e);
    expect(avisoDoPayload({ data: { outra: 1 } })).toBeNull();
    expect(avisoDoPayload({ data: { aviso: "{quebrado" } })).toBeNull();
    expect(avisoDoPayload(null)).toBeNull();
  });

  it("ação da notificação vira resposta ao pedido", () => {
    const dados = { tipo: "A2", entidade_id: "ped-1" };
    expect(respostaDaAcao("si", dados)).toEqual({
      pedido: "ped-1",
      resposta: "si",
    });
    expect(respostaDaAcao("no", dados)).toEqual({
      pedido: "ped-1",
      resposta: "no",
    });
    expect(
      respostaDaAcao("expo.modules.notifications.actions.DEFAULT", dados),
    ).toBeNull();
    expect(respostaDaAcao("si", { tipo: "B1", entidade_id: "x" })).toBeNull();
    expect(respostaDaAcao("si", null)).toBeNull();
  });
});
