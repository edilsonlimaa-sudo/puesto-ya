// Cartão "Te espera María" da CH3, sem mapa na v1 (spec CH3; ch3-te-espera.png,
// ch3-no-aparece.png, ch3-menu-apartado.png; D-056, D-060).
// O 1º (o mais perto, ou o que não aparece) é grande; a partir do 2º, uma linha só.
// No embarque (D-077): "María en vivo" / "Última ubicación" e o [Aquí estoy] a ≤ 150 m.
// D-087: a ≤ 150 m, [María se montó] amarelo (o mesmo do toque no assento, com Deshacer),
// o [Aquí estoy] de contorno embaixo e, com o minuto dela correndo, a dica do "No estaba".
// Foto dela à esquerda (D-081, PY-324): o caminho só vem com o apartado ativo; sem foto,
// a inicial. Nunca na CH2.
import { router } from "expo-router";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import type { ApartadoChofer } from "@/api/tipos";
import { rpc } from "@/api/rpc";
import { BotaoAcao, useSemSinal } from "@/componentes/BotaoAcao";
import { FotoPerfil } from "@/componentes/FotoPerfil";
import { Icone } from "@/componentes/Icone";
import { cor } from "@/componentes/tema";
import { repetirApartado } from "@/servicos/rodar";
import { t } from "@/textos/es";
import { avisos } from "@/textos/es/avisos";
import { aDistancia } from "@/textos/formato";

import {
  AVISADA_MS,
  chegou,
  fotoAtiva,
  type ModoCartao,
  podeAquiEstoy,
  podeSeMonto,
  temDicaNoEstaba,
} from "./regrasApartado";
import { useEmbarqueCH3 } from "./useEmbarqueCH3";

const tx = t.chofer.ch3;

interface Props {
  a: ApartadoChofer;
  modo: ModoCartao;
  /** ⋮ [No voy a poder pasar]: a tela pergunta antes */
  aoNaoVouPoder: () => void;
  /** link "No estaba" do modo `esperando` (chama o servidor) */
  aoNoEstaba: () => Promise<unknown>;
  /** [María se montó] (D-087): a tela fecha o apartado como no toque do assento */
  aoSeMonto: () => void;
}

export function CartaoApartado({
  a,
  modo,
  aoNaoVouPoder,
  aoNoEstaba,
  aoSeMonto,
}: Props) {
  const perto = chegou(a);
  const linha1 = tx.teEspera(a.nome, a.puestos);
  if (modo === "naoAparece") {
    return (
      <View style={s.cartao} testID="ch3-no-aparece">
        <View style={s.topo}>
          <Foto a={a} tamanho={48} />
          <Text style={[s.linha1, s.flex]} numberOfLines={1}>
            {linha1}
          </Text>
        </View>
        <Text style={s.naoAparece}>{avisos.a7(a.nome)}</Text>
        <Text style={s.ondeCinza} numberOfLines={3}>
          {[a.esquina_nome, a.referencia].filter(Boolean).join(" · ")}
        </Text>
      </View>
    );
  }
  return (
    <View style={s.cartao} testID="ch3-cartao">
      <View style={s.topo}>
        <Foto a={a} tamanho={48} />
        <Text style={[s.linha1, s.flex]} numberOfLines={1}>
          {perto ? tx.llegaste(a.nome) : linha1}
        </Text>
        <BotaoMenu apartadoId={a.id} aoNaoVouPoder={aoNaoVouPoder} />
      </View>
      {a.esquina_nome && (
        <Text style={s.esquina} numberOfLines={2}>
          {a.esquina_nome}
        </Text>
      )}
      {a.referencia && (
        <View style={s.ref}>
          <Icone nome="pin" cor={cor.preto} tamanho={20} traco={2.4} />
          <Text style={s.refTexto} numberOfLines={2}>
            {a.referencia}
          </Text>
        </View>
      )}
      <LinhaEmbarque a={a} />
      {podeSeMonto(a) && (
        <BotaoAcao
          testID="ch3-se-monto"
          titulo={tx.seMonto(a.nome)}
          variante="chofer"
          avisoSemSinal={null}
          estilo={s.seMonto}
          onPress={aoSeMonto}
        />
      )}
      {podeAquiEstoy(a) && <AquiEstoy a={a} />}
      {temDicaNoEstaba(a) && (
        <Text style={s.dica} testID="ch3-dica-no-estaba">
          {tx.dicaNoEstaba(a.nome)}
        </Text>
      )}
      <View style={s.rodape}>
        <Pressable
          testID="ch3-repetir"
          accessibilityRole="button"
          onPress={() => repetirApartado(a)}
          style={({ pressed }) => [s.repetir, pressed && { opacity: 0.8 }]}
        >
          <Icone nome="voz" cor={cor.amarelo} tamanho={22} traco={2.4} />
          <Text style={s.repetirTexto}>{tx.repetir}</Text>
        </Pressable>
        {!perto && a.distancia_m !== null && (
          <Text style={s.distancia} testID="ch3-distancia">
            {aDistancia(a.distancia_m)}
          </Text>
        )}
      </View>
      {modo === "esperando" && <LinkNoEstaba aoTocar={aoNoEstaba} />}
    </View>
  );
}

