# Método Greco — Gestão

Site estático (HTML/JS) + Supabase. Perfis estilo Netflix (um por professor).
Controle por **saldo de horas por aluno**, igual à planilha "Organização Aulas":

saldo atual = saldo inicial + horas pagas após a data base − horas dadas após a data base (negativo = devendo).

Abas: Hoje · Devedores · Cobrança (gera o texto com Pix) · Aulas · Pagamentos · Alunos.

Os dados ficam só no Supabase (login obrigatório + RLS). Este repositório não contém dados de alunos.
Setup: rode `supabase/schema.sql`, crie o usuário em Authentication, preencha `config.js`, ligue o GitHub Pages.
A Action `keepalive.yml` chama o banco a cada 3 dias (secrets `SUPABASE_URL` e `SUPABASE_ANON_KEY`).
