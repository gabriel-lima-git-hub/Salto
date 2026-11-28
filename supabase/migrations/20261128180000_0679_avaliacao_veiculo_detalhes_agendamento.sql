-- manifest: Agendamento de avaliação guarda ano fab/modelo, câmbio, combustível, cor e km (atual e na compra); LGPD redige as colunas novas; ficha jsonb já cobria a maior parte — só cor entra no contrato TS.

create or replace function public.fn_avaliacao_colunas_veiculo_agendamento()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $f$
begin
  if to_regclass('public.avaliacao_agendamentos') is null then
    return;
  end if;

  alter table public.avaliacao_agendamentos
    add column if not exists vehicle_year_manufacture integer;
  alter table public.avaliacao_agendamentos
    add column if not exists vehicle_year_model integer;
  alter table public.avaliacao_agendamentos
    add column if not exists vehicle_transmission text;
  alter table public.avaliacao_agendamentos
    add column if not exists vehicle_fuel text;
  alter table public.avaliacao_agendamentos
    add column if not exists vehicle_color text;
  alter table public.avaliacao_agendamentos
    add column if not exists vehicle_km integer;
  alter table public.avaliacao_agendamentos
    add column if not exists vehicle_km_purchase integer;

  alter table public.avaliacao_agendamentos
    drop constraint if exists avaliacao_agendamentos_vehicle_year_manufacture_check;
  alter table public.avaliacao_agendamentos
    add constraint avaliacao_agendamentos_vehicle_year_manufacture_check
    check (
      vehicle_year_manufacture is null
      or (vehicle_year_manufacture >= 1950 and vehicle_year_manufacture <= 2100)
    );

  alter table public.avaliacao_agendamentos
    drop constraint if exists avaliacao_agendamentos_vehicle_year_model_check;
  alter table public.avaliacao_agendamentos
    add constraint avaliacao_agendamentos_vehicle_year_model_check
    check (
      vehicle_year_model is null
      or (vehicle_year_model >= 1950 and vehicle_year_model <= 2100)
    );

  alter table public.avaliacao_agendamentos
    drop constraint if exists avaliacao_agendamentos_vehicle_km_check;
  alter table public.avaliacao_agendamentos
    add constraint avaliacao_agendamentos_vehicle_km_check
    check (vehicle_km is null or vehicle_km >= 0);

  alter table public.avaliacao_agendamentos
    drop constraint if exists avaliacao_agendamentos_vehicle_km_purchase_check;
  alter table public.avaliacao_agendamentos
    add constraint avaliacao_agendamentos_vehicle_km_purchase_check
    check (vehicle_km_purchase is null or vehicle_km_purchase >= 0);
end;
$f$;

revoke execute on function public.fn_avaliacao_colunas_veiculo_agendamento() from public, anon, authenticated;
grant execute on function public.fn_avaliacao_colunas_veiculo_agendamento() to service_role;

select public.fn_avaliacao_colunas_veiculo_agendamento();

create or replace function public.fn_avaliacao_declarar_secoes_lgpd()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $f$
begin
  -- Colunas de veículo do agendamento (0679): a provisionadora só chama esta
  -- função; manter o gancho aqui evita reescrever o corpo inteiro dela.
  perform public.fn_avaliacao_colunas_veiculo_agendamento();

  if to_regclass('public.avaliacao_agendamentos') is null then
    return;
  end if;

  insert into public.modulo_secoes_lgpd
      (modulo, tabela, ligacao, colunas, colunas_rotulo, colunas_redigidas, colunas_agora)
    values (
      'avaliacao',
      'avaliacao_agendamentos',
      'organization_id = $1 and contact_id = $2',
      array[
        'notes',
        'client_email',
        'vehicle_plate',
        'vehicle_brand',
        'vehicle_model',
        'vehicle_year_manufacture',
        'vehicle_year_model',
        'vehicle_transmission',
        'vehicle_fuel',
        'vehicle_color',
        'vehicle_km',
        'vehicle_km_purchase'
      ],
      '{}'::text[],
      '{}'::text[],
      array['updated_at']
    )
    on conflict (modulo, tabela) do update
      set ligacao = excluded.ligacao,
          colunas = excluded.colunas,
          colunas_rotulo = excluded.colunas_rotulo,
          colunas_redigidas = excluded.colunas_redigidas,
          colunas_agora = excluded.colunas_agora;

  if to_regclass('public.avaliacao_avaliacoes') is null then
    return;
  end if;

  insert into public.modulo_secoes_lgpd
      (modulo, tabela, ligacao, colunas, colunas_rotulo, colunas_redigidas, colunas_agora)
    values (
      'avaliacao',
      'avaliacao_avaliacoes',
      'organization_id = $1 and contact_id = $2',
      array['origem_lead', 'avaliadores', 'cliente_responsaveis', 'veiculo', 'historico', 'estrutura', 'opcionais', 'condicao_geral', 'dinamica', 'negocio'],
      '{}'::text[],
      '{}'::text[],
      array['updated_at']
    )
    on conflict (modulo, tabela) do update
      set ligacao = excluded.ligacao,
          colunas = excluded.colunas,
          colunas_rotulo = excluded.colunas_rotulo,
          colunas_redigidas = excluded.colunas_redigidas,
          colunas_agora = excluded.colunas_agora;
end;
$f$;

revoke execute on function public.fn_avaliacao_declarar_secoes_lgpd() from public, anon, authenticated;
grant execute on function public.fn_avaliacao_declarar_secoes_lgpd() to service_role;

-- Instalações que já têm o módulo: redeclara LGPD e aplica colunas (acima).
do $f$
begin
  if to_regclass('public.modulo_secoes_lgpd') is not null
     and exists (select 1 from public.modulos_instalados where modulo = 'avaliacao') then
    perform public.fn_avaliacao_declarar_secoes_lgpd();
  end if;
end;
$f$;
