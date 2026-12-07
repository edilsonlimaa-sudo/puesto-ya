// Notificações dos avisos (spec §3; arq §7.2). O servidor manda só tipo + dados;
// a frase é montada aqui. Arquivo da base: as trilhas só leem.

/** "María" ou, se a conta sumiu no meio do caminho, o papel. */
const quem = (nome: string | null, papel: "chofer" | "pasajero") =>
  nome ?? (papel === "chofer" ? "Tu chofer" : "Tu pasajero");

export const avisos = {
  personas: (n: number) => (n === 1 ? "1 persona" : `${n} personas`),
  // A0: notificação obrigatória do serviço de localização (canal do expo-location)
  a0: "Compartiendo tu ubicación mientras ruedas",
  // A1: notificação de trabalho, fixa (spec CH3, §7.5)
  a1: {
    titulo: (origem: string, destino: string, livres: number) =>
      `Rodando · ${origem} → ${destino} · ${livres} ${livres === 1 ? "libre" : "libres"}`,
    seMontoUno: "Se montó uno",
    seMonto: (nome: string | null) =>
      nome ? `Se montó ${nome}` : "Se montó uno",
    seBajoUno: "Se bajó uno",
    dejarDeRodar: "Dejar de rodar",
  },
  // A2 (pedido): título, texto e ações padrão do Android
  a2: {
    titulo: (esquina: string | null) =>
      esquina ? `¿Pasas por ${esquina}?` : "¿Pasas por aquí?",
    no: "No",
    si: "Sí, paso",
  },
  a3: "Se te pasó un pedido. No pasa nada.",
  a4: "Cancelaron el pedido.",
  a5: (nome: string | null) =>
    `${quem(nome, "pasajero")} canceló. Ese puesto quedó libre.`,
  a6: (nome: string | null) =>
    `Ya estás cerca de ${quem(nome, "pasajero")}. Ella tiene un minuto para salir a la esquina.`,
  a7: (nome: string | null) => `¿${quem(nome, "pasajero")} no aparece?`,
  a8: (nome: string | null) =>
    `${quem(nome, "pasajero")} ya se montó. ¡Buen viaje!`,
  a9: "¿Sigues rodando?",
  a10: (nome: string | null) =>
    `Se cerró el apartado de ${quem(nome, "pasajero")}. ¿Se montó ${quem(nome, "pasajero")}?`,
  a11: "Dejaste de enviar ubicación. Abre Puesto Ya para seguir rodando.",
  b1: (nome: string | null) =>
    `¡${quem(nome, "chofer")} dijo que sí! Tu puesto está apartado.`,
  b3a: (nome: string | null) =>
    `${quem(nome, "chofer")} no pasa por tu esquina.`,
  b3b: (nome: string | null) => `${quem(nome, "chofer")} no respondió.`,
  b3Apoio: (temProximo: boolean) =>
    temProximo
      ? "Hay otro carro cerca. Toca para verlo."
      : "Toca para ver la lista.",
  b4: (nome: string | null, distancia: string) =>
    `${quem(nome, "chofer")} se acerca · ${distancia}`,
  b5: (nome: string | null) =>
    `${quem(nome, "chofer")} está llegando. Párate en la esquina: tienes 1 minuto.`,
  b6: (nome: string | null) =>
    `${quem(nome, "chofer")} marcó que no estabas. Se liberó el puesto.`,
  b7: (nome: string | null) =>
    `${quem(nome, "chofer")} dejó de rodar. Busca otro carro.`,
  b8: (nome: string | null) =>
    `${quem(nome, "chofer")} marcó que te subiste. ¡Buen viaje!`,
  b9: (nome: string | null) =>
    `Tu puesto con ${quem(nome, "chofer")} ya no está apartado. Busca otro carro.`,
  b10: (nome: string | null) =>
    `${quem(nome, "chofer")} no va a poder pasar. Busca otro carro.`,
  // [Aquí estoy] do chofer (D-077): o carro e a placa no corpo
  b11: (nome: string | null) => `${quem(nome, "chofer")} está aquí`,
  // Voz do A2 (spec CH2): sem "Av.", número de pessoas por extenso, metros falados
  voz: {
    pessoas: ["", "Una persona", "Dos personas", "Tres personas"],
    semEsquina: "la esquina que te marcamos en el mapa",
    pedido: (
      esquina: string,
      referencia: string | null,
      pessoas: string,
      distancia: string,
    ) =>
      `¿Pasas por ${esquina}${referencia ? `, ${referencia}` : ""}? ${pessoas}, a ${distancia}.`,
  },
  // Botões das notificações A7, A9 e A10 (spec CH3)
  botoes: {
    esperoUnPoco: "Espero un poco más",
    noEstaba: "No estaba",
    si: "Sí",
    no: "No",
    dejarDeRodar: "Dejar de rodar",
  },
  // Nomes dos canais nos ajustes do Android (spec §3)
  canais: {
    rodando: "Rodando",
    pedido: "Pedidos",
    llegando: "Llegando",
    avisos: "Avisos",
  },
};
