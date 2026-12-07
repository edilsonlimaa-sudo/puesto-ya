import type { EnvelopeAviso, TipoAviso } from "@/api/tipos";

import {
  avisoDoPayload,
  notificacaoDe,
  acaoDaNotificacao,
  CATEGORIAS,
  dadosDaNotificacao,
  idsVencidos,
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
  "B11",
];

describe("notificação do aviso (spec §3)", () => {
  it("B11 [Aquí estoy] (D-077): canal llegando, carro e placa no corpo", () => {
    expect(
      notificacaoDe(
        env("B11", {
          nome_chofer: "José",
          modelo: "Corsa",
          cor: "gris",
          placa: "AB123CD",
        }),
      ),
    ).toEqual({
      canal: "llegando",
      titulo: "José está aquí",
      corpo: "Corsa gris · AB 123 CD",
      tirarAntes: false,
    });
    expect(notificacaoDe(env("B11", {})).corpo).toBeUndefined();
  });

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
      voz: "¿Pasas por Orinoco con Juncal, frente a la farmacia? Una persona, a seiscientos metros.",
      recibo: "pedido",
      tirarAntes: false,
    });
  });

  it("A2 com o contador dela (PY-315, D-083); a voz não lê", () => {
    const com = notificacaoDe(
      env("A2", {
        esquina_nome: "Av. Orinoco con Av. Juncal",
        referencia: "Frente a la farmacia",
        cuantos: 1,
        distancia_m: 600,
        viagens: 12,
        cuenta_nueva: false,
      }),
    );
    expect(com.corpo).toBe(
      "Frente a la farmacia · 1 persona, a 600 m · 12 viajes en Puesto Ya",
    );
    expect(com.voz).not.toContain("viajes");
    const nova = notificacaoDe(
      env("A2", {
        esquina_nome: null,
        cuantos: 1,
        distancia_m: 600,
        viagens: null,
        cuenta_nueva: true,
      }),
    );
    expect(nova.corpo).toBe("1 persona, a 600 m · Cuenta nueva");
  });

  it("A2 sem referência e sem nome de esquina", () => {
    const n = notificacaoDe(
      env("A2", { esquina_nome: null, cuantos: 2, distancia_m: 300 }),
    );
    expect(n.titulo).toBe("¿Pasas por aquí?");
    expect(n.corpo).toBe("2 personas, a 300 m");
    expect(n.voz).toBe(
      "¿Pasas por la esquina que te marcamos en el mapa? Dos personas, a trescientos metros.",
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
      const cat = {
        A2: "pedido",
        A7: "tolerancia",
        A9: "sigues",
        A10: "vencido",
      } as Record<string, string>;
      expect(n.categoria).toBe(cat[tipo]);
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

  it("botões das notificações viram a ação certa no servidor", () => {
    const a = (tipo: string, acao: string, extra = {}) =>
      acaoDaNotificacao(acao, { tipo, entidade_id: "e-1", ...extra });
    expect(a("A2", "si")).toEqual({
      tipo: "responder_pedido",
      pedido: "e-1",
      resposta: "si",
    });
    expect(a("A2", "no")).toEqual({
      tipo: "responder_pedido",
      pedido: "e-1",
      resposta: "no",
    });
    expect(a("A7", "esperar")).toEqual({ tipo: "esperar", apartado: "e-1" });
    expect(a("A7", "nao_estava")).toEqual({
      tipo: "acao_apartado",
      apartado: "e-1",
      acao: "nao_estava",
    });
    expect(a("A10", "si")).toEqual({
      tipo: "acao_apartado",
      apartado: "e-1",
      acao: "vencido_si",
    });
    expect(a("A10", "no")).toEqual({
      tipo: "acao_apartado",
      apartado: "e-1",
      acao: "vencido_no",
    });
    expect(a("A9", "si", { motivo: "parado" })).toEqual({
      tipo: "sigues",
      motivo: "parado",
    });
    expect(a("A9", "dejar", { motivo: "silencios" })).toEqual({
      tipo: "deixar_de_rodar",
      motivo: "silencios",
    });
    expect(a("A2", "expo.modules.notifications.actions.DEFAULT")).toBeNull();
    expect(a("B1", "si")).toBeNull();
    expect(a("A10", "nao_estava")).toBeNull();
    expect(acaoDaNotificacao("si", null)).toBeNull();
  });

  it("toda categoria usada tem botões registrados, com os textos da spec", () => {
    const ids = CATEGORIAS.map((c) => c.id).sort();
    expect(ids).toEqual([
      "pedido",
      "rodando",
      "sigues",
      "tolerancia",
      "vencido",
    ]);
    const tol = CATEGORIAS.find((c) => c.id === "tolerancia")!;
    expect(tol.acoes.map((x) => x.titulo)).toEqual([
      "Espero un poco más",
      "No estaba",
    ]);
  });

  it("dados da notificação e as vencidas", () => {
    const d = dadosDaNotificacao(env("A9", { motivo: "parado" }));
    expect(d).toEqual({
      tipo: "A9",
      entidade_id: "ent-1",
      aviso_id: "av-1",
      vence_em: "2026-12-05T12:00:30Z",
      motivo: "parado",
    });
    const agora = Date.parse("2026-12-05T12:00:31Z");
    expect(
      idsVencidos(
        [
          { identifier: "velha", data: { vence_em: "2026-12-05T12:00:30Z" } },
          { identifier: "valida", data: { vence_em: "2026-12-05T12:05:00Z" } },
          { identifier: "fixa", data: {} },
        ],
        agora,
      ),
    ).toEqual(["velha"]);
  });
});
