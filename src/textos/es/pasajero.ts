// Textos do passageiro: P1–P5 e avisos B* (spec §2, §3.2).
// Dono: trilha Passageiro. Preenchido tela a tela, copiado da spec.
export const pasajero = {
  pago: "Le pagas al chofer como siempre.", // R4: o único texto sobre dinheiro

  // P1 · ¿Para dónde vas? (spec P1; D-050)
  p1: {
    titulo: "¿Para dónde vas?",
    placeholder: "Escribe lo que dice el letrero",
    conta: "Mi cuenta",
    loDeSiempre: "¿Lo de siempre?",
    rodandoAhora: "Rodando ahora",
    carros: (n: number) => (n === 1 ? "1 carro" : `${n} carros`),
    rodape: "¿No sabes cuál letrero te sirve? Pregunta en la parada.",
    vazia:
      "Ahora no hay carros de Puesto Ya cerca de ti. Todavía somos pocos: si ves un por puesto, móntate como siempre.",
    semLocalizacao:
      "Activa tu ubicación para ver qué letreros están rodando cerca.",
    activarUbicacion: "Activar ubicación",
    semSugestao: "Nadie ha usado ese letrero hace poco. Puedes buscarlo igual.",
    buscar: (texto: string) => `Buscar "${texto}"`,
    reintentar: "Reintentar",
  },

  // P2 · ¿En qué esquina esperas? (spec P2; D-051, D-058)
  p2: {
    cambiar: "Cambiar",
    pergunta: "¿En qué esquina esperas?",
    apoio: "Mueve el mapa hasta donde pasa el carro.",
    esperoAqui: "Espero aquí",
    tu: "Tú",
    buscandoGps: "Buscando dónde estás…",
    cercaDe: (rua: string) => `Cerca de ${rua}`,
    semNome: "Esquina sin nombre en el mapa",
    referencia: "Referencia",
    opcional: "(opcional)",
    referenciaPlaceholder: "Ej.: frente a la farmacia",
    referenciaApoio: "El chofer la escucha con el pedido.",
    esperarAqui: "Esperar aquí",
    gpsImpreciso:
      "Tu ubicación no es exacta. Revisa que el pin esté en tu esquina.",
    pinoLonge: (distancia: string) =>
      `Estás a ${distancia}. Camina hasta la esquina antes de apartar: cuando llegue el carro tendrás solo 1 minuto.`,
    semGps: "No encontramos tu ubicación. Mueve el mapa hasta tu esquina.",
    activarUbicacion: "Activar ubicación",
    referenciaBloqueada: "Esa referencia no se puede usar.",
    mapaFalhou: "No pudimos cargar el mapa. Revisa tus datos.",
    reintentar: "Reintentar",
    limite:
      "Ya buscaste varias veces seguidas. Espera un momento y vuelve a intentar.",
  },
};
