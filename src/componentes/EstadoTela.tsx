// Estados genéricos de uma tela inteira (D-060): carregando, vazio, erro, sem sinal.
// O texto de erro e de sem sinal vem da spec; o de vazio, quem usa passa.
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { t } from "@/textos/es";

import { BotaoAcao } from "./BotaoAcao";
import { cor, espaco, texto } from "./tema";

export type TipoEstadoTela = "carregando" | "vazio" | "erro" | "semSinal";

interface Props {
  tipo: TipoEstadoTela;
  titulo?: string;
  texto?: string;
  /** Ex.: tentar de novo. Some no "carregando". */
  acao?: { titulo: string; onPress: () => unknown };
  escuro?: boolean;
}

export function EstadoTela({
  tipo,
  titulo,
  texto: corpo,
  acao,
  escuro,
}: Props) {
  const corTexto = escuro ? cor.branco : cor.preto;
  const frase =
    corpo ??
    (tipo === "erro"
      ? t.geral.erroServidor
      : tipo === "semSinal"
        ? t.geral.semSinal
        : undefined);
  return (
    <View
      style={[s.tela, escuro && { backgroundColor: cor.noite }]}
      testID={`estado-${tipo}`}
    >
      {tipo === "carregando" ? (
        <ActivityIndicator
          size="large"
          color={escuro ? cor.amarelo : cor.azul}
        />
      ) : (
        <>
          {titulo ? (
            <Text style={[s.titulo, { color: corTexto }]}>{titulo}</Text>
          ) : null}
          {frase ? (
            <Text style={[s.corpo, escuro && { color: cor.noiteTexto2 }]}>
              {frase}
            </Text>
          ) : null}
          {acao ? (
            <BotaoAcao
              titulo={acao.titulo}
              onPress={acao.onPress}
              variante="secundario"
              escuro={escuro}
              estilo={s.acao}
            />
          ) : null}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tela: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: espaco.margem,
    gap: espaco.s3,
    backgroundColor: cor.branco,
  },
  titulo: { ...texto.h2, textAlign: "center" },
  corpo: { ...texto.corpo, color: cor.cinza500, textAlign: "center" },
  acao: { alignSelf: "stretch", marginTop: espaco.s4 },
});
