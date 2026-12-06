import type { SessaoEstado } from "@/api/tipos";

import { decidirReabertura } from "../rodarLogica";

const rodando = { estado: "rodando" } as SessaoEstado;
const fora = { estado: "fora" } as SessaoEstado;
const base = { aqui: false, nesteJs: false, voltouAFrente: false };

describe("decidirReabertura", () => {
  it("app reaberto com a sessão rodando: religa com Volviste", () => {
    expect(decidirReabertura({ ...base, sessao: rodando, aqui: true })).toEqual(
      {
        acao: "ligar",
        volviste: true,
      },
    );
  });

  it("logo depois do Salir a rodar: nada", () => {
    expect(
      decidirReabertura({
        ...base,
        sessao: rodando,
        aqui: true,
        nesteJs: true,
      }),
    ).toEqual({ acao: "nada", volviste: false });
  });

  it("voltou à frente: religa sem faixa", () => {
    expect(
      decidirReabertura({
        sessao: rodando,
        aqui: true,
        nesteJs: true,
        voltouAFrente: true,
      }),
    ).toEqual({ acao: "ligar", volviste: false });
  });

  it("fora no servidor com o envio gravado aqui: desliga", () => {
    expect(
      decidirReabertura({ ...base, sessao: fora, aqui: true, nesteJs: true }),
    ).toEqual({ acao: "desligar", volviste: false });
  });

  it("fora e nada aqui: nada", () => {
    expect(decidirReabertura({ ...base, sessao: fora })).toEqual({
      acao: "nada",
      volviste: false,
    });
    expect(decidirReabertura({ ...base, sessao: null })).toEqual({
      acao: "nada",
      volviste: false,
    });
  });
});
