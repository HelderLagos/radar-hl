-- Motivo do tema no singular quando só um canal pontua.
create or replace function public.calcular_temas(p_dia date)
returns integer language plpgsql set search_path = '' as $$
declare
  limites jsonb := (select valor from public.settings where chave = 'limites');
  pesos jsonb := (select valor from public.settings where chave = 'pesos');
  total integer;
begin
  insert into public.signals (tema, fonte, data, valor_bruto, valor_normalizado)
  select k.termo, 'outliers', p_dia, count(distinct m.channel_id),
         least(count(distinct m.channel_id) / (limites ->> 'outliers_para_nota_maxima')::numeric, 1)
  from public.keywords k
  left join public.videos_metricas m
    on m.termos @> array[k.termo]
   and m.publicado_em >= (p_dia - 7)
   and m.outlier >= (limites ->> 'selo')::numeric
   and m.inscritos <= (limites ->> 'canal_pequeno')::bigint
  where k.ativo
  group by k.termo
  on conflict (tema, fonte, data) do update
    set valor_bruto = excluded.valor_bruto, valor_normalizado = excluded.valor_normalizado;

  delete from public.topics where data = p_dia;

  insert into public.topics (tema, data, nota_sinal_cruzado, motivo, fontes, videos_exemplo)
  select
    s.tema, p_dia,
    round(sum(s.valor_normalizado * coalesce((pesos ->> s.fonte)::numeric, 0)), 1),
    string_agg(
      case s.fonte
        when 'outliers' then s.valor_bruto::integer || case when s.valor_bruto = 1
          then ' canal pequeno com outlier nos últimos 7 dias'
          else ' canais pequenos com outlier nos últimos 7 dias' end
        when 'autocomplete' then s.valor_bruto::integer || ' sugestões no autocomplete do YouTube'
        else s.fonte
      end, ', ' order by s.fonte desc),
    array_agg(s.fonte order by s.fonte),
    coalesce((
      select array_agg(e.id) from (
        select m.id from public.videos_metricas m
        where m.termos @> array[s.tema] and m.publicado_em >= (p_dia - 7) and m.outlier is not null
        order by (m.inscritos <= (limites ->> 'canal_pequeno')::bigint) desc nulls last, m.outlier desc
        limit 3
      ) e), '{}')
  from public.signals s
  join public.keywords k on k.termo = s.tema and k.ativo
  where s.data = p_dia and s.valor_normalizado > 0
  group by s.tema
  having count(*) >= 2;

  get diagnostics total = row_count;
  return total;
end;
$$;
