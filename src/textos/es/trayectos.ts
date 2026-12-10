// Textos comuns aos trayectos (R12; contrato 12-resultado §3, §5; D-092).
// "trayecto" e "letrero"; nunca "ruta", "recorrido", "unirse", "miembro" nem "afiliarse".
export const trayectos = {
  /** Etiqueta amarela "ZONA INDUSTRIAL ⇄ CENTRO" (CH1, CH1b, C6, folha do link) */
  etiqueta: (pontaA: string, pontaB: string) =>
    `${pontaA} ⇄ ${pontaB}`.toUpperCase(),
  /** "Zona Industrial ⇄ Centro" (topo da P2, texto do compartilhar) */
  nome: (pontaA: string, pontaB: string) => `${pontaA} ⇄ ${pontaB}`,
  /** "Zona Industrial → Centro" (um sentido: folha Seguir, C6 "Trayectos que sigo") */
  sentido: (origem: string, destino: string) => `${origem} → ${destino}`,
  /** "→ CENTRO" (cartão da P1, topo da P2, CH3) */
  destino: (destino: string) => `→ ${destino.toUpperCase()}`,
  /** "Pasa por Av. Bolívar" pequeno, embaixo da etiqueta (CH1, CH1b, C6) */
  pasaPor: (pasaPor: string) => `Pasa por ${pasaPor}`,
  /** "3 carros" / "1 carro" */
  carros: (n: number) => (n === 1 ? "1 carro" : `${n} carros`),
  sinCarros: "Sin carros ahora",

  // Compartir (D-094 item 5): só o id do trayecto no link, nada de quem compartilhou
  compartir: "Compartir",
  compartirEste: "Compartir este trayecto",
  /** Texto do menu de compartilhar do Android: "Sigue Zona Industrial ⇄ Centro en Puesto Ya" + link */
  mensagem: (pontaA: string, pontaB: string, link: string) =>
    `Sigue ${pontaA} ⇄ ${pontaB} en Puesto Ya
${link}`,

  // Link aberto no app (spec P1, "Link do trayecto aberto")
  yaNoEsta: "Este trayecto ya no está en Puesto Ya.",
};
