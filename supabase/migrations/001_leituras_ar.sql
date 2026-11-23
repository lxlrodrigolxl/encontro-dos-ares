-- Guarda uma coleta dos sensores a cada 15 minutos (histórico + cache)
create table public.leituras_ar (
  id bigint generated always as identity primary key,
  coletado_em timestamptz not null default now(),
  total int not null,
  ignorados int not null default 0,
  zonas jsonb not null
);
create index leituras_ar_coletado_em_idx on public.leituras_ar (coletado_em desc);

alter table public.leituras_ar enable row level security;
create policy "leitura publica" on public.leituras_ar
  for select to anon, authenticated using (true);

-- Configurações privadas (ex.: chave da PurpleAir). Sem políticas: só a service role acessa.
create table public.configuracao (
  chave text primary key,
  valor text not null
);
alter table public.configuracao enable row level security;
