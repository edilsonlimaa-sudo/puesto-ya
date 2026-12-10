// Textos do passageiro: P1–P5 e avisos B* (spec §2, §3.2).
// Dono: trilha Passageiro. Preenchido tela a tela, copiado da spec.
export const pasajero = {
  pago: "Le pagas al chofer como siempre.", // R4: o único texto sobre dinheiro

  // P1 · ¿Cuál te sirve? (spec P1; D-050, D-090, D-091, D-093, D-094, D-095)
  // A passageira nunca digita destino: o campo só filtra o que está rodando (D-091).
  // "→ CENTRO", "3 carros", "Sin carros ahora" e a etiqueta estão em t.trayectos.
  p1: {
    titulo: "¿Cuál te sirve?",
    subtitulo: "Trayectos con carros cerca de ti ahora.",
    placeholder: "Filtra: Centro, UDO, Hospital…",
    conta: "Mi cuenta",
    tusTrayectos: "Tus trayectos",
    rodandoCerca: "Rodando cerca",
    /** "desde Zona Industrial · pasa por Av. Bolívar" (sem "Pasa por": só "desde …") */
    desde: (origem: string, pasaPor: string | null) =>
      pasaPor ? `desde ${origem} · pasa por ${pasaPor}` : `desde ${origem}`,
    /** "Lo de siempre": a esquina guardada embaixo */
    enEsquina: (esquina: string) => `en ${esquina}`,
    quitar: "Quitar",
    volver: "Volver",
    /** com o filtro, 2 ou 3 trayectos para a mesma ponta (D-094 item 4) */
    verLosN: (n: number, destino: string) =>
      `Ver los ${n} trayectos que van a ${destino}`,
    filtroVazio: (texto: string) =>
      `Ningún carro cerca dice «${texto}». Pregunta en la parada cuál letrero te sirve.`,
    limparFiltro: "Borrar",
    rodape: "¿No sabes cuál letrero te sirve? Pregunta en la parada.",
    vazia:
      "Ahora no hay carros de Puesto Ya cerca de ti. Todavía somos pocos: si ves un por puesto, móntate como siempre.",
    semLocalizacao:
      "Activa tu ubicación para ver los trayectos con carros cerca de ti.",
    activarUbicacion: "Activar ubicación",
    reintentar: "Reintentar",
    seguir: "Seguir",
  },

  // Folha Seguir (spec P1; D-093, D-094, D-095): na v1 seguir é só favorito local,
  // sem aviso, sem permissão de notificação e sem interruptor.
  seguir: {
    /** o link não leva sentido: a folha pergunta antes do [Seguir] */
    haciaDonde: "¿Hacia dónde vas?",
    apoio:
      "Lo ponemos arriba en «Tus trayectos» para que lo encuentres rápido.",
    seguir: "Seguir",
    listo: "Listo. Lo verás arriba en «Tus trayectos».",
    yaSigues: "Ya sigues este trayecto.",
    dejarDeSeguir: "Dejar de seguir",
    limite: "Ya sigues 5 trayectos. Deja de seguir uno para seguir este.",
    verMisTrayectos: "Ver mis trayectos",
    // o link "Compartir este trayecto" está em t.trayectos.compartirEste
  },

  // P2 · ¿En qué esquina esperas? (spec P2; D-051, D-058)
  p2: {
    cambiar: "Cambiar",
    // topo (D-094): "→ CENTRO" em amarelo + "· Zona Industrial ⇄ Centro" ou "· 3 trayectos"
    topoUm: (pontaA: string, pontaB: string) => `· ${pontaA} ⇄ ${pontaB}`,
    topoVarios: (n: number) => `· ${n} trayectos`,
    pergunta: "¿En qué esquina esperas?",
    apoio: "Mueve el mapa hasta donde pasa el carro.",
    esperoAqui: "Espero aquí",
    tu: "Tú",
    buscandoGps: "Buscando dónde estás…",
    cercaDe: (rua: string) => `Cerca de ${rua}`,
    // só para buscas antigas sem nome (D-088: agora ela escreve a rua)
    semNome: "Punto marcado en el mapa",
    // D-088: sem rua com nome no mapa, ela escreve a rua (vai ao chofer)
    calle: "¿En qué calle estás?",
    callePlaceholder: "Ej.: Calle 3, Los Girasoles",
    calleApoio:
      "Aquí el mapa no tiene el nombre de la calle. El chofer verá lo que escribas.",
    calleBloqueada: "Ese nombre no se puede usar.",
    referencia: "Referencia",
    opcional: "(opcional)",
    referenciaPlaceholder: "Ej.: frente a la farmacia",
    referenciaApoio: "El chofer la escucha con el pedido.",
    esperarAqui: "Esperar aquí",
    gpsImpreciso:
      "Tu ubicación no es exacta. Revisa que el pin esté en tu esquina.",
    pinoLonge: (distancia: string) =>
      `Estás a ${distancia}. Camina hasta la esquina antes de apartar: el chofer te busca ahí.`,
    semGps: "No encontramos tu ubicación. Mueve el mapa hasta tu esquina.",
    activarUbicacion: "Activar ubicación",
    referenciaBloqueada: "Esa referencia no se puede usar.",
    mapaFalhou: "No pudimos cargar el mapa. Revisa tus datos.",
    reintentar: "Reintentar",
    limite:
      "Ya buscaste varias veces seguidas. Espera un momento y vuelve a intentar.",
  },

  // P3 · Carros para CENTRO (spec P3; D-036, D-050, D-053, D-055, D-058, D-075)
  p3: {
    cambiar: "Cambiar",
    titulo: (ponta: string) => `Carros para ${ponta.toUpperCase()}`,
    rodando: (n: number) =>
      n === 1 ? "1 rodando cerca de ti." : `${n} rodando cerca de ti.`,
    apoio: "El chofer te confirma si pasa por tu esquina.",
    /** Rótulo de direção do cartão (D-075) */
    direcao: {
      vem: "Viene hacia ti",
      outra: "Va en otra dirección",
      parado: "Está parado",
    },
    /** Cartão a menos de 150 m: sem [Apartar] (D-075) */
    llegando: "Está llegando. Si lo ves, sácale la mano.",
    outros: "Por ahora van en otra dirección",
    /** Faixa quando um carro passa a vir (sem push) */
    vindo: "¡Un carro viene hacia ti!",
    vindoCarro: (carro: string, distancia: string) => `${carro}, ${distancia}`,
    cuantos: "¿Cuántos?",
    puestos: (n: number) => (n === 1 ? "1 puesto" : `${n} puestos`),
    apartar: "Apartar",
    // Lista vazia viva (D-075): pulso + revisado há N s
    buscando: (ponta: string) => `Buscando carros para ${ponta}…`,
    vazia:
      "Nadie con ese letrero está rodando cerca ahora. Apenas salga uno, aparece aquí.",
    vaziaApoio: "Si ves un por puesto, móntate como siempre.",
    revisado: (s: number) =>
      s < 5
        ? "Revisado ahora mismo"
        : s < 60
          ? `Revisado hace ${s} s`
          : `Revisado hace ${Math.floor(s / 60)} min`,
    cambiarDestino: "Cambiar destino",
    /** "Actualizado hace 40 s" (dados com mais de 20 s) */
    actualizado: (s: number) =>
      s < 60
        ? `Actualizado hace ${s} s`
        : `Actualizado hace ${Math.floor(s / 60)} min`,
    semSinal: "Sin señal. La lista puede estar vieja.",
    indisponivel: "Ese carro ya no está disponible. Mira los otros.",
    muitoPerto: "Este carro ya está llegando. Si lo ves, sácale la mano.",
    semAvisos: "Sin avisos no sabrás cuándo llega el carro.",
    activarAvisos: "Activar avisos",
    apartarIgual: "Apartar igual",
    limite:
      "Hiciste varios pedidos seguidos. Espera un rato para apartar otra vez.",
    /** Os 5 motivos do cartão cinza (D-055, D-075). Outro motivo: o cartão só some. */
    motivo: {
      trocou_sentido: "Cambió de sentido",
      sem_sinal: "Perdimos su señal",
      lotou: "Se llenó",
      outro_pedido: "Está atendiendo otro pedido",
      deixou_de_rodar: "Dejó de rodar",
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

  // P5 · Tu puesto está apartado (spec P5; D-021, D-022, D-024, D-027, D-048, D-049, D-075)
  p5: {
    dijoQueSi: (nome: string) =>
      `¡${nome} dijo que sí! Tu puesto está apartado.`,
    longe: (nome: string, d: string) => `${nome} está a ${d}`,
    perto: (nome: string, d: string) => `${nome} se acerca · ${d}`,
    apoioEspera:
      "Espéralo en la esquina, mirando la calle. El aviso puede llegar tarde.",
    /** Carro a mais de 1 km (D-075): não é táxi, não diz "ya viene" (D-038) */
    apoioLonge: (nome: string) =>
      `${nome} dijo que pasa por tu esquina. Espera en un lugar seguro y sal a la esquina cuando se acerque.`,
    // "José no se ha acercado" (D-048, D-075): sem falta, ela decide
    semAproximacao: (nome: string) => `${nome} no se ha acercado.`,
    semAproximacaoApoio: "Puedes buscar otro carro. No cuenta como falta.",
    seguirEsperando: "Seguir esperando",
    // embarque (D-077): só com a P5 aberta, a ≤ 150 m da esquina, só para este chofer
    compartindo: (nome: string) => `${nome} ve dónde estás para encontrarte`,
    dejarDeCompartir: "Dejar de compartir",
    naoCompartindo: (nome: string) => `${nome} no ve dónde estás.`,
    volverACompartir: "Volver a compartir",
    // [Llegué] do chofer (D-089): sem relógio
    llegando: (nome: string) => `${nome} llegó`,
    semSinalChofer: (nome: string, d: string) =>
      `Sin señal de ${nome} · última vez a ${d}`,
    semSinalChoferSemDistancia: (nome: string) => `Sin señal de ${nome}`,
    semSinalPasajera: "Sin señal. Los datos de tu carro están guardados.",
    barra: (nome: string, d: string) => `${nome}, a ${d}`,
    barraSemDistancia: (nome: string) => nome,
    tu: "Tú",
    /** Folha de duas alturas e mapa que enquadra (D-086) */
    verMas: "Ver más",
    verMenos: "Ver menos",
    centrarMapa: "Centrar el mapa",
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
    /** Compartir mi viaje (spec P5, D-020, D-082): hora do Sí e código, sem link nem posição. */
    textoCompartir: (a: {
      carro: string;
      placa: string | null;
      nome: string;
      origem: string;
      destino: string;
      hora: string;
      esquina: string | null;
      /** "PY-4821" (PY-315); servidor velho: ausente */
      codigo?: string | null;
    }) =>
      `Voy en un ${a.carro}${a.placa ? `, placa ${a.placa}` : ""}, chofer ${a.nome}, ` +
      `letrero ${a.origem} → ${a.destino}. Lo aparté a las ${a.hora}` +
      `${a.esquina ? ` en ${a.esquina}` : ""} con Puesto Ya.` +
      (a.codigo ? ` Viaje ${a.codigo}.` : ""),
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
    // D-089: o chofer foi embora depois do Llegué sem marcar nada
    siguio: (nome: string) => `${nome} siguió su camino.`,
    reporteRecibido: "Recibimos tu reporte. Lo revisamos nosotros.",
    buscarOtro: "Buscar otro carro",
    oChofer: "El chofer",
  },
};