/** Foto dela (D-081): só com o apartado aberto; sem foto ou sem link, a inicial. */
function Foto({ a, tamanho }: { a: ApartadoChofer; tamanho: number }) {
  return (
    <FotoPerfil caminho={fotoAtiva(a)} nome={a.nome ?? ""} tamanho={tamanho} />
  );
}

/** "María en vivo" (bolinha verde) ou "Última ubicación hace 20 s", só no embarque. */
function LinhaEmbarque({ a }: { a: ApartadoChofer }) {
  const e = useEmbarqueCH3([a.id])[a.id];
  if (!e) return null;
  const vivo = e.tipo === "vivo";
  return (
    <View style={s.embarque} testID="ch3-embarque">
      <View style={[s.embarquePonto, !vivo && s.embarquePontoVelho]} />
      <Text style={[s.embarqueTexto, !vivo && s.embarqueTextoVelho]}>
        {vivo ? tx.enVivo(a.nome) : tx.ultimaUbicacionHa(e.segundos)}
      </Text>
    </View>
  );
}

/** [Aquí estoy] → B11 para ela; depois, "Le avisamos a María" por 30 s. */
function AquiEstoy({ a }: { a: ApartadoChofer }) {
  const [avisadaEm, setAvisadaEm] = useState<number | null>(null);
  useEffect(() => {
    if (avisadaEm === null) return;
    const id = setTimeout(() => setAvisadaEm(null), AVISADA_MS);
    return () => clearTimeout(id);
  }, [avisadaEm]);
  if (avisadaEm !== null)
    return (
      <View style={s.avisada} testID="ch3-avisada">
        <Icone nome="check" cor={cor.verde} tamanho={22} traco={2.6} />
        <Text style={s.avisadaTexto}>{tx.avisada(a.nome)}</Text>
      </View>
    );
  return (
    <BotaoAcao
      testID="ch3-aqui-estoy"
      titulo={tx.aquiEstoy}
      variante="contorno"
      onPress={async () => {
        const r = await rpc.aquiEstoy(a.id);
        if (r.ok || r.erro === "limite") setAvisadaEm(Date.now());
      }}
    />
  );
}

/** "Ana · Cerca de Av. Bolívar · a 800 m" */
export function CartaoCompacto({
  a,
  aoNaoVouPoder,
}: Pick<Props, "a" | "aoNaoVouPoder">) {
  const partes = [
    a.nome ?? tx.teEspera(null, a.puestos),
    a.esquina_nome,
    chegou(a) || a.distancia_m === null ? null : aDistancia(a.distancia_m),
  ].filter(Boolean);
  return (
    <View style={s.compacto} testID="ch3-cartao-compacto">
      <Foto a={a} tamanho={30} />
      <Text style={[s.compactoTexto, s.flex]} numberOfLines={1}>
        {partes.join(" · ")}
      </Text>
      <BotaoMenu apartadoId={a.id} aoNaoVouPoder={aoNaoVouPoder} />
    </View>
  );
}

/** Link pequeno "No estaba" até o apartado vencer (D-056). Um toque por vez. */
function LinkNoEstaba({ aoTocar }: { aoTocar: () => Promise<unknown> }) {
  const semSinal = useSemSinal();
  const [ocupado, setOcupado] = useState(false);
  return (
    <Pressable
      testID="ch3-link-no-estaba"
      accessibilityRole="button"
      accessibilityState={{ disabled: semSinal || ocupado, busy: ocupado }}
      disabled={semSinal || ocupado}
      hitSlop={12}
      onPress={async () => {
        setOcupado(true);
        try {
          await aoTocar();
        } finally {
          setOcupado(false);
        }
      }}
      style={[s.link, (semSinal || ocupado) && { opacity: 0.45 }]}
    >
      <Text style={s.linkTexto}>{avisos.botoes.noEstaba}</Text>
    </Pressable>
  );
}

