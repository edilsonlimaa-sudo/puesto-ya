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
    enEsquina: (esquina: string) => `en ${esquina}`,
    quitar: "Quitar",
    volver: "Volver",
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

  // P3 · Carros que vienen hacia ti (spec P3; D-036, D-050, D-053, D-055, D-058)
  p3: {
    cambiar: "Cambiar",
    titulo: (n: number) =>
      n === 1 ? "1 carro viene hacia ti" : `${n} carros vienen hacia ti`,
    apoio: "El chofer te confirma si pasa por tu esquina.",
    cuantos: "¿Cuántos?",
    puestos: (n: number) => (n === 1 ? "1 puesto" : `${n} puestos`),
    apartar: "Apartar",
    vazia: "Ahora no viene ningún carro de Puesto Ya hacia tu esquina.",
    vaziaApoio:
      "Todavía somos pocos: si ves un por puesto, móntate como siempre.",
    seActualiza: "La lista se actualiza sola.",
    cambiarDestino: "Cambiar destino",
    /** "Actualizado hace 40 s" (dados com mais de 20 s) */
    actualizado: (s: number) =>
      s < 60
        ? `Actualizado hace ${s} s`
        : `Actualizado hace ${Math.floor(s / 60)} min`,
    semSinal: "Sin señal. La lista puede estar vieja.",
    indisponivel: "Ese carro ya no está disponible. Mira los otros.",
    muitoPerto: "Este carro ya está llegando.",
    semAvisos: "Sin avisos no sabrás cuándo llega el carro.",
    activarAvisos: "Activar avisos",
    apartarIgual: "Apartar igual",
    limite:
      "Hiciste varios pedidos seguidos. Espera un rato para apartar otra vez.",
    /** Os 7 motivos do cartão cinza (D-036, D-055). Outro motivo: o cartão só some. */
    motivo: {
      trocou_sentido: "Cambió de sentido",
      sem_sinal: "Perdimos su señal",
      lotou: "Se llenó",
      ja_passou: "Ya pasó tu esquina",
      outro_pedido: "Está atendiendo otro pedido",
      deixou_de_rodar: "Dejó de rodar",
      chegando: "Ya está llegando",
    },
  },

  // P4 · Preguntando a José (spec P4; D-028, D-029, D-053, D-058)
  p4: {
    titulo: (nome: string) => `Preguntando a ${nome} si pasa por tu esquina`,
    apoio: (nome: string) => `${nome} va manejando, ya te responde.`,
    cancelar: "Cancelar",
    dialogoTitulo: "¿Cancelar el pedido?",
    siCancelar: "Sí, cancelar",
    seguirEsperando: "Seguir esperando",
    semSinal: (nome: string) =>
      `Sin señal. Te avisamos apenas ${nome} responda.`,
    motivo: {
      noPasa: (nome: string) => `${nome} no pasa por tu esquina.`,
      noRespondio: (nome: string) => `${nome} no respondió.`,
      semPuestos: (nome: string) => `${nome} ya no tiene puesto libre.`,
      dejoDeRodar: (nome: string) => `${nome} dejó de rodar.`,
    },
    viene: (carro: string, distancia: string) =>
      `${carro} viene a ${distancia}`,
    loApartamos: "¿Lo apartamos?",
    siApartar: "Sí, apartar",
    verLista: "Ver la lista",
    /** sem o nome (não deveria faltar): o texto fica impessoal */
    oChofer: "El chofer",
  },

  // P5 · Tu puesto está apartado (spec P5; D-021, D-022, D-024, D-027, D-048, D-049)
  p5: {
    dijoQueSi: (nome: string) =>
      `¡${nome} dijo que sí! Tu puesto está apartado.`,
    longe: (nome: string, d: string) => `${nome} está a ${d}`,
    perto: (nome: string, d: string) => `${nome} se acerca · ${d}`,
    apoioEspera:
      "Espéralo en la esquina, mirando la calle. El aviso puede llegar tarde.",
    llegando: (nome: string) =>
      `${nome} está llegando. Párate en la esquina: tienes 1 minuto.`,
    acabou: "Se acabó tu minuto. Si ves el carro, sácale la mano.",
    semSinalChofer: (nome: string, d: string) =>
      `Sin señal de ${nome} · última vez a ${d}`,
    semSinalChoferSemDistancia: (nome: string) => `Sin señal de ${nome}`,
    semSinalPasajera: "Sin señal. Los datos de tu carro están guardados.",
    barra: (nome: string, d: string) => `${nome}, a ${d}`,
    barraSemDistancia: (nome: string) => nome,
    tu: "Tú",
    miraPlaca: "Antes de subir, mira la placa:",
    apartaste: (n: number) => `Apartaste ${n} puestos`,
    cancelarPuesto: "Cancelar puesto",
    yaMeSubi: "Ya me subí",
    porQueCancelas: "¿Por qué cancelas?",
    yaNoLoNecesito: "Ya no lo necesito",
    noLlego: (nome: string) => `${nome} no llegó`,
    volver: "Volver",
    compartir: "Compartir",
    reportar: "Reportar",
    compartirMiViaje: "Compartir mi viaje",
    /** Compartir mi viaje (spec P5, D-020): hora do Sí, sem link nem posição. */
    textoCompartir: (a: {
      carro: string;
      placa: string | null;
      nome: string;
      origem: string;
      destino: string;
      hora: string;
      esquina: string | null;
    }) =>
      `Voy en un ${a.carro}${a.placa ? `, placa ${a.placa}` : ""}, chofer ${a.nome}, ` +
      `letrero ${a.origem} → ${a.destino}. Lo aparté a las ${a.hora}` +
      `${a.esquina ? ` en ${a.esquina}` : ""} con Puesto Ya.`,
    // fins
    buenViaje: "¡Buen viaje!",
    marcoQueSubiste: (nome: string) => `${nome} marcó que te subiste.`,
    noMeHeSubido: "No me he subido",
    listo: "Listo",
    cancelado: "Listo, cancelamos tu puesto.",
    noEstabas: (nome: string) =>
      `${nome} marcó que no estabas. Se liberó el puesto.`,
    noPuedePasar: (nome: string) =>
      `${nome} no va a poder pasar. Busca otro carro.`,
    dejoDeRodar: (nome: string) => `${nome} dejó de rodar. Busca otro carro.`,
    vencido: (nome: string) =>
      `Tu puesto con ${nome} ya no está apartado. Busca otro carro.`,
    reporteRecibido: "Recibimos tu reporte. Lo revisamos nosotros.",
    buscarOtro: "Buscar otro carro",
    oChofer: "El chofer",
  },
};
