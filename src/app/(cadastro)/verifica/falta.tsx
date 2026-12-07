// V7 · Falta algo (spec V7; D-080). Motivos da rejeição e [Enviar de nuevo], que passa só
// pelos passos dos motivos (C3 → V2 → … → V6). 3ª rejeição: só o WhatsApp.
import { type Href, Redirect, router, useCanGoBack } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient, useConfig, useEstado } from "@/api/consultas";
import { ErroSemSinal } from "@/api/resposta";
import { rpc } from "@/api/rpc";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { estadoV7, rejeicaoVista } from "@/componentes/cadastro/revisao";
import { linkWhatsApp } from "@/componentes/chofer/conta";
import { EstadoTela } from "@/componentes/EstadoTela";
import { cor, espaco, raio, texto } from "@/componentes/tema";
import { passosDoReenvio } from "@/estado/verificacao";
import { registrarEvento } from "@/servicos/eventos";
import { registrarV7Vista } from "@/servicos/fotosVerificacao";
import { t } from "@/textos/es";

export default function V7() {
  const estado = useEstado().data;
  const whatsapp = linkWhatsApp(useConfig().data?.config.contato_suporte);
  const [erro, setErro] = useState<string | null>(null);
  const podeVoltar = useCanGoBack();

  const e7 = estado ? estadoV7(estado.verificacao) : null;
  const rejeitada = e7 ? rejeicaoVista(e7) : null;
  const id = rejeitada?.id;
  const tentativa = rejeitada?.tentativa;

  useEffect(() => {
    void registrarEvento("cadastro_passo", { tela: "V7", acao: "vista" });
  }, []);

  // Vista: na próxima abertura a rotaPara não traz de volta aqui; fica a faixa [Ver qué].
  useEffect(() => {
    if (id && tentativa) void registrarV7Vista({ id, tentativa });
  }, [id, tentativa]);

  if (!estado || !e7) return <EstadoTela tipo="carregando" />;
  if (e7.tipo === "nada") return <Redirect href="/" />;

  const papel = estado.usuario.papel ?? "passageiro";
  const variante = papel === "chofer" ? "chofer" : "primario";
  const v7 = t.verificacao.v7;

  function voltar() {
    if (podeVoltar) router.back();
    else router.replace("/");
  }

  function escrever() {
    if (whatsapp) void Linking.openURL(whatsapp);
  }

  async function enviarDeNovo() {
    if (e7?.tipo !== "rechazada") return;
    setErro(null);
    try {
      // Abre a tentativa seguinte (ou retoma a já aberta); selfie recusada sorteia gesto novo.
      const r = await rpc.iniciarVerificacao("conta");
      await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      if (!r.ok) {
        router.replace("/");
        return;
      }
      const [primeiro] = passosDoReenvio(e7.motivos, papel);
      router.push((primeiro ?? "/") as Href);
    } catch (e) {
      setErro(
        e instanceof ErroSemSinal ? t.geral.semSinal : t.geral.erroServidor,
      );
    }
  }

  return (
    <SafeAreaView style={s.tela}>
      <ScrollView contentContainerStyle={s.conteudo}>
        {podeVoltar && <BotaoVoltar onPress={voltar} />}
        {e7.tipo === "bloqueada" ? (
          <Text
            style={s.titulo}
            accessibilityRole="header"
            testID="v7-bloqueada"
          >
            {v7.bloqueada}
          </Text>
        ) : (
          <>
            <Text style={s.titulo} accessibilityRole="header">
              {v7.titulo}
            </Text>
            <View style={s.motivos} testID="v7-motivos">
              {e7.motivos.map((m) => (
                <View key={m} style={s.motivo}>
                  <Text style={s.motivoTexto}>{t.verificacao.motivos[m]}</Text>
                </View>
              ))}
            </View>
            <Text style={s.resto}>{v7.resto}</Text>
          </>
        )}
      </ScrollView>

      <View style={s.acao}>
        {e7.tipo === "bloqueada" ? (
          whatsapp && (
            <BotaoAcao
              testID="v7-whatsapp"
              titulo={v7.escribirWhatsapp}
              variante={variante}
              local
              onPress={escrever}
            />
          )
        ) : (
          <>
            {erro && (
              <Text style={s.erro} accessibilityRole="alert">
                {erro}
              </Text>
            )}
            <BotaoAcao
              testID="v7-enviar"
              titulo={v7.enviarDeNuevo}
              variante={variante}
              onPress={enviarDeNovo}
            />
            {whatsapp && (
              <BotaoAcao
                testID="v7-escribenos"
                titulo={v7.escribenos}
                variante="texto"
                local
                onPress={escrever}
              />
            )}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  conteudo: { paddingHorizontal: espaco.margem, paddingTop: 32 },
  titulo: { ...texto.h1, color: cor.preto, marginTop: 28 },
  motivos: { marginTop: espaco.s5, gap: espaco.s3 },
  motivo: {
    padding: 18,
    borderRadius: raio.md,
    backgroundColor: cor.faixaAviso,
  },
  motivoTexto: {
    fontSize: 21,
    lineHeight: 28,
    fontWeight: "700",
    color: cor.preto,
  },
  resto: { ...texto.lead, color: cor.cinza500, marginTop: espaco.s5 },
  acao: {
    paddingHorizontal: espaco.margem,
    paddingTop: espaco.s3,
    paddingBottom: 34,
    gap: espaco.s2,
  },
  erro: {
    ...texto.corpo,
    color: cor.vermelho,
    fontWeight: "500",
    textAlign: "center",
  },
});
