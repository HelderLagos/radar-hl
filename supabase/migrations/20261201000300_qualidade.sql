-- Qualidade dos resultados: só português (canais monitorados entram sempre), mínimo de views
-- nos temas e outliers, e autocomplete pontuado pela posição.
alter table public.videos add column portugues boolean;

update public.settings set valor = valor || '{"views_minimas": 10000}'::jsonb where chave = 'limites';

create or replace view public.videos_metricas with (security_invoker = true) as
select
  v.id, v.channel_id, v.titulo, v.publicado_em, v.duracao, v.formato, v.tags, v.url_capa, v.termos,
  c.titulo as canal, c.inscritos, c.nicho, c.monitorado,
  s.views, s.likes, s.comentarios, s.coletado_em,
  case
    when v.formato = 'longo' and c.amostra_longo >= 5 then s.views / nullif(c.mediana_views_longo, 0)
    when v.formato = 'short' and c.amostra_shorts >= 5 then s.views / nullif(c.mediana_views_shorts, 0)
  end as outlier,
  s.views / greatest(extract(epoch from (s.coletado_em - v.publicado_em)) / 3600, 1) as vph,
  v.portugues
from public.videos v
join public.channels c on c.id = v.channel_id
join lateral (
  select views, likes, comentarios, coletado_em
  from public.video_snapshots where video_id = v.id order by dia desc limit 1
) s on true
where not v.ao_vivo and not v.indisponivel;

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
   and m.views >= (limites ->> 'views_minimas')::bigint
   and (m.portugues or m.monitorado)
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
        when 'autocomplete' then s.valor_bruto::integer || 'ª sugestão no autocomplete do YouTube'
        else s.fonte
      end, ', ' order by s.fonte desc),
    array_agg(s.fonte order by s.fonte),
    coalesce((
      select array_agg(e.id) from (
        select m.id from public.videos_metricas m
        where m.termos @> array[s.tema] and m.publicado_em >= (p_dia - 7) and m.outlier >= (limites ->> 'selo')::numeric
          and m.views >= (limites ->> 'views_minimas')::bigint
          and (m.portugues or m.monitorado)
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
