// C5 · Prepara tu teléfono (spec C5, §9; telas c5-prepara-chofer.png e c5-aviso-ubicacion.png).
// Chofer: Ubicación (precisa), Avisos, Ahorro de batería (essenciais) e Voz.
// Passageiro: Ubicación e Avisos, os dois puláveis (D-044).
// Relê as permissões ao voltar dos ajustes. A C5 é do aparelho (arq §2.3).
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { queryClient, useEstado } from "@/api/consultas";
import { AvisoUbicacion } from "@/componentes/AvisoUbicacion";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { Icone, type NomeIcone } from "@/componentes/Icone";
import { cor, espaco, texto } from "@/componentes/tema";
import { gravarC5Ok } from "@/local/c5";
import {
  choferPronto,
  type EstadoPasso,
  fabricante,
  mostraYaLoHice,
  type OtimizacaoBateria,
  passoAvisos,
  passoBateria,
  passoLocalizacao,
  type PermAvisos,
  type PermLocalizacao,
  resultadoPermissao,
} from "@/estado/preparar";
import { registrarEvento } from "@/servicos/eventos";
import {
  abrirAjusteBateria,
  abrirAjustesApp,
  abrirAjustesVoz,
  falar,
  lerAvisos,
  lerBateria,
  lerLocalizacao,
  nomeFabricante,
  pedirAvisos,
  pedirLocalizacao,
  temVozEspanhol,
} from "@/servicos/permissoes";
import { t } from "@/textos/es";

interface Leitura {
  localizacao: PermLocalizacao;
  avisos: PermAvisos;
  bateria: OtimizacaoBateria;
  voz: boolean | null;
}

async function lerTudo(): Promise<Leitura> {
  const [localizacao, avisos, bateria, voz] = await Promise.all([
    lerLocalizacao(),
    lerAvisos(),
    lerBateria(),
    temVozEspanhol(),
  ]);
  return { localizacao, avisos, bateria, voz };
}

