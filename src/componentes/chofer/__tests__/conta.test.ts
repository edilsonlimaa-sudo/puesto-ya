import type { Viagem } from "@/api/tipos";

import { desfechoApagar, linkWhatsApp, rotuloViagem } from "../conta";

const v = (nome: string | null, esquina: string | null = null): Viagem => ({
  apartado_id: "ap-1",
  // hora local do teste, como no celular (horaCurta de formato.ts)
  aceito_em: new Date(2026, 11, 6, 14, 15).toISOString(),
  fechado_em: null,
  resultado: null,
  esquina_nome: esquina,
  nome,
  modelo: null,
  cor: null,
  placa: null,
});

describe("rotuloViagem", () => {
  it("nome + hora", () => {
    expect(rotuloViagem(v("María"))).toBe("María · 2:15 p. m.");
  });
  it("sem nome: a esquina; sem nada: só a hora", () => {
    expect(rotuloViagem(v(null, "Av. Bolívar"))).toBe(
      "Av. Bolívar · 2:15 p. m.",
    );
    expect(rotuloViagem(v(null))).toBe("2:15 p. m.");
  });
});

describe("linkWhatsApp", () => {
  it("só os dígitos do contato", () => {
    expect(linkWhatsApp("+58 414-555 0000")).toBe("https://wa.me/584145550000");
  });
  it("sem contato: null", () => {
    expect(linkWhatsApp("")).toBeNull();
    expect(linkWhatsApp(undefined)).toBeNull();
  });
});

describe("desfechoApagar", () => {
  const agora = "2026-12-06T10:00:00Z";
  it("ok → apagada; rodando → pendente; resto → erro", () => {
    expect(desfechoApagar({ ok: true, agora })).toBe("apagada");
    expect(desfechoApagar({ ok: false, agora, erro: "rodando" })).toBe(
      "pendente",
    );
    expect(desfechoApagar({ ok: false, agora, erro: "estado_mudou" })).toBe(
      "erro",
    );
  });
});
