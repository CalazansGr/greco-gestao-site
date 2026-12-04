# Método Greco — Gestão

Site estático (HTML/JS) + Supabase. Perfis estilo Netflix, um por professor.

- **Alunos**: valor por hora-aula e aulas/mês individuais.
- **Histórico de aulas**: valor = valor/h-aula do aluno × horas-aula. Aula "Realizada" gera cobrança pendente.
- **Pagamentos**: pendente/pago, forma e data.
- **Material**: textos da planilha.

## Setup
1. Supabase → SQL Editor: rode `supabase/schema.sql`, depois `supabase/seed.sql`.
2. Authentication → Users → crie seu usuário (e-mail/senha) e desligue "Allow new users to sign up".
3. Preencha `config.js` (URL + anon key).
4. GitHub → Settings → Pages: deploy da branch `main`, pasta raiz.
5. Keep-alive: Settings → Secrets → Actions: `SUPABASE_URL` e `SUPABASE_ANON_KEY`. A Action `keepalive.yml` chama o banco a cada 3 dias.