export default function C5() {
  const papel = useEstado().data?.usuario.papel ?? "passageiro";
  const chofer = papel === "chofer";
  // Relê ao voltar dos ajustes do Android (spec C5, Regras): o focusManager
  // segue o AppState (api/consultas.ts).
  const { data: leitura, refetch } = useQuery({
    queryKey: ["permissoes"],
    queryFn: lerTudo,
    staleTime: 0,
    refetchOnWindowFocus: "always",
  });
  const [yaLoHice, setYaLoHice] = useState(false);
  const [aviso, setAviso] = useState(false);
  const marca = fabricante(nomeFabricante());

  const reler = () => refetch();

  useEffect(() => {
    void registrarEvento("cadastro_passo", { tela: "C5", acao: "vista" });
  }, []);

  if (!leitura) return <SafeAreaView style={s.tela} />;

  const loc = passoLocalizacao(leitura.localizacao, papel);
  const avi = passoAvisos(leitura.avisos);
  const bat = passoBateria(leitura.bateria, marca, yaLoHice);
  const pronto = chofer
    ? choferPronto({ localizacao: loc, avisos: avi, bateria: bat })
    : loc === "feito" && avi === "feito";
  const textos = chofer ? t.c5.chofer : t.c5.passageiro;

  async function permitirLocalizacao() {
    setAviso(false);
    const r = await pedirLocalizacao();
    void registrarEvento("permissao", {
      tipo: "localizacao",
      resultado: resultadoPermissao(r),
    });
    await reler();
    return r;
  }

  async function cambiarParaPrecisa() {
    // Android 12+: pedir de novo mostra a troca para a precisa; se não mostrar, ajustes.
    const r = await permitirLocalizacao();
    if (r === "aproximada") await abrirAjustesApp();
  }

  async function permitirAvisos() {
    const r = await pedirAvisos();
    void registrarEvento("permissao", {
      tipo: "avisos",
      resultado: resultadoPermissao(r),
    });
    await reler();
  }

  async function concluir() {
    if (!chofer) {
      // passo não feito é pulado (spec §6: resultado "pulada")
      if (loc === "pendente")
        void registrarEvento("permissao", {
          tipo: "localizacao",
          resultado: "pulada",
        });
      if (avi === "pendente")
        void registrarEvento("permissao", {
          tipo: "avisos",
          resultado: "pulada",
        });
    }
    const jaFeita = queryClient.getQueryData<boolean>(["c5"]) === true;
    await gravarC5Ok();
    void registrarEvento("cadastro_passo", { tela: "C5", acao: "completa" });
    // Veio da CH1/CH3 para arrumar uma permissão: volta para lá.
    if (jaFeita && router.canGoBack()) {
      router.back();
      return;
    }
    // A CH1 aceita a C5 por cima (rotas.ts), então a guarda não tira daqui:
    // volta ao boot, que vai para a tela do estado.
    queryClient.setQueryData(["c5"], true);
    router.replace("/");
  }

  return (
    <SafeAreaView style={s.tela}>
      <ScrollView contentContainerStyle={s.conteudo}>
        <Text style={s.titulo}>{t.c5.titulo}</Text>
        <Text style={s.subtitulo}>
          {chofer ? t.c5.subtituloChofer : t.c5.subtituloPassageiro}
        </Text>

        <View style={s.passos}>
          <Passo
            testID="c5-ubicacion"
            icone="pin"
            titulo={textos.ubicacion.titulo}
            frase={
              loc === "aproximada"
                ? t.c5.chofer.ubicacion.precisa
                : textos.ubicacion.frase
            }
            estado={loc}
            chofer={chofer}
            botao={
              loc === "aproximada"
                ? {
                    titulo: t.c5.chofer.ubicacion.cambiar,
                    onPress: cambiarParaPrecisa,
                  }
                : {
                    titulo: textos.ubicacion.botao,
                    onPress: () => setAviso(true),
                  }
            }
          />
          <Passo
            testID="c5-avisos"
            ultimo={!chofer}
            icone="bell"
            titulo={textos.avisos.titulo}
            frase={textos.avisos.frase}
            estado={avi}
            chofer={chofer}
            botao={{ titulo: textos.avisos.botao, onPress: permitirAvisos }}
          />
          {chofer && (
            <Passo
              testID="c5-bateria"
              icone="bateria"
              titulo={t.c5.chofer.bateria.titulo}
              frase={t.c5.chofer.bateria.frase}
              estado={bat}
              chofer
              botao={{
                titulo: t.c5.chofer.bateria.botao,
                onPress: abrirAjusteBateria,
              }}
            >
              {bat === "pendente" && mostraYaLoHice(leitura.bateria, marca) && (
                <>
                  {marca === "xiaomi" && (
                    <Text style={s.dica}>{t.c5.chofer.bateria.xiaomi}</Text>
                  )}
                  <Link
                    testID="c5-ya-lo-hice"
                    titulo={t.c5.chofer.bateria.yaLoHice}
                    onPress={() => setYaLoHice(true)}
                  />
                </>
              )}
            </Passo>
          )}
          {chofer && (
            <Passo
              testID="c5-voz"
              icone="voz"
              titulo={t.c5.chofer.voz.titulo}
              frase={t.c5.chofer.voz.frase}
              estado="opcional"
              chofer
              ultimo
              botao={{
                titulo: t.c5.chofer.voz.botao,
                onPress: () => falar(t.c5.chofer.voz.exemplo),
              }}
            >
              {leitura.voz === false && (
                <Text style={s.semVoz}>{t.c5.semVoz}</Text>
              )}
              <Link
                testID="c5-ajustes-voz"
                titulo={t.c5.chofer.voz.abrirAjustes}
                onPress={abrirAjustesVoz}
              />
            </Passo>
          )}
        </View>
      </ScrollView>

      <View style={s.acao}>
        {chofer && !pronto && (
          <View style={s.falta} accessibilityRole="alert">
            <Icone nome="warn" tamanho={20} cor={cor.vermelho} />
            <Text style={s.faltaTexto}>{t.c5.faltaEssencial}</Text>
          </View>
        )}
        {chofer || pronto ? (
          <BotaoAcao
            testID="c5-listo"
            local
            variante={chofer ? "chofer" : "primario"}
            titulo={t.c5.listo}
            desligado={!pronto}
            onPress={concluir}
          />
        ) : (
          <BotaoAcao
            testID="c5-ahora-no"
            local
            variante="texto"
            titulo={t.c5.ahoraNo}
            onPress={concluir}
          />
        )}
      </View>

      <AvisoUbicacion
        visivel={aviso}
        chofer={chofer}
        onEntendido={permitirLocalizacao}
        onAhoraNo={() => {
          setAviso(false);
          void registrarEvento("permissao", {
            tipo: "localizacao",
            resultado: "pulada",
          });
        }}
      />
    </SafeAreaView>
  );
}

