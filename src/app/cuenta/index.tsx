// C6 · Mi cuenta (spec C6; tela c6-mi-cuenta-chofer.png). PY-057 (mínima) + PY-206 (completa).
// Nome + [Cambiar], telefone, carro + [Cambiar] (C4), "Reportar un viaje de hoy" → C7,
// "Términos y privacidad" (web), "Escríbenos" (WhatsApp), "Cerrar sesión", "Borrar mi cuenta".
// Sem a calificación (v1.1).
import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient, useConfig, useEstado } from "@/api/consultas";
import { ErroSemSinal } from "@/api/resposta";
import { supabase } from "@/api/supabase";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { CarroLado } from "@/componentes/CarroLado";
import {
  desfechoApagar,
  linkWhatsApp,
  rotuloViagem,
} from "@/componentes/chofer/conta";
import { useViagens } from "@/componentes/chofer/useViagens";
import { Dialogo } from "@/componentes/Dialogo";
import { Icone, type NomeIcone } from "@/componentes/Icone";
import { cor, espaco } from "@/componentes/tema";
import { avisoNome, erroDoServidor, nomeValido } from "@/estado/cadastro";
import { formatarPlaca, inicial, telefoneLocal } from "@/estado/conta";
import { useLocal } from "@/estado/store";
import { VERSAO_APP } from "@/estado/useDestino";
import { enviarEventos, registrarEvento } from "@/servicos/eventos";
import { abrirWeb } from "@/servicos/web";
import { t } from "@/textos/es";

/** Sem sessão: a GuardaRota leva à C1. */
function limparLocal() {
  useLocal.getState().definirPedidoCodigo(null);
  queryClient.removeQueries({ queryKey: CHAVES.estado });
  queryClient.removeQueries({ queryKey: ["viagens"] });
}

function falhaDe(e: unknown): string {
  return e instanceof ErroSemSinal ? t.geral.semSinal : t.geral.erroServidor;
}

