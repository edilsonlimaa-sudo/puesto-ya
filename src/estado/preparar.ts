// Regras puras da C5 (spec C5; D-035, D-037, D-041, D-044). A tela só desenha.

export type Papel = "chofer" | "passageiro";

/** Leitura normalizada da permissão de localização (servicos/permissoes.ts). */
export type PermLocalizacao =
  "naoPerguntada" | "precisa" | "aproximada" | "negada";
export type PermAvisos = "naoPerguntada" | "concedida" | "negada";
/** true = otimização ligada (ruim); false = desligada; null = não dá para checar. */
export type OtimizacaoBateria = boolean | null;

export type EstadoPasso =
  | "pendente" // botão amarelo
  | "feito" // ✓ e frase em cinza
  | "negado" // "Abrir ajustes" + "Puesto Ya necesita esto para funcionar."
  | "aproximada"; // só chofer: "Elige «Ubicación precisa»…" + [Cambiar]

export function passoLocalizacao(
  p: PermLocalizacao,
  papel: Papel,
): EstadoPasso {
  switch (p) {
    case "precisa":
      return "feito";
    case "aproximada":
      // O passageiro ajusta o pino à mão na P2; o chofer precisa da precisa.
      return papel === "chofer" ? "aproximada" : "feito";
    case "negada":
      return "negado";
    default:
      return "pendente";
  }
}

export function passoAvisos(p: PermAvisos): EstadoPasso {
  if (p === "concedida") return "feito";
  if (p === "negada") return "negado";
  return "pendente";
}

export type Fabricante = "xiaomi" | "tecno" | "infinix" | "outro";

/** Marcas que escondem o ajuste de bateria do Android (spec C5). */
export function fabricante(nome: string | null | undefined): Fabricante {
  const n = (nome ?? "").toLowerCase();
  if (/xiaomi|redmi|poco/.test(n)) return "xiaomi";
  if (n.includes("tecno")) return "tecno";
  if (n.includes("infinix")) return "infinix";
  return "outro";
}

/**
 * Bateria: checa `isBatteryOptimizationEnabled`. Onde não dá para checar, ou nas
 * marcas com ajuste próprio (a checagem do Android não vê o deles), vale "Ya lo hice".
 */
export function passoBateria(
  otimizacao: OtimizacaoBateria,
  marca: Fabricante,
  yaLoHice: boolean,
): EstadoPasso {
  if (mostraYaLoHice(otimizacao, marca)) return yaLoHice ? "feito" : "pendente";
  return otimizacao ? "pendente" : "feito";
}

/** Mostra "Ya lo hice": marca com ajuste próprio ou aparelho que não deixa checar. */
export function mostraYaLoHice(
  otimizacao: OtimizacaoBateria,
  marca: Fabricante,
): boolean {
  return otimizacao === null || marca !== "outro";
}

/** Os 3 passos essenciais do chofer (a voz não é). */
export function choferPronto(passos: {
  localizacao: EstadoPasso;
  avisos: EstadoPasso;
  bateria: EstadoPasso;
}): boolean {
  return (
    passos.localizacao === "feito" &&
    passos.avisos === "feito" &&
    passos.bateria === "feito"
  );
}

/** Resultado do evento `permissao` (spec §6). */
export function resultadoPermissao(
  p: PermLocalizacao | PermAvisos,
): "concedida" | "aproximada" | "negada" | "pulada" {
  if (p === "precisa" || p === "concedida") return "concedida";
  if (p === "aproximada") return "aproximada";
  if (p === "negada") return "negada";
  return "pulada";
}
