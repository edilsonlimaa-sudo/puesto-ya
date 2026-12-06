// Teste de push no celular (PY-025, spikes 2 e 3) contra o Supabase LOCAL.
// Dispara avisos reais pelo banco: interno.avisar → fila_push → Edge → FCM → celular.
//
//   npm run push:teste -- pedido [+584140000011]   pedido de verdade de uma passageira de teste
//                                                  para o chofer (José por padrão): A2 com voz,
//                                                  [No]/[Sí, paso] respondem ao servidor
//   npm run push:teste -- aviso <telefone> <tipo>  qualquer aviso da spec §3 (ex.: +584140000021 B5)
//   npm run push:teste -- estado [telefone]        token registrado e os últimos pushes
//
// Só contas de teste (usuarios.teste). Nada daqui existe fora do modo local.
import { execFileSync } from "node:child_process";

const BANCO = [
  "exec",
  "-i",
  "supabase_db_puestoya",
  "psql",
  "-U",
  "postgres",
  "-q",
  "-v",
  "ON_ERROR_STOP=1",
];

function sql(texto, colunas = false) {
  return execFileSync(
    "docker",
    colunas ? [...BANCO, "-A", "-F", " | "] : [...BANCO, "-At"],
    {
      input: texto,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    },
  ).trim();
}

const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const [cmd, a1, a2] = process.argv.slice(2);

function uid(tel) {
  const id = sql(
    `select id from public.usuarios where telefone = ${lit(tel)} and teste`,
  );
  if (!id) throw new Error(`Nenhuma conta de teste com o telefone ${tel}.`);
  return id;
}

const EXEMPLOS = {
  A2: {
    esquina_nome: "Av. Orinoco con Av. Juncal",
    referencia: "Frente a la farmacia",
    cuantos: 1,
    distancia_m: 600,
  },
  A5: { nome: "María", puestos: 1 },
  A6: { nome: "María", puestos: 1 },
  A7: { nome: "María", puestos: 1 },
  A8: { nome: "María", puestos: 1 },
  A9: { motivo: "silencios" },
  A10: { nome: "María", puestos: 1 },
  B1: { nome_chofer: "José" },
  B3a: { nome_chofer: "José", tem_proximo: true },
  B3b: { nome_chofer: "José", tem_proximo: false },
  B4: { nome_chofer: "José", distancia_m: 400 },
  B5: { nome_chofer: "José", distancia_m: 150 },
  B6: { nome_chofer: "José" },
  B7: { nome_chofer: "José" },
  B8: { nome_chofer: "José" },
  B9: { nome_chofer: "José" },
  B10: { nome_chofer: "José" },
};

function aviso(tel, tipo) {
  if (!tel || !tipo) throw new Error("Uso: aviso <telefone> <tipo>");
  const dados = JSON.stringify(EXEMPLOS[tipo] ?? {});
  sql(`select interno.avisar(${lit(uid(tel))}, ${lit(tipo)}, gen_random_uuid(), 1,
         interno.agora() + interval '2 minutes', ${lit(dados)}::jsonb)`);
  console.log(
    `✔ ${tipo} enviado para ${tel}. Confira com: npm run push:teste -- estado ${tel}`,
  );
}

