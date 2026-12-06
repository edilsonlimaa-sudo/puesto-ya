// Textos do chofer: CH1–CH3 e avisos A* (spec §2, §3.1).
// Dono: trilha Chofer. Preenchido tela a tela, copiado da spec.
export const chofer = {
  dejarDeRodar: "Dejar de rodar", // R6: nunca "Parar"

  // CH1 · ¿Qué dice tu letrero? (spec CH1)
  ch1: {
    titulo: "¿Qué dice tu letrero?",
    pontaA: "Una punta (ej.: Zona Industrial)",
    pontaB: "La otra punta (ej.: Centro)",
    sentido: "¿Hacia dónde vas ahora?",
    // botões do sentido enquanto a ponta está vazia (começo dos campos acima)
    sentidoVazio: { a: "Una punta", b: "La otra punta" },
    livres: "Puestos libres",
    menos: "Un puesto libre menos",
    mais: "Un puesto libre más",
    cambiar: "Cambiar",
    salir: "Salir a rodar",
    saliendo: "Saliendo…",
    iguais: "Escribe dos puntas distintas.",
    bloqueado: "Ese letrero no se puede usar. Escríbelo como está en tu carro.",
    longa: "Muy largo. Escríbelo corto, como en el letrero.",
    zeroLivres: "Con 0 puestos libres no te llegan pedidos.",
    perdimosSenal:
      "Dejamos de mostrarte porque perdimos tu señal por mucho rato.",
    semSinal: "Sin señal. Puedes salir cuando vuelva.",
    // PROVISÓRIO: aguarda o fundador (permissão dada e GPS sem leitura; a spec não tem frase)
    semPosicao:
      "No pudimos leer tu ubicación. Revisa que el GPS esté prendido.",
  },

  // CH3 · Rodando (spec CH3)
  ch3: {
    volviste: "Volviste. Sigues rodando.",
    libres: (n: number) => (n === 1 ? "1 puesto libre" : `${n} puestos libres`),
    toca: "Toca cuando alguien se monte o se baje",
    cambiarA: (ponta: string) => `Cambiar a ${ponta}`,
    tu: "Tú",
    libre: "Libre",
    ocupado: "Ocupado",
    // o nome entra com o cartão do apartado (PY-117): "Apartado · María"
    apartado: "Apartado",
    lleno: "Lleno",
    // Deshacer do toque no assento (arq §9.6); frases das ações da notificação fixa
    montouUno: "Se montó uno",
    baixouUno: "Se bajó uno",
    deshacer: "Deshacer",
    semSinal: "Sin señal. No te llegan pedidos nuevos.",
  },
};
