-- Radar HL, Fase 2. As dez tabelas do SPEC.md, mais consumo de cota e controle da coleta.
-- RLS ligado e sem políticas: só as Edge Functions (service role) leem e gravam.

create table public.channels (
  id text primary key,
  titulo text not null default '',
  inscritos bigint,
  nicho text not null default '',
  monitorado boolean not null default false,
  mediana_views_longo numeric,
  mediana_views_shorts numeric,
  amostra_longo integer not null default 0,
  amostra_shorts integer not null default 0,
  regua_em timestamptz,
  atualizado_em timestamptz not null default now()
);

create table public.videos (
  id text primary key,
  channel_id text not null references public.channels (id) on delete cascade,
  titulo text not null,
  publicado_em timestamptz not null,
  duracao integer,
  formato text check (formato in ('longo', 'short')),
  tags text[] not null default '{}',
  url_capa text not null,
  ao_vivo boolean not null default false,
  indisponivel boolean not null default false,
  origens text[] not null default '{}',
  termos text[] not null default '{}'
);
create index videos_canal on public.videos (channel_id);
create index videos_publicacao on public.videos (publicado_em desc);
create index videos_termos on public.videos using gin (termos);

-- Uma linha por vídeo por dia: é o histórico.
create table public.video_snapshots (
  video_id text not null references public.videos (id) on delete cascade,
  dia date not null,
  coletado_em timestamptz not null default now(),
  views bigint,
  likes bigint,
  comentarios bigint,
  primary key (video_id, dia)
);

create table public.keywords (
  id bigint generated always as identity primary key,
  termo text not null unique check (length(btrim(termo)) between 2 and 80),
  nicho text not null default '',
  ativo boolean not null default true,
  buscado_em date
);

-- Preenchida a partir da Fase 3.
create table public.keyword_snapshots (
  keyword_id bigint not null references public.keywords (id) on delete cascade,
  data date not null,
  trends_interesse numeric,
  autocomplete_posicao integer,
  videos_30d integer,
  mediana_inscritos_top10 numeric,
  primary key (keyword_id, data)
);

create table public.signals (
  tema text not null,
  fonte text not null check (fonte in ('trends', 'outliers', 'autocomplete', 'reddit', 'tiktok')),
  data date not null,
  valor_bruto numeric not null,
  valor_normalizado numeric not null check (valor_normalizado between 0 and 1),
  primary key (tema, fonte, data)
);

create table public.topics (
  tema text not null,
  data date not null,
  nota_sinal_cruzado numeric not null,
  motivo text not null,
  fontes text[] not null,
  videos_exemplo text[] not null default '{}',
  primary key (tema, data)
);

create table public.saved_items (
  tipo text not null check (tipo in ('video', 'capa', 'canal')),
  referencia text not null,
  titulo text not null default '',
  canal text not null default '',
  tags text[] not null default '{}',
  nota text not null default '',
  salvo_em timestamptz not null default now(),
  primary key (tipo, referencia)
);

-- Preenchida a partir da Fase 4.
create table public.ideas (
  id bigint generated always as identity primary key,
  titulo text not null,
  gancho text not null default '',
  roteiro text not null default '',
  origem text not null default '',
  status text not null default 'nova',
  criado_em timestamptz not null default now()
);

create table public.settings (
  chave text primary key,
  valor jsonb not null
);
insert into public.settings (chave, valor) values
  ('pesos', '{"trends": 35, "outliers": 25, "autocomplete": 20, "reddit": 10, "tiktok": 10}'),
  ('limites', '{"selo": 3, "destaque": 10, "canal_pequeno": 100000, "outliers_para_nota_maxima": 5}');

create table public.api_usage (
  dia date not null,
  metodo text not null,
  unidades integer not null default 0,
  primary key (dia, metodo)
);

create table public.collection_runs (
  dia date not null,
  etapa text not null,
  concluida_em timestamptz not null default now(),
  detalhe jsonb not null default '{}',
  primary key (dia, etapa)
);

create function public.registrar_consumo(p_dia date, p_metodo text, p_unidades integer)
returns void language sql set search_path = '' as $$
  insert into public.api_usage (dia, metodo, unidades) values (p_dia, p_metodo, p_unidades)
  on conflict (dia, metodo) do update set unidades = public.api_usage.unidades + excluded.unidades;
$$;

-- Outlier e views por hora, sempre contra a mediana do mesmo formato (mínimo de 5 vídeos).
create view public.videos_metricas with (security_invoker = true) as
select
  v.id, v.channel_id, v.titulo, v.publicado_em, v.duracao, v.formato, v.tags, v.url_capa, v.termos,
  c.titulo as canal, c.inscritos, c.nicho, c.monitorado,
  s.views, s.likes, s.comentarios, s.coletado_em,
  case
    when v.formato = 'longo' and c.amostra_longo >= 5 then s.views / nullif(c.mediana_views_longo, 0)
    when v.formato = 'short' and c.amostra_shorts >= 5 then s.views / nullif(c.mediana_views_shorts, 0)
  end as outlier,
  s.views / greatest(extract(epoch from (s.coletado_em - v.publicado_em)) / 3600, 1) as vph
from public.videos v
join public.channels c on c.id = v.channel_id
join lateral (
  select views, likes, comentarios, coletado_em
  from public.video_snapshots where video_id = v.id order by dia desc limit 1
) s on true
where not v.ao_vivo and not v.indisponivel;

-- Sinal de outliers e nota cruzada do dia. Tema com uma fonte só fica de fora.
create function public.calcular_temas(p_dia date)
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
        when 'outliers' then s.valor_bruto::integer || ' canais pequenos com outlier nos últimos 7 dias'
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

create function public.videos_sem_snapshot(p_dia date, p_desde timestamptz, p_quantos integer)
returns table (id text) language sql stable set search_path = '' as $$
  select v.id from public.videos v
  where v.publicado_em >= p_desde and not v.indisponivel
    and not exists (select 1 from public.video_snapshots s where s.video_id = v.id and s.dia = p_dia)
  order by v.publicado_em desc
  limit p_quantos;
$$;

do $$
declare t text;
begin
  foreach t in array array['channels', 'videos', 'video_snapshots', 'keywords', 'keyword_snapshots',
    'signals', 'topics', 'saved_items', 'ideas', 'settings', 'api_usage', 'collection_runs']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
