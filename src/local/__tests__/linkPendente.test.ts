import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  apagarLinkPendente,
  gravarLinkPendente,
  lerLinkPendente,
  VALIDADE_LINK_MS,
} from "../linkPendente";

jest.mock("@react-native-async-storage/async-storage", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- mock oficial do pacote
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const ID = "3ed6eee0-489d-43dd-84b3-524b91e6f3ef";
const AGORA = Date.parse("2026-12-10T12:00:00Z");

beforeEach(() => AsyncStorage.clear());

describe("link_pendente", () => {
  it("grava o id e lê dentro de 24 h; apagar esquece", async () => {
    await gravarLinkPendente(ID, AGORA);
    expect(await lerLinkPendente(AGORA + 1000)).toBe(ID);
    expect(await lerLinkPendente(AGORA + VALIDADE_LINK_MS + 1)).toBeNull();
    await apagarLinkPendente();
    expect(await lerLinkPendente(AGORA)).toBeNull();
  });

  it("não grava id que não é uuid; lixo no disco vale nada", async () => {
    await gravarLinkPendente("../t/x", AGORA);
    expect(await lerLinkPendente(AGORA)).toBeNull();
    await AsyncStorage.setItem("link_pendente", "{");
    expect(await lerLinkPendente(AGORA)).toBeNull();
  });
});
