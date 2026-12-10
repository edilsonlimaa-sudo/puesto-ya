// Textos comuns aos dois papéis: C1–C8 e mensagens gerais (spec §2).
// Copiados da spec; mudar aqui = mudar a spec antes.
import { telefone } from "../formato";

export const geral = {
  semSinal: "Sin señal. Intenta otra vez.",
  erroServidor: "Algo falló de nuestro lado. Intenta otra vez.",
  textoBloqueado: "Ese texto no se puede usar.",
};

export const c1 = {
  titulo: "Tu número",
  prefixo: "+58",
  placeholder: "414 123 4567",
  subtitulo: (canal: "sms" | "whatsapp") =>
    canal === "whatsapp"
      ? "Te mandamos un código por WhatsApp."
      : "Te mandamos un código por mensaje de texto.",
  botao: "Recibir código",
  enviando: "Enviando…",
  incompleto: "Ese número no está completo. Revisa.",
  prefixoInvalido: "Ese número no parece venezolano. Revisa.",
  limite: "Pediste muchos códigos. Intenta otra vez en una hora.",
  teto: "Estamos recibiendo muchas solicitudes. Intenta otra vez más tarde.",
};

export const c2 = {
  titulo: "Escribe el código",
  // O número não quebra de linha (c2-el-codigo.png): espaços sem quebra.
  subtitulo: (canal: "sms" | "whatsapp", e164: string) =>
    `Lo mandamos ${canal === "whatsapp" ? "por WhatsApp" : "por mensaje de texto"} al ${telefone(e164).replace(/ /g, " ")}.`,
  cambiarNumero: "Cambiar número",
  reenviarPorSms: "¿No te llegó? Mándamelo por mensaje de texto",
  reenviar: "¿No te llegó? Mándamelo otra vez",
  verificando: "Revisando…",
  errado: "Ese código no es. Revisa e intenta otra vez.",
  tentativas: "Demasiados intentos. Pide un código nuevo.",
  vencido: "El código venció. Te mandamos otro.",
  limite: c1.limite,
};

export const c3 = {
  titulo: "Cuéntanos de ti",
  papelPergunta: "¿Cómo vas a usar Puesto Ya?",
  passageiro: { titulo: "Voy a montarme", apoio: "Busco carro en la esquina" },
  chofer: { titulo: "Soy chofer", apoio: "Tengo carro y letrero" },
  papelAviso: "Para cambiar esto después tendrás que crear la cuenta otra vez.",
  botao: "Seguir",
  nomeBloqueado: "Ese nombre no se puede usar.",
  // ── C3 nova (D-080, D-082; PY-320). As chaves acima saem quando a tela nova entrar. ──
  nombres: { rotulo: "Nombres", placeholder: "Como está en tu cédula" },
  apellidos: { rotulo: "Apellidos", placeholder: "Como está en tu cédula" },
  cedula: { rotulo: "Cédula", letras: ["V", "E"] as const },
  nascimento: {
    rotulo: "Fecha de nacimiento",
    dia: "Día",
    mes: "Mes",
    ano: "Año",
  },
  apoioNome:
    "Solo mostramos tu primer nombre. Revisa bien: después no se puede cambiar.",
  // os trechos em negrito viram links para a web
  termosNovos: [
    "Acepto los ",
    "términos",
    " y la ",
    "privacidad",
    ".",
  ] as const,
  menor: "Puesto Ya es solo para mayores de 18 años.",
  dataInvalida: "Revisa la fecha.",
  cedulaInvalida: "Revisa tu cédula: solo números.",
  cedulaEmUso: "Esta cédula ya tiene una cuenta. Si es tuya, escríbenos.",
  escribenos: "Escríbenos",
  nombresInvalido: "Escribe tu nombre solo con letras.",
};

