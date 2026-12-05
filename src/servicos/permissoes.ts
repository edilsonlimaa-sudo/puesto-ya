// Adaptador das permissões da C5 (spec C5; arq §9.4). A tela só lê estados normalizados
// de @/estado/preparar. Na web (prévia) não há permissões do Android: um simulador em
// memória concede o que for pedido, para o fluxo poder ser conferido no navegador.
import * as Battery from "expo-battery";
import * as Device from "expo-device";
import * as IntentLauncher from "expo-intent-launcher";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import * as Speech from "expo-speech";
import { Linking, Platform } from "react-native";

import type {
  OtimizacaoBateria,
  PermAvisos,
  PermLocalizacao,
} from "@/estado/preparar";

const web = Platform.OS === "web";
const android = Platform.OS === "android";

// --- simulador da web -------------------------------------------------------
const simulado: { localizacao: PermLocalizacao; avisos: PermAvisos } = {
  localizacao: "naoPerguntada",
  avisos: "naoPerguntada",
};

// --- localização ------------------------------------------------------------
function normalizarLocalizacao(
  r: Location.LocationPermissionResponse,
): PermLocalizacao {
  if (r.status === Location.PermissionStatus.GRANTED) {
    // No Android 12+ a pessoa pode dar só a aproximada ("coarse").
    return r.android?.accuracy === "coarse" ? "aproximada" : "precisa";
  }
  if (r.status === Location.PermissionStatus.DENIED) return "negada";
  return "naoPerguntada";
}

export async function lerLocalizacao(): Promise<PermLocalizacao> {
  if (web) return simulado.localizacao;
  try {
    return normalizarLocalizacao(
      await Location.getForegroundPermissionsAsync(),
    );
  } catch {
    return "naoPerguntada";
  }
}

/** Só "durante o uso": a C5 nunca pede "todo el tiempo" (T-2). */
export async function pedirLocalizacao(): Promise<PermLocalizacao> {
  if (web) return (simulado.localizacao = "precisa");
  try {
    return normalizarLocalizacao(
      await Location.requestForegroundPermissionsAsync(),
    );
  } catch {
    return lerLocalizacao();
  }
}

// --- avisos -----------------------------------------------------------------
function normalizarAvisos(
  r: Notifications.NotificationPermissionsStatus,
): PermAvisos {
  if (r.granted) return "concedida";
  if (r.status === Notifications.PermissionStatus.DENIED) return "negada";
  return "naoPerguntada";
}

export async function lerAvisos(): Promise<PermAvisos> {
  if (web) return simulado.avisos;
  try {
    return normalizarAvisos(await Notifications.getPermissionsAsync());
  } catch {
    return "naoPerguntada";
  }
}

export async function pedirAvisos(): Promise<PermAvisos> {
  if (web) return (simulado.avisos = "concedida");
  try {
    // Android 13+: o pedido só aparece se já existe um canal. Cria o `avisos`
    // com o ID e a importância da spec §3 (o PY-055 cria os outros).
    if (android) {
      await Notifications.setNotificationChannelAsync("avisos", {
        name: "Avisos",
        importance: AndroidImportance.HIGH,
      });
    }
    return normalizarAvisos(await Notifications.requestPermissionsAsync());
  } catch {
    return lerAvisos();
  }
}

// --- bateria ----------------------------------------------------------------
/** true = otimização ligada; null = não dá para checar (fora do Android). */
export async function lerBateria(): Promise<OtimizacaoBateria> {
  if (!android) return null;
  try {
    return await Battery.isBatteryOptimizationEnabledAsync();
  } catch {
    return null;
  }
}

export function nomeFabricante(): string | null {
  return Device.manufacturer;
}

/** Sem `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` (restrita): abre a lista do Android. */
export async function abrirAjusteBateria(): Promise<void> {
  if (!android) return;
  try {
    await IntentLauncher.startActivityAsync(
      IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS,
    );
  } catch {
    await abrirAjustesApp();
  }
}

// --- ajustes ----------------------------------------------------------------
export async function abrirAjustesApp(): Promise<void> {
  if (web) return;
  try {
    await Linking.openSettings();
  } catch {
    // sem tela de ajustes: nada a fazer
  }
}

export async function abrirAjustesVoz(): Promise<void> {
  if (!android) return;
  try {
    await IntentLauncher.startActivityAsync(
      "com.android.settings.TTS_SETTINGS",
    );
  } catch {
    await abrirAjustesApp();
  }
}

// --- voz --------------------------------------------------------------------
/** Voz em espanhol instalada? null quando o aparelho não diz (lista vazia). */
export async function temVozEspanhol(): Promise<boolean | null> {
  try {
    const vozes = await Speech.getAvailableVoicesAsync();
    if (vozes.length === 0) return null;
    return vozes.some((v) => v.language.toLowerCase().startsWith("es"));
  } catch {
    return null;
  }
}

export function falar(frase: string): void {
  Speech.stop();
  Speech.speak(frase, { language: "es-US" });
}