function pedido(tel = "+584140000011") {
  const chofer = uid(tel);
  // passageira de teste sem pedido/apartado aberto (limite: 5 pedidos em 10 min cada)
  const pass = sql(`select u.id from public.usuarios u
     where u.teste and u.papel = 'passageiro'
       and not exists (select 1 from public.pedidos p where p.passageiro_id = u.id and p.estado in ('criado','entregue'))
       and not exists (select 1 from public.apartados a where a.passageiro_id = u.id and a.estado <> 'fechado')
       and (select count(*) from public.pedidos p where p.passageiro_id = u.id
             and p.criado_em > now() - interval '10 minutes') < 5
     order by u.telefone limit 1`);
  if (!pass)
    throw new Error(
      "As 3 passageiras de teste estão ocupadas ou no limite. Espere uns minutos.",
    );
  const r = sql(`
    do $$
    declare
      v_ch uuid := ${lit(chofer)};
      v_pa uuid := ${lit(pass)};
      v_lat float8 := 9.7457; v_lng float8 := -63.1832;   -- esquina de teste
      v_d0 float8 := 600; sul constant float8 := 110600.0;
      ag timestamptz := interno.agora();
      v_ses uuid; v_ponta text; v_b uuid; r jsonb;
      pt extensions.geography;
    begin
      select id into v_ses from public.sessoes_rodar where chofer_id = v_ch and estado = 'rodando';
      if v_ses is null then
        r := testes.chamar(v_ch, format('select public.sair_a_rodar(''Centro'', ''Tipuro'', ''b'', 3, %s, %s)',
                                        v_lat - 0.02, v_lng));
        if not (r ->> 'ok')::boolean then raise exception 'sair_a_rodar: %', r; end if;
        select id into v_ses from public.sessoes_rodar where chofer_id = v_ch and estado = 'rodando';
      end if;
      select case sentido when 'a' then ponta_a else ponta_b end into v_ponta
        from public.sessoes_rodar where id = v_ses;
      -- chofer vindo do sul a 600 m da esquina, em movimento (entra em interno.candidatos)
      pt := extensions.st_setsrid(extensions.st_makepoint(v_lng, v_lat - v_d0 / sul), 4326)::extensions.geography;
      insert into public.posicoes_chofer (sessao_id, chofer_id, geo, precisao_m, atualizado_em,
                                          m1_geo, m1_em, m2_geo, m2_em, m3_geo, m3_em)
      values (v_ses, v_ch, pt, 10, ag - interval '5 seconds', pt, ag - interval '5 seconds',
              extensions.st_setsrid(extensions.st_makepoint(v_lng, v_lat - (v_d0 + 100) / sul), 4326)::extensions.geography,
              ag - interval '25 seconds',
              extensions.st_setsrid(extensions.st_makepoint(v_lng, v_lat - (v_d0 + 200) / sul), 4326)::extensions.geography,
              ag - interval '45 seconds')
      on conflict (sessao_id) do update set geo = excluded.geo, atualizado_em = excluded.atualizado_em,
         m1_geo = excluded.m1_geo, m1_em = excluded.m1_em, m2_geo = excluded.m2_geo, m2_em = excluded.m2_em,
         m3_geo = excluded.m3_geo, m3_em = excluded.m3_em;
      update public.sessoes_rodar set ultimo_ping_em = ag - interval '5 seconds' where id = v_ses;

      r := testes.chamar(v_pa, format('select public.criar_busca(%L, %s, %s, %L, %L)',
                         v_ponta, v_lat, v_lng, 'Av. Orinoco con Av. Juncal', 'Frente a la farmacia'));
      if not (r ->> 'ok')::boolean then raise exception 'criar_busca: %', r; end if;
      v_b := (r ->> 'busca_id')::uuid;
      r := testes.chamar(v_pa, format('select public.apartar(%L, %L, 1)', v_b, v_ch));
      if not (r ->> 'ok')::boolean then raise exception 'apartar: %', r; end if;
      raise notice 'pedido %', r -> 'pedido' ->> 'id';
    end $$;`);
  console.log(
    `✔ Pedido criado para ${tel}${r ? ` (${r})` : ""}. No celular: notificação + voz; responda [No] ou [Sí, paso].`,
  );
  console.log(`  Depois: npm run push:teste -- estado ${tel}`);
}

function estado(tel = "+584140000011") {
  const id = uid(tel);
  console.log(
    sql(
      `select (select count(*) from public.push_tokens where usuario_id = ${lit(id)}) as tokens,
                          (select max(atualizado_em) from public.push_tokens where usuario_id = ${lit(id)}) as token_em`,
      true,
    ),
  );
  console.log(
    sql(
      `select f.tipo, to_char(f.criado_em, 'HH24:MI:SS') criado,
                          to_char(f.enviado_em, 'HH24:MI:SS') enviado, f.tentativas, coalesce(f.erro, '') erro, f.simulado
                     from public.fila_push f where f.usuario_id = ${lit(id)}
                    order by f.id desc limit 6`,
      true,
    ),
  );
  console.log(
    sql(
      `select p.estado, to_char(p.criado_em, 'HH24:MI:SS') criado, to_char(p.recibo_em, 'HH24:MI:SS') recibo,
                          p.recibo_canal, to_char(p.respondido_em, 'HH24:MI:SS') respondido
                     from public.pedidos p where p.chofer_id = ${lit(id)} or p.passageiro_id = ${lit(id)}
                    order by p.criado_em desc limit 3`,
      true,
    ),
  );
}

try {
  if (cmd === "pedido") pedido(a1);
  else if (cmd === "aviso") aviso(a1, a2);
  else if (cmd === "estado") estado(a1);
  else
    console.log(
      "Uso: npm run push:teste -- pedido [tel] | aviso <tel> <tipo> | estado [tel]",
    );
} catch (e) {
  const msg =
    String(e.stderr || e.message)
      .split("\n")
      .find((l) => /ERRO|ERROR|Nenhuma|ocupadas|Uso/.test(l)) ??
    String(e.message);
  console.error(`✖ ${msg.trim()}`);
  process.exit(1);
}