export const c4 = {
  titulo: "Tu carro",
  tituloEditar: "Cambiar carro",
  subtitulo: "Así te reconocen en la esquina.",
  modelo: { rotulo: "Modelo", exemplo: "Ej.: Malibu" },
  cor: { rotulo: "Color", exemplo: "Ej.: blanco" },
  placa: { rotulo: "Placa", exemplo: "Ej.: AB123CD" },
  puestos: "Puestos para pasajeros",
  declaracao:
    "Tengo licencia y papeles al día, uso soporte o manos libres, y el letrero que escribo es el de mi carro.",
  apoio: "Puesto Ya no revisa documentos. Estos datos los das tú.",
  botao: "Guardar",
  placaInvalida: "Revisa la placa: solo letras y números.",
  rodando: "Para cambiar tu carro, primero toca Dejar de rodar.",
  // ── C4 nova (D-080, D-082, D-083; PY-323): cinco caixas, uma por linha ──
  caixas: [
    "Tengo licencia de conducir vigente.",
    "Tengo certificado médico vigente.",
    "El carro tiene RCV vigente.",
    "Uso soporte o manos libres.",
    "El letrero que escribo es el de mi carro.",
  ] as const,
  apoioNovo:
    "Puesto Ya no revisa estos papeles, salvo tu licencia. Estos datos los das tú.",
  rastro:
    "Guardamos quién apartó y en qué carro, por la seguridad de los dos. No preguntamos si eres de línea ni usamos tus datos para multas.",
};

export const c5 = {
  titulo: "Prepara tu teléfono",
  subtituloChofer: "Así no se te pasa ningún pedido.",
  subtituloPassageiro: "Así te avisamos cuando tu carro esté llegando.",
  listo: "Listo",
  ahoraNo: "Ahora no",
  abrirAjustes: "Abrir ajustes",
  necessario: "Puesto Ya necesita esto para funcionar.",
  faltaEssencial: "Falta un paso para poder rodar.",
  semVoz:
    "Tu teléfono no tiene voz en español. Los pedidos llegarán con sonido y texto.",
  chofer: {
    ubicacion: {
      titulo: "Ubicación",
      frase: "Para que los pasajeros vean tu carro mientras ruedas.",
      botao: "Permitir",
      precisa:
        "Elige «Ubicación precisa». Sin ella no sabemos cuándo llegas a la esquina.",
      cambiar: "Cambiar",
    },
    avisos: {
      titulo: "Avisos",
      frase: "Para que te lleguen los pedidos.",
      botao: "Permitir",
    },
    bateria: {
      titulo: "Ahorro de batería",
      frase: "Para que el teléfono no apague Puesto Ya mientras ruedas.",
      botao: "Ajustar",
      xiaomi: "En Xiaomi: Ahorro de batería → Sin restricciones",
      yaLoHice: "Ya lo hice",
    },
    voz: {
      titulo: "Voz",
      frase: "Así sonarán los pedidos.",
      botao: "Probar voz",
      abrirAjustes: "¿No se escuchó? Abrir ajustes de voz",
      exemplo:
        "¿Pasas por Orinoco con Juncal, frente a la farmacia? Una persona, a trescientos metros.",
    },
  },
  // Aviso destacado antes do pedido de localização (spec §9).
  aviso: {
    rotulo: "Ubicación",
    chofer:
      "Puesto Ya usa tu ubicación mientras estás rodando, también con la pantalla apagada, para mostrar tu carro a los pasajeros que esperan en las esquinas y avisarles cuando estás llegando. Cuando tocas Dejar de rodar, dejamos de usarla. No guardamos tu recorrido.",
    passageiro:
      "Usamos tu ubicación para encontrar tu esquina y, cuando el carro que apartaste está llegando, para que el chofer te encuentre si estás cerca de tu esquina. Puedes dejar de compartir cuando quieras. No la usamos con la app cerrada.",
    entendido: "Entendido",
  },
  passageiro: {
    ubicacion: {
      titulo: "Ubicación",
      frase: "Para encontrar tu esquina más rápido.",
      botao: "Permitir",
    },
    avisos: {
      titulo: "Avisos",
      frase: "Para avisarte cuando tu carro esté llegando.",
      botao: "Permitir",
    },
  },
};

