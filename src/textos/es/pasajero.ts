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
};
