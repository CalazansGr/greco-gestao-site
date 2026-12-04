-- Método Greco — schema do banco (Supabase / Postgres)
-- Rode este arquivo inteiro no SQL Editor do Supabase.

create table if not exists professores (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cor text not null default '#e50914',
  created_at timestamptz not null default now()
);

create table if not exists alunos (
  id bigint generated always as identity primary key,
  professor_id uuid references professores(id) on delete set null,
  familia_id bigint,
  nome text not null,
  telefone text,
  status text not null default 'Novo' check (status in ('Novo','Assinante','Inativo')),
  fez_experimental text not null default 'Nao' check (fez_experimental in ('Sim','Nao','Pendente')),
  valor_hora_aula numeric(10,2) not null default 0, -- valor combinado por hora-aula (individual de cada aluno)
  aulas_mes int not null default 4,                 -- quantidade de aulas que o aluno precisa por mês
  observacoes text,
  created_at timestamptz not null default now()
);

create table if not exists aulas (
  id bigint generated always as identity primary key,
  aluno_id bigint not null references alunos(id) on delete cascade,
  professor_id uuid references professores(id) on delete set null,
  data_aula date not null,
  horario time,
  tipo text not null default 'Regular' check (tipo in ('Experimental','Regular','Reposição','Mentoria')),
  status text not null default 'Agendada' check (status in ('Agendada','Realizada','Cancelada','Faltou')),
  duracao_horas numeric(4,2) not null default 1,    -- horas-aula desta aula
  valor numeric(10,2) not null default 0,           -- = valor_hora_aula do aluno x duracao_horas
  observacoes text,
  created_at timestamptz not null default now()
);

create table if not exists pagamentos (
  id bigint generated always as identity primary key,
  aluno_id bigint not null references alunos(id) on delete cascade,
  professor_id uuid references professores(id) on delete set null,
  aula_id bigint references aulas(id) on delete set null,
  valor numeric(10,2) not null,
  status text not null default 'Pendente' check (status in ('Pendente','Pago')),
  data_pagamento date,
  forma text check (forma in ('Pix','Dinheiro','Cartão','Transferência','Outro')),
  observacoes text,
  created_at timestamptz not null default now()
);

create table if not exists material (
  secao text primary key,
  conteudo text not null,
  ordem int not null default 0
);

create index if not exists idx_alunos_prof on alunos(professor_id);
create index if not exists idx_aulas_prof_data on aulas(professor_id, data_aula);
create index if not exists idx_aulas_aluno on aulas(aluno_id);
create index if not exists idx_pag_prof on pagamentos(professor_id, status);
create index if not exists idx_pag_aluno on pagamentos(aluno_id);

-- Segurança: só usuário logado (você) acessa os dados.
alter table professores enable row level security;
alter table alunos enable row level security;
alter table aulas enable row level security;
alter table pagamentos enable row level security;
alter table material enable row level security;

do $$
declare t text;
begin
  foreach t in array array['professores','alunos','aulas','pagamentos','material'] loop
    execute format('drop policy if exists "auth_all" on %I', t);
    execute format('create policy "auth_all" on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- Função usada pelo keep-alive (GitHub Action) para o projeto nunca pausar.
-- Não expõe nenhum dado.
create or replace function ping() returns text
language sql security definer set search_path = public as $$ select 'ok'::text $$;
revoke all on function ping() from public;
grant execute on function ping() to anon, authenticated;