export const c6 = {
  titulo: "Mi cuenta",
  cambiar: "Cambiar",
  tuCarroRotulo: "Tu carro:",
  tuCarro: (modeloCor: string, placaFormatada: string) =>
    `Tu carro: ${modeloCor} · ${placaFormatada}`,
  reportarViaje: "Reportar un viaje de hoy",
  terminos: "Términos y privacidad",
  escribenos: "Escríbenos",
  cerrarSesion: "Cerrar sesión",
  borrarCuenta: "Borrar mi cuenta",
  versao: (v: string) => `Versión ${v}`,
  // a atualização OTA ativa: data de publicação e começo do id (os do painel do EAS)
  versaoAtualizada: (v: string, quando: string | null, id: string) =>
    quando
      ? `Versión ${v} · act. ${quando} · ${id}`
      : `Versión ${v} · act. ${id}`,
  // ── C6 nova (D-080 a D-082; PY-323) ──
  cambiarFoto: "Cambiar foto",
  /** "María González · V-••••5678 · Datos aprobados ✓" */
  dados: (
    nome: string,
    cedula: string,
    estado: "aprobada" | "en_revision" | "rechazada",
  ) =>
    `${nome} · ${cedula} · ${estado === "aprobada" ? "Datos aprobados ✓" : estado === "en_revision" ? "En revisión" : "Falta algo"}`,
  verQue: "Ver qué",
  dadoErrado: "¿Algún dato está mal? Escríbenos.",
  borrar: {
    titulo: "¿Borrar tu cuenta?",
    texto:
      "Tu nombre, tu foto y tu carro dejan de verse ahora. Por seguridad guardamos los datos de tus viajes 90 días, por si alguien reporta algo. Después se borran.",
    sim: "Sí, borrar",
    cancelar: "Cancelar",
    pendente: "Primero termina lo que tienes pendiente.",
    entendido: "Entendido",
  },
  sair: { titulo: "¿Cerrar sesión?", sim: "Sí", cancelar: "Cancelar" },
  // ── Trayectos (D-090, D-093, D-094, D-095) ──
  // Chofer: "Mis trayectos" (o "¿Dejar este trayecto?" está em t.chofer.ch1.dejar)
  misTrayectos: {
    titulo: "Mis trayectos",
    dejar: "Dejar este trayecto",
    vazio: "Todavía no tienes trayecto.",
    agregarMi: "Agregar mi trayecto",
    rodando: "Para dejar este trayecto, primero toca Dejar de rodar.",
    entendido: "Entendido",
    semSinal: "Sin señal. Intenta otra vez.",
  },
  // Passageira: "Trayectos que sigo", só no celular, sem interruptor de aviso na v1
  trayectosQueSigo: {
    titulo: "Trayectos que sigo",
    dejarDeSeguir: "Dejar de seguir",
    soloTelefono: "Los trayectos que sigues se guardan solo en tu teléfono.",
    vazio:
      "Todavía no sigues ningún trayecto. Toca ☆ en un trayecto para seguirlo.",
  },
};

export const c7 = {
  titulo: "¿Qué pasó?",
  sobreChofer: (nome: string, carro: string) => `Sobre ${nome} · ${carro}`,
  sobrePassageiro: (nome: string) => `Sobre ${nome}`,
  motivos: {
    me_tratou_mal: "Me trató mal",
    letreiro_falso: "El letrero era falso o grosero",
    carro_nao_confere: "El carro o la placa no coinciden",
    marcou_que_subi: "Marcó que me subí, pero no me subí",
    manejo_mal: "Manejó mal", // D-083
    nao_era_a_pessoa: "No era la persona de la foto", // D-081
    outro: "Otro",
  },
  maisDetalhes: "Cuéntanos más (opcional)",
  botao: "Enviar reporte",
  enviado: "Recibimos tu reporte. Lo revisamos nosotros, no es automático.",
  listo: "Listo",
  jaReportado: "Ya reportaste este viaje. Si pasó algo más, escríbenos.",
};

export const c8 = {
  atualizar: {
    titulo: "Hay una versión nueva",
    texto: "Actualiza Puesto Ya para seguir.",
    botao: "Actualizar",
  },
  suspendida: {
    titulo: "Tu cuenta está suspendida",
    texto: "Si crees que es un error, escríbenos.",
    botao: "Escribir por WhatsApp",
    cerrarSesion: "Cerrar sesión",
  },
};
