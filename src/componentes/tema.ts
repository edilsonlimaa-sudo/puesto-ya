// Tokens do kit visual v4 (telas/versao-4/_fonte/base.css).
// Fontes: o kit usa Red Hat Display/Text; até elas entrarem, a do sistema.
export const cor = {
  amarelo: "#FFCB05", // tudo que é do chofer
  preto: "#16181D",
  azul: "#0B4FD6", // ação do passageiro
  azulClaro: "#E8EFFD",
  vermelho: "#C8202B",
  verde: "#1F8A4C",
  branco: "#FFFFFF",
  cinza700: "#3A3F47",
  cinza500: "#6B7079", // texto secundário
  cinza300: "#C9CDD2",
  cinza200: "#E4E6E9", // linhas
  cinza100: "#F2F3F4", // fundo de campo / botão secundário
  // modo escuro (chofer)
  noite: "#16181D",
  noite2: "#22252C",
  noite3: "#30343D",
  noiteLinha: "#5A606B", // contorno de botão no fundo escuro ([No estaba])
  noiteTexto2: "#A2A8B1",
  // faixas
  faixaAviso: "#FFF3C4",
  faixaErro: "#FBE3E4",
};

export const raio = { sm: 12, md: 20, lg: 28, pill: 999 };
export const espaco = {
  s1: 4,
  s2: 8,
  s3: 12,
  s4: 16,
  s5: 20,
  s6: 24,
  s8: 32,
  margem: 24,
};

export const texto = {
  h1: { fontSize: 40, lineHeight: 43, fontWeight: "700", letterSpacing: -1.4 },
  h2: { fontSize: 26, lineHeight: 30, fontWeight: "700", letterSpacing: -0.65 },
  h3: { fontSize: 20, lineHeight: 25, fontWeight: "700" },
  lead: { fontSize: 18, lineHeight: 25 },
  corpo: { fontSize: 16, lineHeight: 22 },
  pequeno: { fontSize: 14, lineHeight: 19, fontWeight: "500" },
} as const;
