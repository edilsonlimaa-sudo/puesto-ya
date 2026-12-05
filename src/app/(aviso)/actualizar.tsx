// C8 · Atualizar (spec C8, arq §9.8)
import * as Application from "expo-application";
import { useEffect } from "react";
import { Linking } from "react-native";

import { BotaoAcao } from "@/componentes/BotaoAcao";
import { TelaAviso } from "@/componentes/TelaAviso";
import { registrarEvento } from "@/servicos/eventos";
import { t } from "@/textos/es";

const LOJA = `https://play.google.com/store/apps/details?id=${Application.applicationId ?? ""}`;

export default function Actualizar() {
  useEffect(() => {
    void registrarEvento("c8_exibida", { motivo: "actualizar" });
  }, []);

  return (
    <TelaAviso titulo={t.c8.atualizar.titulo} texto={t.c8.atualizar.texto}>
      <BotaoAcao
        titulo={t.c8.atualizar.botao}
        onPress={() => Linking.openURL(LOJA)}
        testID="c8-actualizar"
      />
    </TelaAviso>
  );
}