export default function C6() {
  const estado = useEstado().data;
  const contato = useConfig().data?.config.contato_suporte;
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const [verViagens, setVerViagens] = useState(false);
  const viagens = useViagens(verViagens);
  // nome
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState("");
  const [erroNome, setErroNome] = useState<string | null>(null);
  // borrar
  const [borrar, setBorrar] = useState<"confirmar" | "pendente" | null>(null);
  const [falhaBorrar, setFalhaBorrar] = useState<string | null>(null);

  if (!estado) return <SafeAreaView style={s.tela} />;
  const { usuario, carro } = estado;
  const chofer = usuario.papel === "chofer";
  const whatsapp = linkWhatsApp(contato);

  async function sair() {
    // O evento sai antes do signOut: sem sessão ele esperaria o próximo login.
    await registrarEvento("sessao_encerrada");
    await enviarEventos();
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: "local" });
    setConfirmarSaida(false);
    limparLocal();
  }

  function editarNome() {
    setNome(usuario.nome ?? "");
    setErroNome(null);
    setEditando(true);
  }

  async function guardarNome() {
    setErroNome(null);
    try {
      const { rpc } = await import("@/api/rpc");
      const r = await rpc.salvarPerfil({ nome: nome.trim() });
      if (!r.ok) {
        setErroNome(erroDoServidor(r).texto);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      setEditando(false);
    } catch (e) {
      setErroNome(falhaDe(e));
    }
  }

  async function apagar() {
    setFalhaBorrar(null);
    try {
      const { rpc } = await import("@/api/rpc");
      const d = desfechoApagar(await rpc.apagarConta());
      if (d === "pendente") return setBorrar("pendente");
      if (d === "erro") return setFalhaBorrar(t.geral.erroServidor);
      // O servidor já apagou o usuário (e gravou conta_apagada): só falta o aparelho.
      await supabase.auth.signOut({ scope: "local" });
      setBorrar(null);
      limparLocal();
    } catch (e) {
      setFalhaBorrar(falhaDe(e));
    }
  }

  function reportar(apartado: string) {
    setVerViagens(false);
    router.push({ pathname: "/cuenta/reportar", params: { apartado } });
  }

  const aviso = erroNome ?? avisoNome(nome);

  return (
    <SafeAreaView style={s.tela}>
      <ScrollView
        contentContainerStyle={s.conteudo}
        keyboardShouldPersistTaps="handled"
      >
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
              <Text style={s.avatarLetra}>
                {inicial(editando ? nome : usuario.nome)}
              </Text>
            </View>
            <View style={s.linhaTexto}>
              {editando ? (
                <TextInput
                  testID="c6-nome-campo"
                  value={nome}
                  onChangeText={(v) => {
                    setNome(v);
                    setErroNome(null);
                  }}
                  placeholder={t.c3.nomePlaceholder}
                  placeholderTextColor={cor.cinza500}
                  accessibilityLabel={t.c3.nomePergunta}
                  autoFocus
                  autoCapitalize="words"
                  autoComplete="given-name"
                  maxLength={20}
                  returnKeyType="done"
                  onSubmitEditing={() => {
                    if (nomeValido(nome)) void guardarNome();
                  }}
                  style={[s.campoNome, aviso && s.campoErro]}
                />
              ) : (
                <Text style={s.nome} testID="c6-nome">
                  {usuario.nome}
                </Text>
              )}
              <Text style={s.sub} testID="c6-telefone">
                {telefoneLocal(usuario.telefone)}
              </Text>
            </View>
            {editando ? (
              <BotaoAcao
                titulo={t.c4.botao}
                onPress={guardarNome}
                desligado={!nomeValido(nome) || nome.trim() === usuario.nome}
                avisoSemSinal={null}
                estilo={s.guardar}
                testID="c6-guardar-nome"
              />
            ) : (
              <Pressable
                testID="c6-cambiar-nome"
                accessibilityRole="button"
                accessibilityLabel={`${t.c6.cambiar} ${usuario.nome ?? ""}`}
                onPress={editarNome}
                style={({ pressed }) => [s.mudar, pressed && { opacity: 0.7 }]}
              >
                <Text style={s.mudarTexto}>{t.c6.cambiar}</Text>
              </Pressable>
            )}
          </View>
          {editando && aviso && (
            <Text style={s.erro} testID="c6-erro-nome">
              {aviso}
            </Text>
          )}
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
          <Item
            testID="c6-reportar"
            icone="bandeira"
            titulo={t.c6.reportarViaje}
            seta
            onPress={() => setVerViagens(true)}
          />
          <Item
            testID="c6-terminos"
            titulo={t.c6.terminos}
            seta
            onPress={() => abrirWeb("terminos")}
          />
          <Item
            testID="c6-escribenos"
            titulo={t.c6.escribenos}
            seta
            desligado={!whatsapp}
            onPress={() => whatsapp && void Linking.openURL(whatsapp)}
          />
          <Item
            testID="c6-cerrar-sesion"
            icone="sair"
            titulo={t.c6.cerrarSesion}
            onPress={() => setConfirmarSaida(true)}
          />
          <Item
            testID="c6-borrar"
            titulo={t.c6.borrarCuenta}
            perigo
            ultimo
            onPress={() => {
              setFalhaBorrar(null);
              setBorrar("confirmar");
            }}
          />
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

      <Dialogo
        visivel={borrar === "confirmar"}
        titulo={t.c6.borrar.titulo}
        texto={falhaBorrar ?? t.c6.borrar.texto}
        botoes={[
          { titulo: t.c6.borrar.sim, variante: "perigo", onPress: apagar },
          {
            titulo: t.c6.borrar.cancelar,
            local: true,
            onPress: () => setBorrar(null),
          },
        ]}
        onFechar={() => setBorrar(null)}
      />

      <Dialogo
        visivel={borrar === "pendente"}
        titulo={t.c6.borrar.pendente}
        botoes={[
          {
            titulo: t.c6.borrar.entendido,
            local: true,
            onPress: () => setBorrar(null),
          },
        ]}
        onFechar={() => setBorrar(null)}
      />

      <Modal
        transparent
        visible={verViagens}
        animationType="slide"
        onRequestClose={() => setVerViagens(false)}
      >
        <Pressable
          style={s.fundo}
          onPress={() => setVerViagens(false)}
          accessibilityLabel={t.chofer.conta.cerrar}
        >
          <Pressable
            style={s.folha}
            accessibilityRole="none"
            onPress={() => {}}
          >
            <View style={s.alca} />
            <Text style={s.folhaTitulo}>{t.c6.reportarViaje}</Text>
            {viagens.isPending ? (
              <ActivityIndicator style={s.carregando} color={cor.preto} />
            ) : viagens.isError ? (
              <Text style={s.folhaVazia}>{t.geral.erroServidor}</Text>
            ) : viagens.data.length === 0 ? (
              <Text style={s.folhaVazia} testID="c6-sem-viagens">
                {t.chofer.conta.semViagens}
              </Text>
            ) : (
              <ScrollView style={s.lista}>
                {viagens.data.map((v) => (
                  <Pressable
                    key={v.apartado_id}
                    testID={`c6-viagem-${v.apartado_id}`}
                    accessibilityRole="button"
                    onPress={() => reportar(v.apartado_id)}
                    style={({ pressed }) => [
                      s.viagem,
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text style={s.viagemTexto} numberOfLines={1}>
                      {rotuloViagem(v)}
                    </Text>
                    <Seta />
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

/** › à direita do item (o "back" do kit, virado). */
function Seta() {
  return (
    <View style={s.seta}>
      <Icone nome="back" cor={cor.cinza500} tamanho={22} traco={2.2} />
    </View>
  );
}

function Item({
  testID,
  icone,
  titulo,
  seta,
  perigo,
  ultimo,
  desligado,
  onPress,
}: {
  testID: string;
  /** PROVISÓRIO: documento, telefone e lixeira pedidos à base; até lá, só o espaço */
  icone?: NomeIcone;
  titulo: string;
  seta?: boolean;
  perigo?: boolean;
  ultimo?: boolean;
  desligado?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: desligado }}
      disabled={desligado}
      onPress={onPress}
      style={({ pressed }) => [
        s.item,
        ultimo && s.itemUltimo,
        desligado && { opacity: 0.45 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={s.itemIcone}>
        {icone && (
          <Icone nome={icone} cor={perigo ? cor.vermelho : cor.cinza500} />
        )}
      </View>
      <Text style={[s.itemTexto, perigo && s.itemPerigo]}>{titulo}</Text>
      {seta && <Seta />}
    </Pressable>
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
  campoNome: {
    fontSize: 19,
    fontWeight: "700",
    color: cor.preto,
    backgroundColor: cor.branco,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: cor.azul,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  campoErro: { borderColor: cor.vermelho },
  erro: { fontSize: 15, color: cor.vermelho, paddingBottom: 10 },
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
  guardar: { width: 110 },
  menu: { marginTop: 12 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    height: 58,
    borderBottomWidth: 1,
    borderBottomColor: cor.cinza200,
  },
  itemUltimo: { borderBottomWidth: 0 },
  itemIcone: { width: 24, alignItems: "center" },
  itemTexto: { flex: 1, fontSize: 18, fontWeight: "500", color: cor.preto },
  itemPerigo: { fontWeight: "700", color: cor.vermelho },
  seta: { transform: [{ rotate: "180deg" }] },
  versao: {
    textAlign: "center",
    fontSize: 14,
    color: cor.cinza500,
    paddingBottom: 30,
  },
  fundo: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  folha: {
    backgroundColor: cor.branco,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: espaco.margem,
    paddingTop: 10,
    paddingBottom: 30,
    maxHeight: "70%",
  },
  alca: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: cor.cinza200,
    marginBottom: 14,
  },
  folhaTitulo: {
    fontSize: 22,
    lineHeight: 27,
    fontWeight: "700",
    color: cor.preto,
    marginBottom: 6,
  },
  folhaVazia: {
    fontSize: 17,
    lineHeight: 23,
    color: cor.cinza500,
    paddingVertical: 18,
  },
  carregando: { paddingVertical: 24 },
  lista: { flexGrow: 0 },
  viagem: {
    flexDirection: "row",
    alignItems: "center",
    height: 58,
    borderBottomWidth: 1,
    borderBottomColor: cor.cinza200,
  },
  viagemTexto: { flex: 1, fontSize: 18, fontWeight: "500", color: cor.preto },
});