/** ⋮ do cartão: menu escuro com "No voy a poder pasar" e "Reportar" (C7). */
function BotaoMenu({
  apartadoId,
  aoNaoVouPoder,
}: {
  apartadoId: string;
  aoNaoVouPoder: () => void;
}) {
  const ref = useRef<ComponentRef<typeof Pressable>>(null);
  const { width } = useWindowDimensions();
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const itens = [
    {
      testID: "ch3-no-voy",
      icone: "proibido" as const,
      titulo: tx.noVoyAPoder,
      onPress: aoNaoVouPoder,
    },
    {
      testID: "ch3-reportar",
      icone: "bandeira" as const,
      titulo: tx.reportar,
      onPress: () =>
        router.push({
          pathname: "/cuenta/reportar",
          params: { apartado: apartadoId },
        }),
    },
  ];
  return (
    <>
      <Pressable
        ref={ref}
        testID="ch3-menu"
        accessibilityRole="button"
        accessibilityLabel={tx.masOpciones}
        hitSlop={8}
        onPress={() =>
          ref.current?.measureInWindow((x, y, w, h) =>
            setPos({ top: y + h, right: Math.max(8, width - x - w) }),
          )
        }
        style={({ pressed }) => [s.menuBotao, pressed && { opacity: 0.6 }]}
      >
        <Icone nome="opcoes" cor={cor.preto} tamanho={24} traco={2.4} />
      </Pressable>
      <Modal
        transparent
        visible={pos !== null}
        animationType="fade"
        onRequestClose={() => setPos(null)}
      >
        <Pressable
          style={s.menuFundo}
          onPress={() => setPos(null)}
          accessibilityLabel={t.chofer.conta.cerrar}
        >
          {pos && (
            <View style={[s.menu, pos]}>
              {itens.map((it, i) => (
                <Pressable
                  key={it.testID}
                  testID={it.testID}
                  accessibilityRole="button"
                  onPress={() => {
                    setPos(null);
                    it.onPress();
                  }}
                  style={({ pressed }) => [
                    s.item,
                    i > 0 && s.itemDivisor,
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Icone
                    nome={it.icone}
                    cor={cor.branco}
                    tamanho={24}
                    traco={2.2}
                  />
                  <Text style={s.itemTexto}>{it.titulo}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </Pressable>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  cartao: {
    backgroundColor: cor.branco,
    borderRadius: 28,
    padding: 18,
    gap: 10,
  },
  topo: { flexDirection: "row", alignItems: "center", gap: 8 },
  linha1: { fontSize: 16, fontWeight: "600", color: cor.cinza500 },
  esquina: {
    fontSize: 30,
    lineHeight: 33,
    fontWeight: "700",
    letterSpacing: -1,
    color: cor.preto,
  },
  naoAparece: {
    fontSize: 34,
    lineHeight: 38,
    fontWeight: "700",
    letterSpacing: -1.4,
    color: cor.preto,
  },
  ondeCinza: { fontSize: 17, lineHeight: 22, color: cor.cinza500 },
  ref: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: cor.amarelo,
    borderRadius: 14,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  refTexto: {
    flexShrink: 1,
    fontSize: 18,
    fontWeight: "800",
    color: cor.preto,
  },
  rodape: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  repetir: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: cor.preto,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  repetirTexto: { fontSize: 17, fontWeight: "800", color: cor.branco },
  distancia: {
    fontSize: 38,
    fontWeight: "700",
    letterSpacing: -1.4,
    color: cor.preto,
  },
  embarque: { flexDirection: "row", alignItems: "center", gap: 8 },
  embarquePonto: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: cor.verde,
  },
  embarquePontoVelho: { backgroundColor: cor.cinza500 },
  embarqueTexto: { fontSize: 18, fontWeight: "800", color: cor.verde },
  embarqueTextoVelho: { color: cor.cinza500 },
  avisada: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
  },
  avisadaTexto: { fontSize: 18, fontWeight: "800", color: cor.preto },
  seMonto: { marginTop: 4 },
  dica: { fontSize: 15, lineHeight: 20, color: cor.cinza500 },
  link: { alignSelf: "flex-end", paddingVertical: 4 },
  linkTexto: {
    fontSize: 15,
    fontWeight: "700",
    color: cor.cinza500,
    textDecorationLine: "underline",
  },
  compacto: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: cor.branco,
    borderRadius: 18,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 8,
  },
  compactoTexto: { fontSize: 16, fontWeight: "700", color: cor.preto },
  menuBotao: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: cor.cinza100,
  },
  menuFundo: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  menu: {
    position: "absolute",
    backgroundColor: cor.noite2,
    borderRadius: 24,
    paddingVertical: 6,
    minWidth: 240,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 18,
    paddingHorizontal: 22,
  },
  itemDivisor: { borderTopWidth: 1, borderTopColor: cor.noite3 },
  itemTexto: { fontSize: 19, fontWeight: "700", color: cor.branco },
});
