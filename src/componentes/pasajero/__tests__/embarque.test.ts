import { embarqueAcabou, emEmbarque, podeEnviarEmbarque } from "../embarque";

const T = Date.parse("2026-12-06T12:00:00Z");
const ate = "2026-12-06T12:05:00Z";

describe("embarque da passageira (D-077)", () => {
  it("só perto/chegando/tolerância e antes do embarque_ate do servidor", () => {
    expect(emEmbarque({ estado: "perto", embarque_ate: ate }, T)).toBe(true);
    expect(emEmbarque({ estado: "chegando", embarque_ate: ate }, T)).toBe(true);
    expect(emEmbarque({ estado: "tolerancia", embarque_ate: ate }, T)).toBe(
      true,
    );
    expect(emEmbarque({ estado: "ativo", embarque_ate: ate }, T)).toBe(false);
    expect(
      emEmbarque({ estado: "tolerancia_vencida", embarque_ate: ate }, T),
    ).toBe(false);
    expect(
      emEmbarque({ estado: "perto", embarque_ate: ate }, Date.parse(ate)),
    ).toBe(false);
    expect(emEmbarque({ estado: "perto", embarque_ate: null }, T)).toBe(false);
    expect(emEmbarque({ estado: "perto" }, T)).toBe(false); // servidor velho
    expect(emEmbarque(null, T)).toBe(false);
  });

  it("a cada 3 s (folga de 0,5 s); fim só quando o servidor diz", () => {
    expect(podeEnviarEmbarque(null, T)).toBe(true);
    expect(podeEnviarEmbarque(T, T + 2400)).toBe(false);
    expect(podeEnviarEmbarque(T, T + 2600)).toBe(true);
    expect(embarqueAcabou({ motivo: "fim" })).toBe(true);
    expect(embarqueAcabou({ motivo: "longe_do_pino" })).toBe(false);
    expect(embarqueAcabou({})).toBe(false);
  });
});
