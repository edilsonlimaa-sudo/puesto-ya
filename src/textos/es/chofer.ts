// Textos do chofer: CH1–CH3 e avisos A* (spec §2, §3.1).
// Dono: trilha Chofer. Preenchido tela a tela, copiado da spec.
export const chofer = {
  dejarDeRodar: "Dejar de rodar", // R6: nunca "Parar"

  // CH1 · ¿Qué dice tu letrero? (spec CH1)
  ch1: {
    // D-103: início no molde da P1 — o catálogo de rutas (sem raio), a busca filtra
    titulo: "¿Qué ruta vas a rodar?",
    busca: "Busca tu ruta",
    rutas: "Rutas",
    rodando: (n: number) =>
      n === 0
        ? "Nadie rodando ahora"
        : n === 1
          ? "1 chofer rodando"
          : `${n} choferes rodando`,
    // D-103 fase 2: gente esperando agora, por sentido (só contagem)
    esperando: (n: number, hacia: string) =>
      n === 1 ? `1 esperando hacia ${hacia}` : `${n} esperando hacia ${hacia}`,
    rutaAcessivel: (a: string, b: string, rodando: string) =>
      `Ruta ${a} y ${b}, ${rodando}`,
    carregando: "Buscando rutas…",
    vazia: "Todavía no hay rutas.",
    vaziaApoio: "Agrega la tuya y sal a rodar.",
    semResultado: (texto: string) => `Ninguna ruta dice «${texto}».`,
    outras: "Estas son todas las rutas:",
    erroLista: "No pudimos cargar las rutas.",
    semSinalLista: "Sin señal. Las rutas vuelven cuando haya.",
    reintentar: "Reintentar",
    agregarLink: "¿No está tu ruta? Agrégala",
    agregar: "Agregar mi ruta",
    tuRuta: "Tu ruta",
    cambiarRuta: "Cambiar",
    // cadastro (sem destaque): duas pontas, como no letreiro
    novaTitulo: "Agrega tu ruta",
    novaApoio: "Escribe las dos puntas, como en el letrero de tu carro.",
    novaBotao: "Agregar ruta",
    agregando: "Agregando…",
    limite: "Ya agregaste muchas rutas hoy. Intenta mañana.",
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
    // tocar na etiqueta edita o letreiro, só parado (spec CH3; D-028)
    cambiarLetrero: "Cambiar el letrero",
    letreroParado: "Con el carro parado puedes cambiar el letrero.",
    // PROVISÓRIO: aguarda o fundador (a spec não dá o texto do botão de salvar na CH3)
    guardarLetrero: "Guardar",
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
