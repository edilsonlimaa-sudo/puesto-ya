// C6 · Mi cuenta, versão mínima do L3 (PY-057; spec C6; tela c6-mi-cuenta-chofer.png).
// Nome, telefone, carro + [Cambiar] (C4), "Cerrar sesión" e versão.
// Trocar o nome, Reportar, Términos, Escríbenos e Borrar vêm no PY-206.
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient, useEstado } from "@/api/consultas";
import { supabase } from "@/api/supabase";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { CarroLado } from "@/componentes/CarroLado";
import { Dialogo } from "@/componentes/Dialogo";
import { Icone } from "@/componentes/Icone";
import { cor, espaco } from "@/componentes/tema";
import { formatarPlaca, inicial, telefoneLocal } from "@/estado/conta";
import { useLocal } from "@/estado/store";
import { VERSAO_APP } from "@/estado/useDestino";
import { enviarEventos, registrarEvento } from "@/servicos/eventos";
import { t } from "@/textos/es";

export default function C6() {
  const estado = useEstado().data;
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  if (!estado) return <SafeAreaView style={s.tela} />;
  const { usuario, carro } = estado;
  const chofer = usuario.papel === "chofer";

  async function sair() {
    // O evento sai antes do signOut: sem sessão ele esperaria o próximo login.
    await registrarEvento("sessao_encerrada");
    await enviarEventos();
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: "local" });
    setConfirmarSaida(false);
    useLocal.getState().definirPedidoCodigo(null);
    queryClient.removeQueries({ queryKey: CHAVES.estado });
    // sem sessão, a GuardaRota leva à C1
  }

  return (
    <SafeAreaView style={s.tela}>
      <ScrollView contentContainerStyle={s.conteudo}>
        <View style={s.cabeca}>
          <BotaoVoltar
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/")
            }
          />
          <Text style={s.titulo}>{t.c6.titulo}</Text>
        </View>

        <View style={s.perfil}>
          <View style={[s.linha, chofer && s.linhaComDivisor]}>
            <View style={s.avatar}>
              <Text style={s.avatarLetra}>{inicial(usuario.nome)}</Text>
            </View>
            <View style={s.linhaTexto}>
              <Text style={s.nome} testID="c6-nome">
                {usuario.nome}
              </Text>
              <Text style={s.sub} testID="c6-telefone">
                {telefoneLocal(usuario.telefone)}
              </Text>
            </View>
          </View>
          {chofer && carro && (
            <View style={s.linha}>
              <View style={[s.avatar, s.avatarCarro]}>
                <CarroLado largura={44} />
              </View>
              <View
                style={s.linhaTexto}
                accessible
                accessibilityLabel={t.c6.tuCarro(
                  `${carro.modelo} ${carro.cor}`,
                  formatarPlaca(carro.placa),
                )}
              >
                <Text style={s.sub}>{t.c6.tuCarroRotulo}</Text>
                <Text style={s.carro} testID="c6-carro">
                  {carro.modelo} {carro.cor} · {formatarPlaca(carro.placa)}
                </Text>
              </View>
              <Pressable
                testID="c6-cambiar-carro"
                accessibilityRole="button"
                onPress={() => router.push("/cuenta/carro")}
                style={({ pressed }) => [s.mudar, pressed && { opacity: 0.7 }]}
              >
                <Text style={s.mudarTexto}>{t.c6.cambiar}</Text>
              </Pressable>
            </View>
          )}
        </View>

        <View style={s.menu}>
          <Pressable
            testID="c6-cerrar-sesion"
            accessibilityRole="button"
            onPress={() => setConfirmarSaida(true)}
            style={({ pressed }) => [s.item, pressed && { opacity: 0.7 }]}
          >
            <Icone nome="sair" cor={cor.cinza500} />
            <Text style={s.itemTexto}>{t.c6.cerrarSesion}</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Text style={s.versao}>{t.c6.versao(VERSAO_APP)}</Text>

      <Dialogo
        visivel={confirmarSaida}
        titulo={t.c6.sair.titulo}
        botoes={[
          { titulo: t.c6.sair.sim, onPress: sair },
          {
            titulo: t.c6.sair.cancelar,
            local: true,
            onPress: () => setConfirmarSaida(false),
          },
        ]}
        onFechar={() => setConfirmarSaida(false)}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  conteudo: { paddingHorizontal: espaco.margem, paddingTop: 24 },
  cabeca: { flexDirection: "row", alignItems: "center", gap: 14 },
  titulo: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: "700",
    letterSpacing: -0.9,
    color: cor.preto,
  },
  perfil: {
    marginTop: 20,
    borderRadius: 24,
    backgroundColor: cor.cinza100,
    paddingVertical: 4,
    paddingHorizontal: 18,
  },
  linha: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 72,
    paddingVertical: 8,
  },
  linhaComDivisor: { borderBottomWidth: 1, borderBottomColor: cor.cinza200 },
  linhaTexto: { flex: 1, minWidth: 0 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: cor.preto,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarCarro: { backgroundColor: cor.branco, overflow: "hidden" },
  avatarLetra: { fontSize: 20, fontWeight: "700", color: cor.branco },
  nome: { fontSize: 19, lineHeight: 23, fontWeight: "700", color: cor.preto },
  sub: { fontSize: 15, lineHeight: 20, color: cor.cinza500, marginTop: 2 },
  carro: { fontSize: 17, lineHeight: 21, fontWeight: "700", color: cor.preto },
  mudar: {
    backgroundColor: cor.branco,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  mudarTexto: { fontSize: 16, fontWeight: "700", color: cor.preto },
  menu: { marginTop: 12 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    height: 58,
    borderBottomWidth: 1,
    borderBottomColor: cor.cinza200,
  },
  itemTexto: { fontSize: 18, fontWeight: "500", color: cor.preto },
  versao: {
    textAlign: "center",
    fontSize: 14,
    color: cor.cinza500,
    paddingBottom: 30,
  },
});
