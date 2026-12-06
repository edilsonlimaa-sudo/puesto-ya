import type { Viagem } from "@/api/tipos";

import {
  desfechoApagar,
  horaCurta,
  linkWhatsApp,
  rotuloViagem,
} from "../conta";

const v = (nome: string | null, esquina: string | null = null): Viagem => ({
  apartado_id: "ap-1",
  aceito_em: "2026-12-06T18:15:00Z",
  fechado_em: null,
  resultado: null,
  esquina_nome: esquina,
  nome,
});

describe("horaCurta (Venezuela, UTC−4)", () => {
  it("tarde, manhã, meio-dia e meia-noite", () => {
    expect(horaCurta("2026-12-06T18:15:00Z")).toBe("2:15 p. m.");
    expect(horaCurta("2026-12-06T11:05:00Z")).toBe("7:05 a. m.");
    expect(horaCurta("2026-12-06T16:00:00Z")).toBe("12:00 p. m.");
    expect(horaCurta("2026-12-07T04:30:00Z")).toBe("12:30 a. m.");
  });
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
