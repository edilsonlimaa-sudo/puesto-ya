// C8 · Conta suspensa (spec C8; K-1)
import { useEffect } from "react";
import { Linking, Pressable, StyleSheet, Text } from "react-native";

import { queryClient, useConfig } from "@/api/consultas";
import { supabase } from "@/api/supabase";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { TelaAviso } from "@/componentes/TelaAviso";
import { cor } from "@/componentes/tema";
import { registrarEvento } from "@/servicos/eventos";
import { t } from "@/textos/es";

export default function Suspendida() {
  const config = useConfig();
  const contato = config.data?.config.contato_suporte.replace(/\D/g, "");

  useEffect(() => {
    void registrarEvento("c8_exibida", { motivo: "suspendida" });
  }, []);

  const sair = async () => {
    await supabase.auth.signOut({ scope: "local" });
    queryClient.removeQueries({ queryKey: ["estado"] });
  };

  return (
    <TelaAviso titulo={t.c8.suspendida.titulo} texto={t.c8.suspendida.texto}>
      <BotaoAcao
        titulo={t.c8.suspendida.botao}
        desligado={!contato}
        onPress={() => Linking.openURL(`https://wa.me/${contato}`)}
        testID="c8-whatsapp"
      />
      <Pressable
        onPress={sair}
        accessibilityRole="button"
        style={s.sair}
        testID="c8-sair"
      >
        <Text style={s.sairTexto}>{t.c8.suspendida.cerrarSesion}</Text>
      </Pressable>
    </TelaAviso>
  );
}

const s = StyleSheet.create({
  sair: { height: 48, alignItems: "center", justifyContent: "center" },
  sairTexto: { fontSize: 17, fontWeight: "700", color: cor.preto },
});
