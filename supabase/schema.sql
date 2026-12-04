-- Método Greco — schema (Supabase / Postgres). Controle por SALDO DE HORAS por aluno.
-- Rode no SQL Editor do Supabase. Os dados (alunos, aulas, pagamentos) NÃO ficam neste repositório.

create table if not exists professores (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  cor text not null default '#e50914',
  created_at timestamptz not null default now()
);

-- Linha única de configuração
create table if not exists config (
  id int primary key default 1 check (id = 1),
  data_base timestamptz not null,   -- só contam aulas e pagamentos depois desta data/hora
  pix_chave text,
  pix_nome text
);

create table if not exists alunos (
  id bigint generated always as identity primary key,
  professor_id uuid references professores(id) on delete set null,
  nome text not null unique,
  responsavel text,
  contato_responsavel text,
  contato_aluno text,
  preco_hora numeric(10,2) not null default 0,
  whatsapp text check (whatsapp in ('Normal','Business')),
  saldo_inicial_h numeric(7,2) not null default 0,  -- negativo = devendo, positivo = crédito (na data base)
  obs text,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists aulas (
  id bigint generated always as identity primary key,
  data date not null,
  inicio time not null,
  fim time not null,
  aluno_id bigint references alunos(id) on delete cascade,
  aluno_avulso text,                -- quem não é aluno cadastrado (aula pontual)
  professor_id uuid references professores(id) on delete set null,
  tipo text not null default 'Regular' check (tipo in ('Regular','Experimental','Pontual')),
  horas numeric(5,2) not null,
  preco_hora numeric(10,2) not null default 0,
  valor numeric(10,2) not null default 0,
  obs text,
  created_at timestamptz not null default now(),
  check (aluno_id is not null or aluno_avulso is not null)
);
create unique index if not exists aulas_unica on aulas (data, inicio, coalesce(aluno_id, 0), coalesce(aluno_avulso, ''));

create table if not exists pagamentos (
  id bigint generated always as identity primary key,
  data_hora timestamptz not null default now(),
  aluno_id bigint not null references alunos(id) on delete cascade,
  horas numeric(6,2) not null,
  valor numeric(10,2),
  obs text,
  created_at timestamptz not null default now()
);
create index if not exists aulas_aluno_data on aulas (aluno_id, data);
create index if not exists pag_aluno_data on pagamentos (aluno_id, data_hora);

-- Saldo atual = saldo inicial + horas pagas após a data base - horas dadas após a data base
create or replace view alunos_saldo with (security_invoker = true) as
select a.*,
  p.nome as professor,
  coalesce(pg.h, 0) as horas_pagas,
  coalesce(au.h, 0) as horas_dadas,
  a.saldo_inicial_h + coalesce(pg.h, 0) - coalesce(au.h, 0) as saldo_atual,
  greatest(0, -(a.saldo_inicial_h + coalesce(pg.h, 0) - coalesce(au.h, 0))) as devendo_h,
  greatest(0, -(a.saldo_inicial_h + coalesce(pg.h, 0) - coalesce(au.h, 0))) * a.preco_hora as devendo_rs
from alunos a
left join professores p on p.id = a.professor_id
left join lateral (select sum(horas) h from pagamentos x where x.aluno_id = a.id and x.data_hora > (select data_base from config)) pg on true
left join lateral (select sum(horas) h from aulas u where u.aluno_id = a.id and u.tipo <> 'Experimental'
                   and ((u.data + u.inicio) at time zone 'America/Sao_Paulo') > (select data_base from config)) au on true;

-- Situação de cada aula (Pago / Em aberto / Parcial / Avulsa): horas em aberto caem nas aulas mais recentes
create or replace view aulas_situacao with (security_invoker = true) as
with b as (
  select u.*, s.nome as aluno_nome, greatest(0, -s.saldo_atual) as aberto,
    case when u.tipo = 'Experimental' then 0 else u.horas end as h_cobr,
    coalesce(sum(case when u.tipo = 'Experimental' then 0 else u.horas end) over (
      partition by u.aluno_id order by u.data desc, u.inicio desc
      rows between unbounded preceding and 1 preceding), 0) as antes
  from aulas u left join alunos_saldo s on s.id = u.aluno_id
)
select b.*,
  coalesce(b.aluno_nome, b.aluno_avulso) as nome,
  case when aluno_id is null then 'Avulsa'
       when h_cobr = 0 or preco_hora = 0 then 'Pago'
       when aberto <= antes then 'Pago'
       when aberto >= antes + h_cobr then 'Em aberto'
       else 'Parcial' end as situacao,
  case when aluno_id is null or h_cobr = 0 then 0 else least(h_cobr, greatest(0, aberto - antes)) end as horas_abertas
from b;

-- Segurança: só usuário logado acessa
alter table professores enable row level security;
alter table config enable row level security;
alter table alunos enable row level security;
alter table aulas enable row level security;
alter table pagamentos enable row level security;
do $$ declare t text; begin
  foreach t in array array['professores','config','alunos','aulas','pagamentos'] loop
    execute format('drop policy if exists "auth_all" on %I', t);
    execute format('create policy "auth_all" on %I for all to authenticated using (true) with check (true)', t);
  end loop; end $$;

-- Usada pelo keep-alive para o projeto nunca pausar (não expõe dados)
create or replace function ping() returns text
language sql security definer set search_path = public as $$ select 'ok'::text $$;
revoke all on function ping() from public;
grant execute on function ping() to anon, authenticated;
