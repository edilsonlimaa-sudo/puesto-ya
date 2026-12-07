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
  nomePergunta: "¿Cómo te llamas?",
  nomePlaceholder: "Tu primer nombre",
  nomeApoio: "Solo mostramos tu primer nombre.",
  papelPergunta: "¿Cómo vas a usar Puesto Ya?",
  passageiro: { titulo: "Voy a montarme", apoio: "Busco carro en la esquina" },
  chofer: { titulo: "Soy chofer", apoio: "Tengo carro y letrero" },
  papelAviso: "Para cambiar esto después tendrás que crear la cuenta otra vez.",
  // os trechos em negrito viram links para a web
  termos: [
    "Tengo 18 años o más y acepto los ",
    "términos",
    " y la ",
    "privacidad",
    ".",
  ] as const,
  botao: "Seguir",
  nomeBloqueado: "Ese nombre no se puede usar.",
  nomeInvalido: "Escribe solo tu primer nombre.",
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
  borrar: {
    titulo: "¿Borrar tu cuenta?",
    texto: "Borramos tu nombre, tu teléfono y tu carro. No se puede deshacer.",
    sim: "Sí, borrar",
    cancelar: "Cancelar",
    pendente: "Primero termina lo que tienes pendiente.",
    entendido: "Entendido",
  },
  sair: { titulo: "¿Cerrar sesión?", sim: "Sí", cancelar: "Cancelar" },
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
