# Supabase local do Puesto Ya (D-064)

Só para a máquina de desenvolvimento. Nada daqui vale em `dev` ou `prod`.

## Subir

1. `docker ps`: pare o Supabase local de outro projeto (um por vez).
2. `npx supabase start` e `npx supabase db reset` (migrações + `seed.sql`).
3. `npm run env:local` grava o `.env.local` do app com o IP da rede.
4. `npm run verificar` antes de commitar.

## Contas de teste (`config.jsonc` → `auth.sms.test_otp`)

Entram sem SMS, com o código fixo **`123302`** (o mesmo para todas). Já vêm com nome, papel e, no chofer, carro. Estão marcadas `teste = true`, então ficam fora das métricas.

| Telefone | Papel | Nome | Carro |
|---|---|---|---|
| +58 414 000 0011 | chofer | José | Corsa gris · AB123CD · 4 puestos |
| +58 414 000 0012 | chofer | Luis | Aveo blanco · AC456DE · 4 puestos |
| +58 414 000 0013 | chofer | Carlos | Fiesta azul · AD789EF · 4 puestos |
| +58 414 000 0021 | passageiro | María | — |
| +58 414 000 0022 | passageiro | Ana | — |
| +58 414 000 0023 | passageiro | Pedro | — |

Os números `+58 414 000 0001` e `0002` ficam reservados para o revisor da Play (arq §8.3).

Esquinas de Maturín: entram pela importação OSM (PY-031, `ferramentas/osm`, Docker).
