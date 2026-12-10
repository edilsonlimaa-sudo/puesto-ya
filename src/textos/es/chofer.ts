// Textos do chofer: CH1–CH3 e avisos A* (spec §2, §3.1).
// Dono: trilha Chofer. Preenchido tela a tela, copiado da spec.
export const chofer = {
  dejarDeRodar: "Dejar de rodar", // R6: nunca "Parar"

  // CH1 · ¿Por dónde vas a rodar? (spec CH1; D-090, D-092, D-094)
  // A etiqueta "ZONA INDUSTRIAL ⇄ CENTRO" e o "Pasa por …" estão em t.trayectos.
  ch1: {
    titulo: "¿Por dónde vas a rodar?",
    tusTrayectos: "Tus trayectos",
    agregarOtro: "Agregar otro trayecto",
    hastaTres: "Puedes tener hasta 3.",
    primeraVez: "Todavía no tienes trayecto.",
    agregarMi: "Agregar mi trayecto",
    // verificação en revisión (D-080): criar e entrar exigem conta aprovada
    enRevision:
      "Podrás agregar tu trayecto y salir a rodar cuando aprobemos tus datos.",
    // toque longo num cartão (também C6 "Mis trayectos")
    dejar: {
      titulo: "¿Dejar este trayecto?",
      texto: "Puedes volver a elegirlo cuando quieras.",
      si: "Sí, dejar",
      cancelar: "Cancelar",
    },
    // volta da CH1a/CH1b com o trayecto novo marcado (2 s)
    listo: "Listo. Ya puedes rodar con este letrero.",
    sentido: "¿Hacia dónde vas ahora?",
    livres: "Puestos libres",
    menos: "Un puesto libre menos",
    mais: "Un puesto libre más",
    cambiar: "Cambiar",
    salir: "Salir a rodar",
    saliendo: "Saliendo…",
    zeroLivres: "Con 0 puestos libres no te llegan pedidos.",
    perdimosSenal:
      "Dejamos de mostrarte porque perdimos tu señal por mucho rato.",
    semSinal: "Sin señal. Puedes salir cuando vuelva.",
    // PROVISÓRIO: aguarda o fundador (permissão dada e GPS sem leitura; a spec não tem frase)
    semPosicao:
      "No pudimos leer tu ubicación. Revisa que el GPS esté prendido.",
  },

  // CH1a · Tu trayecto (spec CH1a): sem sugestões; os parecidos aparecem na CH1b
  ch1a: {
    titulo: "Tu trayecto",
    apoio: "Escríbelo como está en tu letrero.",
    pontaA: "Una punta (ej.: Zona Industrial)",
    pontaB: "La otra punta (ej.: Centro)",
    pasaPor: "Pasa por (opcional) · ej.: Av. Bolívar, Hospital",
    seguir: "Seguir",
    buscando: "Buscando…",
    iguais: "Escribe dos puntas distintas.",
    longa: "Muy largo. Escríbelo corto, como en el letrero.",
    pasaPorLongo: "Muy largo. Escribe uno o dos lugares.",
    bloqueado:
      "Ese texto no se puede usar. Escribe solo los lugares, como en tu letrero: sin teléfonos, precios ni nombres de línea.",
    emMovimento: "Con el carro parado puedes agregar tu trayecto.",
    semLocalizacao: "Activa tu ubicación para agregar tu trayecto.",
    activarUbicacion: "Activar ubicación",
    semSinal: "Sin señal. Intenta otra vez.",
    limiteTrayectos:
      "Puedes tener hasta 3 trayectos. Deja uno para agregar otro.",
    limiteDia: "Ya agregaste un trayecto hoy. Mañana puedes agregar otro.",
    limiteDiaApoio: "Si es uno que ya existe, puedes elegirlo.",
    volver: "Volver",
  },

  // CH1b · ¿Es uno de estos? (spec CH1b): verbos só "Es este" e "No, el mío es otro"
  ch1b: {
    titulo: "¿Es uno de estos?",
    apoio:
      "Si tu letrero dice lo mismo, rueda con ellos: los pasajeros te ven junto con los otros carros.",
    /** `n_choferes_30d`; com 0 a linha não aparece (null) */
    carrosMes: (n: number) =>
      n <= 0 ? null : n === 1 ? "1 carro este mes" : `${n} carros este mes`,
    esEste: "Es este",
    noOtro: "No, el mío es otro",
    yaExiste: "Ya existe este trayecto.",
    yaEsTuyo: "Ya es tuyo",
    limite: "Puedes tener hasta 3 trayectos. Deja uno para agregar otro.",
    semSinal: "Sin señal. Intenta otra vez.",
    volver: "Volver",
  },

  // CH3 · Rodando (spec CH3)
  ch3: {
    volviste: "Volviste. Sigues rodando.",
    libres: (n: number) => (n === 1 ? "1 puesto libre" : `${n} puestos libres`),
    toca: "Toca cuando alguien se monte o se baje",
    cambiarA: (ponta: string) => `Cambiar a ${ponta}`,
    tu: "Tú",
    // Mapa da CH3 (D-076): sem nada para tocar
    mapaBuscando: "Buscando tu ubicación…",
    mapaPasajera: "Pasajera",
    // embarque (D-077): a posição dela a ≤ 150 m da esquina, só no embarque
    enVivo: (nome: string | null) => `${nome ?? "Pasajera"} en vivo`,
    ultimaUbicacion: "Última ubicación",
    ultimaUbicacionHa: (s: number) =>
      s < 60
        ? `Última ubicación hace ${s} s`
        : `Última ubicación hace ${Math.floor(s / 60)} min`,
    // [Llegué] (D-089): perto do pino; o servidor recusa longe (llegue_max_m)
    llegue: "Llegué",
    llegueLonge: (nome: string | null) =>
      `Todavía no estás en la esquina de ${nome ?? "tu pasajero"}.`,
    libre: "Libre",
    ocupado: "Ocupado",
    // "Apartado · María": o nome vai embaixo, menor, no mesmo assento
    apartado: "Apartado",
    lleno: "Lleno",
    // Deshacer do toque no assento (arq §9.6); frases das ações da notificação fixa
    // PROVISÓRIO: aguarda o fundador (usar estas frases na faixa do Deshacer é texto novo)
    montouUno: "Se montó uno",
    baixouUno: "Se bajó uno",
    deshacer: "Deshacer",
    semSinal: "Sin señal. No te llegan pedidos nuevos.",
    perdido: "Se te pasó un pedido. No pasa nada.",
    // localização revogada com a sessão rodando: tocar abre a C5 (spec CH3)
    semLocalizacao: "Perdimos tu ubicación. Toca para arreglarlo.",
    // 30 min sem nenhum pedido, 1 vez por turno (D-053)
    pocos:
      "Todavía somos pocos por aquí. Mientras más pasajeros usen Puesto Ya, más pedidos te llegan.",
    // cartão "Te espera María" (sem mapa na v1) e assento Apartado (PY-117)
    teEspera: (nome: string | null, n: number) =>
      `Te espera ${nome ?? "tu pasajero"} · ${n === 1 ? "1 persona" : `${n} personas`}`,
    llegaste: (nome: string | null) =>
      `Llegaste a la esquina de ${nome ?? "tu pasajero"}`,
    repetir: "Repetir",
    seMonto: (nome: string | null) => `${nome ?? "Tu pasajero"} se montó`,
    // com alguém esperando (spec CH3)
    cambiarComApartado: (nome: string | null) =>
      `Todavía te espera ${nome ?? "tu pasajero"}. ¿Cambiar igual?`,
    siCambiar: "Sí, cambiar",
    no: "No",
    dejarComApartado: (nome: string | null) =>
      `${nome ?? "Tu pasajero"} te está esperando. ¿Dejar de rodar igual?`,
    siDejar: "Sí, dejar de rodar",
    seguir: "Seguir rodando",
    // menu ⋮ do cartão (ch3-menu-apartado.png); "Reportar" abre a C7 (PY-202)
    masOpciones: "Más opciones",
    noVoyAPoder: "No voy a poder pasar",
    reportar: "Reportar",
    leAvisamos: (nome: string | null) =>
      `¿Le avisamos a ${nome ?? "tu pasajero"} que no vas a poder pasar?`,
    siAvisar: "Sí, avisar",
    volver: "Volver",
    puestoLibre: "Listo. Ese puesto quedó libre.",
    // A10 dentro do app (ch3-se-monto-maria.png): a frase do aviso em duas linhas
    cerroApartado: (nome: string | null) =>
      `Se cerró el apartado de ${nome ?? "tu pasajero"}.`,
    seMontoPregunta: (nome: string | null) =>
      `¿Se montó ${nome ?? "tu pasajero"}?`,
    // tocar na etiqueta, parado: trocar de trayecto (spec CH3; D-094). Sem editar o texto.
    cambiarTrayecto: {
      titulo: "¿Con qué letrero sigues?",
      sentido: "¿Hacia dónde vas ahora?",
      rodar: "Rodar con este letrero",
      volver: "Volver",
      conApartado: (nome: string | null) =>
        `Todavía te espera ${nome ?? "tu pasajero"}. Termina ese puesto antes de cambiar de trayecto.`,
      soloUno:
        "Solo tienes este trayecto. Para agregar otro, toca Dejar de rodar.",
      parado: "Con el carro parado puedes cambiar de trayecto.",
      entendido: "Entendido",
    },
  },

  // CH2 · ¿Pasas por aquí? dentro do app (spec CH2)
  ch2: {
    pregunta: "¿Pasas por aquí?",
    // mapa da CH2 (D-087): o pino da esquina e o quadro da distância
    aqui: "Aquí",
    enLineaRecta: "en línea recta",
    no: "No",
    si: "Sí, paso",
    listo: (nome: string | null, esquina: string | null) =>
      esquina
        ? `Listo. ${nome ?? "Tu pasajero"} te espera en ${esquina}.`
        : `Listo. ${nome ?? "Tu pasajero"} te espera.`,
    cancelado: "Cancelaron el pedido.",
    semPuestos: "Ya no te quedan puestos libres para este pedido.",
    vencido: "Se te pasó este pedido.",
    semSinal: "Sin señal. No pudimos mandar tu respuesta.",
    // voz depois do Sí: `onde` já sem "Av."; `ref` em minúscula no começo
    vozTeEspera: (nome: string | null, onde: string, ref: string | null) =>
      `${nome ?? "Tu pasajero"} te espera en ${onde}${ref ? `, ${ref}` : ""}.`,
  },

  // Conta (C6, C7): os textos da spec moram em comum.ts (t.c6, t.c7); aqui só o que falta lá.
  conta: {
    // PROVISÓRIO: aguarda o fundador (rótulo de acessibilidade do ✕ e do fundo do menu)
    cerrar: "Cerrar",
    // PROVISÓRIO: aguarda o fundador ("Reportar un viaje de hoy" sem apartados nas últimas 24 h)
    semViagens: "No tienes viajes en las últimas 24 horas.",
  },
};
