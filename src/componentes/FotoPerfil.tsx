// Foto de perfil num círculo (D-081): C6 (a própria) e, depois do Sí, P4/P5 e o cartão
// "Te espera María" da CH3 (PY-324). Nunca na P3 nem na CH2.
// A foto vem do bucket privado por URL assinada que expira em 10 min (spec §5.2); sem foto,
// sem permissão ou sem sinal, mostra a inicial do nome.
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { supabase } from "@/api/supabase";
import { BUCKET } from "@/servicos/fotosLogica";

import { cor } from "./tema";

const VALIDADE_S = 600; // spec §5.2: o link expira em 10 min
const REUSO_MS = 8 * 60 * 1000; // renova antes de vencer

interface Props {
  /** Caminho no bucket ("{usuario}/{verificacao}/perfil.jpg") ou null. */
  caminho: string | null;
  /** Nome mostrado: a inicial é o substituto da foto. */
  nome: string;
  tamanho?: number;
  escuro?: boolean;
}

async function urlAssinada(caminho: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(caminho, VALIDADE_S);
  return error ? null : data.signedUrl;
}

export function inicial(nome: string): string {
  return (nome.trim()[0] ?? "?").toLocaleUpperCase("es");
}

export function FotoPerfil({ caminho, nome, tamanho = 56, escuro }: Props) {
  const url = useQuery({
    queryKey: ["fotoPerfil", caminho],
    queryFn: () => urlAssinada(caminho!),
    enabled: !!caminho,
    staleTime: REUSO_MS,
    gcTime: REUSO_MS,
  });
  const circulo = {
    width: tamanho,
    height: tamanho,
    borderRadius: tamanho / 2,
  };
  if (caminho && url.data) {
    return (
      <Image
        source={{ uri: url.data }}
        style={[circulo, s.foto]}
        accessibilityLabel={nome}
        cachePolicy="memory"
      />
    );
  }
  return (
    <View
      style={[circulo, s.vazio, escuro && s.vazioEscuro]}
      accessibilityLabel={nome}
    >
      <Text
        style={[
          s.letra,
          { fontSize: tamanho * 0.42 },
          escuro && { color: cor.branco },
        ]}
      >
        {inicial(nome)}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  foto: { backgroundColor: cor.cinza200 },
  vazio: {
    backgroundColor: cor.cinza200,
    alignItems: "center",
    justifyContent: "center",
  },
  vazioEscuro: { backgroundColor: cor.noite3 },
  letra: { fontWeight: "700", color: cor.cinza700 },
});