function Passo({
  testID,
  icone,
  titulo,
  frase,
  estado,
  chofer,
  botao,
  ultimo,
  children,
}: {
  testID: string;
  icone: NomeIcone;
  titulo: string;
  frase: string;
  /** "opcional" = Voz: nunca ✓, botão cinza, sem destaque. */
  estado: EstadoPasso | "opcional";
  chofer: boolean;
  botao: { titulo: string; onPress: () => unknown };
  /** Sem linha embaixo (o último da lista). */
  ultimo?: boolean;
  children?: ReactNode;
}) {
  const feito = estado === "feito";
  const negado = estado === "negado";
  const destaque = !feito && estado !== "opcional";
  return (
    <View
      testID={testID}
      style={[
        s.passo,
        ultimo && { borderBottomWidth: 0 },
        destaque && s.passoPendente,
        destaque && !chofer && { backgroundColor: cor.azulClaro },
      ]}
    >
      <View style={[s.passoIcone, destaque && { backgroundColor: cor.branco }]}>
        <Icone
          nome={icone}
          tamanho={22}
          cor={feito ? cor.cinza500 : cor.preto}
        />
      </View>
      <View style={s.passoTexto}>
        <Text style={s.passoTitulo}>{titulo}</Text>
        <Text style={[s.passoFrase, feito && { color: cor.cinza500 }]}>
          {frase}
        </Text>
        {negado && <Text style={s.necessario}>{t.c5.necessario}</Text>}
        {children}
      </View>
      {feito ? (
        <View style={s.ok} accessibilityLabel="✓">
          <Icone nome="check" tamanho={20} cor={cor.branco} />
        </View>
      ) : (
        <BotaoPasso
          testID={`${testID}-botao`}
          titulo={negado ? t.c5.abrirAjustes : botao.titulo}
          tipo={estado === "opcional" ? "cinza" : chofer ? "amarelo" : "azul"}
          onPress={negado ? abrirAjustesApp : botao.onPress}
        />
      )}
    </View>
  );
}

function BotaoPasso({
  testID,
  titulo,
  tipo,
  onPress,
}: {
  testID: string;
  titulo: string;
  tipo: "amarelo" | "azul" | "cinza";
  onPress: () => unknown;
}) {
  const fundo = { amarelo: cor.amarelo, azul: cor.azul, cinza: cor.cinza100 }[
    tipo
  ];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={() => void onPress()}
      style={({ pressed }) => [
        s.botaoPasso,
        { backgroundColor: fundo },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Text
        style={[s.botaoPassoTexto, tipo === "azul" && { color: cor.branco }]}
      >
        {titulo}
      </Text>
    </Pressable>
  );
}

function Link({
  testID,
  titulo,
  onPress,
}: {
  testID: string;
  titulo: string;
  onPress: () => unknown;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="link"
      onPress={() => void onPress()}
      hitSlop={8}
    >
      <Text style={s.link}>{titulo}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  conteudo: { paddingHorizontal: espaco.margem, paddingTop: 60 },
  titulo: {
    fontSize: 34,
    lineHeight: 37,
    fontWeight: "700",
    letterSpacing: -1,
    color: cor.preto,
  },
  subtitulo: { ...texto.lead, color: cor.cinza500, marginTop: espaco.s2 },
  passos: { marginTop: 14 },
  passo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: cor.cinza200,
  },
  passoPendente: {
    backgroundColor: "#FFF6D1",
    marginHorizontal: -12,
    marginTop: 6,
    padding: 12,
    borderRadius: 18,
    borderBottomWidth: 0,
  },
  passoIcone: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: cor.cinza100,
  },
  passoTexto: { flex: 1, minWidth: 0 },
  passoTitulo: {
    fontSize: 17,
    lineHeight: 20,
    fontWeight: "700",
    color: cor.preto,
  },
  passoFrase: {
    fontSize: 14,
    lineHeight: 18,
    color: cor.cinza700,
    marginTop: 2,
  },
  necessario: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "600",
    color: cor.vermelho,
    marginTop: 4,
  },
  dica: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "600",
    color: cor.preto,
    marginTop: 8,
  },
  semVoz: { fontSize: 14, lineHeight: 18, color: cor.cinza700, marginTop: 6 },
  link: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "600",
    color: cor.cinza500,
    textDecorationLine: "underline",
    marginTop: 8,
  },
  ok: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: cor.verde,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 6,
  },
  botaoPasso: {
    height: 44,
    borderRadius: 14,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  botaoPassoTexto: { fontSize: 16, fontWeight: "700", color: cor.preto },
  acao: {
    paddingHorizontal: espaco.margem,
    paddingTop: espaco.s3,
    paddingBottom: 34,
  },
  falta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 12,
  },
  faltaTexto: { fontSize: 15, fontWeight: "600", color: cor.vermelho },
});
