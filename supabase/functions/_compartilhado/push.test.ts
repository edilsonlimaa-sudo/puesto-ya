import { webcrypto } from "node:crypto";

import {
  classificarErroFcm,
  corpoTrocaToken,
  jwtContaServico,
  lerContaServico,
  pemParaDer,
  tokenAindaServe,
  urlEnvioFcm,
  emLotes,
  mensagemFcm,
  segredoConfere,
  ttlSegundos,
  type AvisoFila,
} from "./push";

const aviso: AvisoFila = {
  id: 7,
  tipo: "A2",
  envelope: { aviso_id: "x", tipo: "A2", entidade_id: "ped-1", seq: 3 },
  vence_em: "2026-12-05T12:00:30Z",
  token: "tok",
};

describe("push", () => {
  it("TTL até o vence_em, nunca negativo", () => {
    const agora = Date.parse("2026-12-05T12:00:00.400Z");
    expect(ttlSegundos(aviso.vence_em, agora)).toBe(29);
    expect(ttlSegundos("2026-12-05T11:59:59Z", agora)).toBe(0);
    expect(ttlSegundos("lixo", agora)).toBe(0);
  });

  it("mensagem só com dados, alta prioridade, colapsada pela entidade", () => {
    const m = mensagemFcm("tok", aviso, 29);
    expect(m.message.android).toEqual({
      priority: "HIGH",
      ttl: "29s",
      collapse_key: "ped-1",
    });
    expect(JSON.parse(m.message.data.aviso)).toEqual(aviso.envelope);
    expect(m.message).not.toHaveProperty("notification");
  });

  it("UNREGISTERED é final; o resto tenta de novo", () => {
    const morto = {
      error: { details: [{ errorCode: "UNREGISTERED" }] },
    };
    expect(classificarErroFcm(400, morto)).toBe("UNREGISTERED");
    expect(classificarErroFcm(404, {})).toBe("UNREGISTERED");
    expect(classificarErroFcm(503, {})).toBe("FCM_503");
  });

  it("segredo e lotes", () => {
    expect(segredoConfere("abc", "abc")).toBe(true);
    expect(segredoConfere("abd", "abc")).toBe(false);
    expect(segredoConfere(null, "abc")).toBe(false);
    expect(segredoConfere("", "")).toBe(false);
    expect(emLotes([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  describe("FCM HTTP v1", () => {
    const subtle = webcrypto.subtle as unknown as SubtleCrypto;
    const b64 = (s: string) => Buffer.from(s).toString("base64");
    const deB64url = (s: string) =>
      Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

    async function contaDeTeste() {
      const par = await webcrypto.subtle.generateKey(
        {
          name: "RSASSA-PKCS1-v1_5",
          modulusLength: 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: "SHA-256",
        },
        true,
        ["sign", "verify"],
      );
      const der = Buffer.from(
        await webcrypto.subtle.exportKey("pkcs8", par.privateKey),
      ).toString("base64");
      const linhas = der.match(/.{1,64}/g)!.join("\n");
      const pem = `-----BEGIN PRIVATE KEY-----\n${linhas}\n-----END PRIVATE KEY-----\n`;
      return { par, pem };
    }

    it("lê a conta de serviço do base64; incompleta ou vazia = sem FCM", () => {
      const conta = {
        type: "service_account",
        project_id: "proj-x",
        client_email: "fcm@proj-x.iam.gserviceaccount.com",
        private_key: "-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----\n",
      };
      expect(lerContaServico(b64(JSON.stringify(conta)))).toEqual({
        project_id: "proj-x",
        client_email: conta.client_email,
        private_key: conta.private_key,
        token_uri: "https://oauth2.googleapis.com/token",
      });
      expect(lerContaServico("")).toBeNull();
      expect(lerContaServico(undefined)).toBeNull();
      expect(lerContaServico("env(FCM_CONTA_SERVICO_B64)")).toBeNull();
      expect(lerContaServico("não é base64")).toBeNull();
      expect(
        lerContaServico(b64(JSON.stringify({ ...conta, type: "authorized_user" }))),
      ).toBeNull();
      expect(
        lerContaServico(b64(JSON.stringify({ ...conta, private_key: "" }))),
      ).toBeNull();
    });

    it("JWT RS256 com o escopo do FCM, assinado pela chave", async () => {
      const { par, pem } = await contaDeTeste();
      const conta = {
        project_id: "proj-x",
        client_email: "fcm@proj-x.iam.gserviceaccount.com",
        private_key: pem,
        token_uri: "https://oauth2.googleapis.com/token",
      };
      const jwt = await jwtContaServico(conta, 1_800_000_000, subtle);
      const [cab, claims, assinatura] = jwt.split(".");
      expect(JSON.parse(deB64url(cab).toString())).toEqual({
        alg: "RS256",
        typ: "JWT",
      });
      expect(JSON.parse(deB64url(claims).toString())).toEqual({
        iss: conta.client_email,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: conta.token_uri,
        iat: 1_800_000_000,
        exp: 1_800_003_600,
      });
      expect(jwt).not.toMatch(/[+/=]/);
      const valido = await webcrypto.subtle.verify(
        "RSASSA-PKCS1-v1_5",
        par.publicKey,
        deB64url(assinatura),
        new TextEncoder().encode(`${cab}.${claims}`),
      );
      expect(valido).toBe(true);
      expect(pemParaDer(pem).length).toBeGreaterThan(1000);
    });

    it("troca do token, URL de envio e cache do access token", () => {
      const corpo = new URLSearchParams(corpoTrocaToken("a.b.c"));
      expect(corpo.get("grant_type")).toBe(
        "urn:ietf:params:oauth:grant-type:jwt-bearer",
      );
      expect(corpo.get("assertion")).toBe("a.b.c");
      expect(urlEnvioFcm("proj-x")).toBe(
        "https://fcm.googleapis.com/v1/projects/proj-x/messages:send",
      );
      const agora = 1_000_000;
      expect(tokenAindaServe(null, agora)).toBe(false);
      expect(tokenAindaServe({ token: "t", venceMs: agora + 6 * 60_000 }, agora)).toBe(true);
      expect(tokenAindaServe({ token: "t", venceMs: agora + 4 * 60_000 }, agora)).toBe(false);
    });
  });
});
