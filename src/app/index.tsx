// Provisório até o PY-051 (rotaPara): só mostra que o app fala com o servidor.
import { StyleSheet, Text, View } from "react-native";

import { useConfig } from "@/api/consultas";

export default function Index() {
  const config = useConfig();
  return (
    <View style={styles.container}>
      <Text testID="conexao">
        {config.isPending
          ? "…"
          : config.isError
            ? `erro: ${config.error.message}`
            : `servidor ok · versao_minima ${config.data.config.versao_minima}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center" },
});
