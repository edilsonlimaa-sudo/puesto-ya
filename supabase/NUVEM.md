# Supabase na nuvem do Puesto Ya (D-073)

Um só projeto, `Puesto Ya`, tratado como prod. Antes do lançamento de verdade o banco é zerado.
Tudo passa pela Management API (HTTPS): a VPN bloqueia a conexão direta ao Postgres, então
**nada de `supabase db push`/`db reset --linked`**.

## Arquivos (fora do git)

- `supabase/.env.nuvem`: `SUPABASE_ACCESS_TOKEN` (token pessoal do painel), `SUPABASE_PROJECT_REF` e os
  segredos gerados por `segredos.mjs` (hook de SMS e enviar-push).
- `.env`: `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_KEY` da nuvem (o app usa estes por padrão).
- `.env.local`: o Supabase local, escrito por `npm run env:local`; quando existe, vence o `.env`.
  Apague-o (ou renomeie) para o `expo start` falar com a nuvem.

## Migrações e dados

1. `npm run nuvem:migrar -- --ver`: lista o que falta.
2. `npm run nuvem:migrar`: aplica, uma migração por transação, no mesmo registro da CLI.
   Num banco zerado: `npm run nuvem:migrar -- --seed`.
3. Depois de um banco zerado: `npm run nuvem:preparar -- esquinas` (do banco local, com `osm:local` feito),
   `-- vault` e `-- auth`.

## Edges e segredos

```
node ferramentas/nuvem/segredos.mjs <arquivo-temporário>
npx supabase secrets set --env-file <arquivo-temporário> --project-ref <ref> --yes
npx supabase functions deploy --project-ref <ref> --yes
```

Apague o arquivo temporário depois. Nenhum script imprime valores, só nomes.

## APK `preview`

`npx eas-cli build --profile preview --platform android`: a URL e a chave vêm do ambiente `preview`
do EAS (não do `.env`). Login só com os números de teste do `config.jsonc` até a Twilio ter remetente (PY-002).

## Update OTA (EAS Update)

`npm run ota -- preview "o que mudou"` manda o JS novo para os APKs `preview` já instalados; o app baixa
ao abrir e usa na próxima abertura. Só JS e textos: mudou permissão, plugin ou biblioteca nativa → build novo.
O script ignora os `.env` (`EXPO_NO_DOTENV=1`) e usa as variáveis do ambiente do EAS com o nome do canal,
para o `.env.local` não mandar o celular para o Supabase local. Só funciona em APK feito depois do
`expo-updates` (`app.json` → `updates.url`).
