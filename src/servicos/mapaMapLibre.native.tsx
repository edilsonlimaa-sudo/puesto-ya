// Mapa de verdade (PY-086): MapLibre + estilo vetorial do OpenFreeMap, sem chave.
// Só no dev build / loja Android (`temNativo`); mapa.tsx carrega este arquivo com
// require preguiçoso, então o Expo Go nunca avalia o módulo nativo. Na web o
// bundler pega mapaMapLibre.tsx (que não importa o MapLibre).
// Cache: só o automático do MapLibre; nada é baixado de propósito (D-058).
// Câmera: quem decide é o diretor de câmera (D-097, useDiretorCamera); aqui só se
// aplica o movimento. O mapa nunca é recriado para mudar o zoom.
import {
  Camera,
  Map as MapLibreMap,
  Marker,
  type CameraRef,
  type ViewStateChangeEvent,
} from "@maplibre/maplibre-react-native";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
} from "react-native";

import { cor } from "@/componentes/tema";

import { carregarEstilo, type EstiloMapa } from "./estiloMapa";
import type { PropsMapa } from "./mapa";
import { DESLOCAMENTO_ZOOM_MAPLIBRE, type Vista } from "./mapaCamera";
import {
  chaveMarcador,
  deLngLat,
  mesmoCentro,
  ordenarMarcadores,
  paraLngLat,
} from "./mapaLogica";
import { ZOOM_MAX, ZOOM_MIN } from "./mapaTiles";
import { AtribuicaoOsm, MarcadorVisual } from "./mapaVisuais";
import { useDiretorCamera } from "./useDiretorCamera";

/** Ir para outro lugar pedido pela tela (P2: chegou o GPS, voltou à esquina). */
const DURACAO_IR_PARA = 600;
/** Do país para a rua (5+ níveis): mais tempo, para não parecer um salto. */
const DURACAO_IR_LONGE = 1_200;

export function MapaMapLibre({
  centro,
  zoom = 16,
  marcadores = [],
  aoMoverInicio,
  aoMoverFim,
  aoFalhar,
  enquadrar,
  style,
}: PropsMapa) {
  const camera = useRef<CameraRef>(null);
  const [tamanho, setTamanho] = useState({ largura: 0, altura: 0 });
  // Onde o mapa está, ou para onde a câmera já está indo. Atualizado a cada parada.
  const vista = useRef<Vista>({ centro, zoom });
  const jaEnquadrou = useRef(false);
  const dedo = useRef(false);
  const avisouFalha = useRef(false);
  // D-097: o liberty sem paradas de ônibus nem prédios 3D (ou a URL, se falhar)
  const [estilo, setEstilo] = useState<EstiloMapa | null>(null);
  useEffect(() => {
    let vivo = true;
    void carregarEstilo().then((e) => {
      if (vivo) setEstilo(e);
    });
    return () => {
      vivo = false;
    };
  }, []);

  const irPara = (v: Vista, duracao: number) => {
    vista.current = v;
    camera.current?.easeTo({
      center: paraLngLat(v.centro),
      zoom: v.zoom,
      duration: duracao,
      easing: duracao > 0 ? "ease" : undefined,
    });
  };

  // A tela manda o mapa para outro lugar (ex.: voltar ao GPS) mudando `centro`/`zoom`.
  const aoMudarCentro = useEffectEvent(() => {
    // com enquadramento, quem manda na câmera é o diretor (D-097)
    if (enquadrar) return;
    const alvo = { centro: { lat: centro.lat, lng: centro.lng }, zoom };
    const v = vista.current;
    if (mesmoCentro(alvo.centro, v.centro) && alvo.zoom === v.zoom) return;
    const longe = Math.abs(alvo.zoom - v.zoom) >= 3;
    irPara(alvo, longe ? DURACAO_IR_LONGE : DURACAO_IR_PARA);
  });
  useEffect(() => {
    aoMudarCentro();
  }, [centro.lat, centro.lng, zoom]);

  // D-086/D-097: enquadramento pedido pela tela, com o diretor de câmera.
  useDiretorCamera({
    enquadrar,
    marcadores,
    // só depois de o mapa existir (o estilo chegou), para o 1º quadro valer
    tela: estilo !== null ? tamanho : { largura: 0, altura: 0 },
    vistaAtual: () => (jaEnquadrou.current ? vista.current : null),
    mover: ({ vista: v, duracao }) => {
      jaEnquadrou.current = true;
      irPara(v, duracao);
    },
    // blocos de 512 px: a conta (256 px) anda 1 nível à frente do MapLibre
    deslocamentoZoom: DESLOCAMENTO_ZOOM_MAPLIBRE,
  });

  const aoComecar = (e: NativeSyntheticEvent<ViewStateChangeEvent>) => {
    if (!e.nativeEvent.userInteraction) return;
    dedo.current = true;
    aoMoverInicio?.();
  };

  const aoParar = (e: NativeSyntheticEvent<ViewStateChangeEvent>) => {
    vista.current = {
      centro: deLngLat(e.nativeEvent.center),
      zoom: e.nativeEvent.zoom,
    };
    // só avisa a tela quando foi o dedo (inclui o deslize que continua sozinho)
    if (!dedo.current && !e.nativeEvent.userInteraction) return;
    dedo.current = false;
    aoMoverFim?.(vista.current.centro);
  };

  const aoErro = () => {
    if (avisouFalha.current) return;
    avisouFalha.current = true;
    aoFalhar?.();
  };

  return (
    <View
      style={[estilos.caixa, style]}
      onLayout={(e: LayoutChangeEvent) =>
        setTamanho({
          largura: e.nativeEvent.layout.width,
          altura: e.nativeEvent.layout.height,
        })
      }
    >
      {estilo !== null && (
        <MapLibreMap
          style={StyleSheet.absoluteFill}
          mapStyle={estilo}
          // A atribuição completa do estilo (OpenFreeMap, OpenMapTiles) fica no "i";
          // o "© OpenStreetMap contributors" fica sempre à vista (AtribuicaoOsm).
          attribution
          attributionPosition={{ bottom: 4, left: 4 }}
          logo={false}
          compass={false}
          scaleBar={false}
          touchRotate={false}
          touchPitch={false}
          onRegionWillChange={aoComecar}
          onRegionDidChange={aoParar}
          onDidFailLoadingMap={aoErro}
        >
          <Camera
            ref={camera}
            initialViewState={{ center: paraLngLat(centro), zoom }}
            minZoom={ZOOM_MIN}
            maxZoom={ZOOM_MAX}
          />
          {ordenarMarcadores(marcadores).map((m) => (
            <Marker
              // D-100: o Marker não tem zIndex e o Android não reordena as views; a
              // key nova remonta o carro em foco por último e o "Tú" depois dele
              key={chaveMarcador(m, marcadores)}
              id={m.id}
              lngLat={paraLngLat(m.coord)}
              anchor="center"
            >
              <MarcadorVisual m={m} />
            </Marker>
          ))}
        </MapLibreMap>
      )}
      <AtribuicaoOsm />
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { overflow: "hidden", backgroundColor: cor.cinza100 },
});
