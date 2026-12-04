(() => {
const cfg = window.GRECO_CONFIG;
const $app = document.getElementById('app');
const modal = document.getElementById('modal');
const modalForm = document.getElementById('modal-form');
const sb = supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

const COLORS = ['#e50914', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#0891b2'];
const state = { prof: null, tab: 'dashboard', profs: [] };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDate = d => d ? d.split('-').reverse().join('/') : '';
const today = () => new Date().toISOString().slice(0, 10);
const monthOf = d => (d || today()).slice(0, 7);
const initial = n => (n || '?').trim().charAt(0).toUpperCase();

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2400);
}
async function run(q) {
  const { data, error } = await q;
  if (error) { toast('Erro: ' + error.message); throw error; }
  return data;
}

// ---------- Formulário genérico em modal ----------
function openForm(title, fields, values, onSave) {
  const html = fields.map(f => {
    const v = values[f.key] ?? f.def ?? '';
    let input;
    if (f.type === 'select') {
      input = `<select name="${f.key}">${f.options.map(o => {
        const [val, lab] = Array.isArray(o) ? o : [o, o];
        return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`;
      }).join('')}</select>`;
    } else if (f.type === 'textarea') {
      input = `<textarea name="${f.key}" rows="3">${esc(v)}</textarea>`;
    } else {
      input = `<input name="${f.key}" type="${f.type || 'text'}" value="${esc(v)}" ${f.step ? `step="${f.step}"` : ''} ${f.req ? 'required' : ''}>`;
    }
    return `<div style="${f.half ? '' : ''}"><label>${f.label}</label>${input}</div>`;
  }).join('');
  modalForm.innerHTML = `<h2 style="margin-top:0">${title}</h2><div class="row2">${html}</div>
    <div class="actions"><button type="button" id="m-cancel">Cancelar</button><button class="primary" id="m-save" value="ok">Salvar</button></div>`;
  modalForm.querySelectorAll('textarea,[name=observacoes]').forEach(e => e.parentElement.style.gridColumn = '1 / -1');
  modal.showModal();
  document.getElementById('m-cancel').onclick = () => modal.close();
  modalForm.onsubmit = async e => {
    e.preventDefault();
    const out = {};
    new FormData(modalForm).forEach((v, k) => out[k] = v === '' ? null : v);
    try { await onSave(out); modal.close(); } catch (_) {}
  };
}

// ---------- Telas ----------
async function boot() {
  if (cfg.SUPABASE_URL.startsWith('COLE')) {
    $app.innerHTML = `<div class="center"><h1>Falta configurar</h1><p>Edite <code>config.js</code> com a URL e a anon key do Supabase.</p></div>`;
    return;
  }
  const { data: { session } } = await sb.auth.getSession();
  session ? showProfiles() : showLogin();
}

function showLogin() {
  $app.innerHTML = `<div class="center"><form class="login" id="lf">
    <h1><span class="brand">MÉTODO GRECO</span></h1><div style="color:var(--muted);margin-bottom:10px">Gestão de aulas</div>
    <label>E-mail</label><input name="email" type="email" required autocomplete="username">
    <label>Senha</label><input name="password" type="password" required autocomplete="current-password">
    <button class="primary" style="width:100%;margin-top:16px">Entrar</button><div class="err" id="err"></div></form></div>`;
  document.getElementById('lf').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const { error } = await sb.auth.signInWithPassword({ email: f.get('email'), password: f.get('password') });
    if (error) document.getElementById('err').textContent = 'E-mail ou senha incorretos.';
    else showProfiles();
  };
}

async function showProfiles() {
  state.prof = null;
  state.profs = await run(sb.from('professores').select('*').order('created_at'));
  $app.innerHTML = `<div class="center profiles"><h1>Quem está gerindo?</h1>
    <div class="profile-list">
      ${state.profs.map(p => `<button class="profile" data-id="${p.id}"><div class="avatar" style="background:${esc(p.cor)}">${esc(initial(p.nome))}</div>${esc(p.nome)}</button>`).join('')}
      <button class="profile" id="add-prof"><div class="avatar add">+</div>Novo professor</button>
    </div><button class="link" id="logout" style="margin-top:40px">Sair da conta</button></div>`;
  $app.querySelectorAll('.profile[data-id]').forEach(b => b.onclick = () => {
    state.prof = state.profs.find(p => p.id === b.dataset.id); state.tab = 'dashboard'; showMain();
  });
  document.getElementById('add-prof').onclick = () => openForm('Novo professor', [
    { key: 'nome', label: 'Nome', req: true },
    { key: 'cor', label: 'Cor do perfil', type: 'select', options: COLORS.map((c, i) => [c, 'Cor ' + (i + 1)]) },
  ], {}, async v => { await run(sb.from('professores').insert(v)); showProfiles(); });
  document.getElementById('logout').onclick = async () => { await sb.auth.signOut(); showLogin(); };
}

const TABS = [['dashboard', 'Dashboard'], ['alunos', 'Alunos'], ['aulas', 'Histórico de aulas'], ['pagamentos', 'Pagamentos'], ['material', 'Material']];

function showMain() {
  const p = state.prof;
  $app.innerHTML = `<header class="top"><div class="mini" style="background:${esc(p.cor)}">${esc(initial(p.nome))}</div><b>${esc(p.nome)}</b>
    <span class="sp"></span><button class="link" id="switch">Trocar perfil</button><button class="link" id="logout">Sair</button></header>
    <nav class="tabs">${TABS.map(([k, l]) => `<button data-t="${k}" class="${k === state.tab ? 'on' : ''}">${l}</button>`).join('')}</nav><main id="view"></main>`;
  $app.querySelectorAll('nav button').forEach(b => b.onclick = () => { state.tab = b.dataset.t; showMain(); });
  document.getElementById('switch').onclick = showProfiles;
  document.getElementById('logout').onclick = async () => { await sb.auth.signOut(); showLogin(); };
  ({ dashboard, alunos, aulas, pagamentos, material })[state.tab](document.getElementById('view'));
}

// ---------- Dashboard ----------
async function dashboard(v) {
  const pid = state.prof.id, mes = monthOf();
  const [al, au, pg] = await Promise.all([
    run(sb.from('alunos').select('id,nome,status,fez_experimental,aulas_mes').eq('professor_id', pid)),
    run(sb.from('aulas').select('aluno_id,status,duracao_horas,valor,data_aula').eq('professor_id', pid).gte('data_aula', mes + '-01')),
    run(sb.from('pagamentos').select('valor,status,data_pagamento').eq('professor_id', pid)),
  ]);
  const cnt = s => al.filter(a => a.status === s).length;
  const feitas = au.filter(a => a.status === 'Realizada' && monthOf(a.data_aula) === mes);
  const recebido = pg.filter(p => p.status === 'Pago' && (p.data_pagamento || '').startsWith(mes)).reduce((s, p) => s + Number(p.valor), 0);
  const aReceber = pg.filter(p => p.status === 'Pendente').reduce((s, p) => s + Number(p.valor), 0);
  const prog = al.filter(a => a.status === 'Assinante').map(a => {
    const n = feitas.filter(x => x.aluno_id === a.id).length;
    return `<tr><td>${esc(a.nome)}</td><td>${n} / ${a.aulas_mes}<div class="bar-prog"><i style="width:${Math.min(100, a.aulas_mes ? n / a.aulas_mes * 100 : 0)}%"></i></div></td></tr>`;
  }).join('');
  const stat = (n, l) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`;
  v.innerHTML = `<div class="grid">
    ${stat(al.length, 'Total de alunos')}${stat(cnt('Assinante'), 'Assinantes')}${stat(cnt('Novo'), 'Novos')}${stat(cnt('Inativo'), 'Inativos')}
    ${stat(al.filter(a => a.fez_experimental === 'Sim').length, 'Já fizeram experimental')}
    ${stat(feitas.length, 'Aulas realizadas no mês')}${stat(brl(recebido), 'Recebido no mês')}${stat(brl(aReceber), 'A receber')}</div>
    <h3>Aulas do mês por assinante</h3>
    ${prog ? `<div class="tablewrap"><table><tr><th>Aluno</th><th>Realizadas / contratadas</th></tr>${prog}</table></div>` : '<div class="empty">Nenhum assinante.</div>'}`;
}

// ---------- Alunos ----------
async function alunos(v) {
  const pid = state.prof.id;
  let rows = await run(sb.from('alunos').select('*').eq('professor_id', pid).order('nome'));
  const draw = () => {
    const q = document.getElementById('q').value.toLowerCase(), st = document.getElementById('fst').value;
    const list = rows.filter(a => (!st || a.status === st) && (a.nome + a.telefone).toLowerCase().includes(q));
    document.getElementById('tb').innerHTML = list.length ? list.map(a => `<tr>
      <td>${esc(a.nome)}</td><td>${a.telefone ? `<a href="https://wa.me/${esc(a.telefone)}" target="_blank" rel="noopener" style="color:#7dd3fc">${esc(a.telefone)}</a>` : ''}</td>
      <td><span class="tag ${a.status}">${a.status}</span></td><td>${a.fez_experimental}</td>
      <td>${brl(a.valor_hora_aula)}</td><td>${a.aulas_mes}</td><td>${esc(a.observacoes)}</td>
      <td class="act"><button class="link" data-e="${a.id}">Editar</button><button class="link danger" data-d="${a.id}">Excluir</button></td></tr>`).join('')
      : '<tr><td colspan="8" class="empty">Nenhum aluno.</td></tr>';
    v.querySelectorAll('[data-e]').forEach(b => b.onclick = () => form(rows.find(a => a.id == b.dataset.e)));
    v.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
      if (!confirm('Excluir aluno e todo o histórico de aulas e pagamentos dele?')) return;
      await run(sb.from('alunos').delete().eq('id', b.dataset.d)); alunos(v);
    });
  };
  const form = a => openForm(a ? 'Editar aluno' : 'Novo aluno', [
    { key: 'nome', label: 'Nome', req: true },
    { key: 'telefone', label: 'Telefone (com DDI)' },
    { key: 'status', label: 'Status', type: 'select', options: ['Novo', 'Assinante', 'Inativo'] },
    { key: 'fez_experimental', label: 'Fez experimental', type: 'select', options: ['Nao', 'Sim', 'Pendente'] },
    { key: 'valor_hora_aula', label: 'Valor por hora-aula (R$)', type: 'number', step: '0.01', def: 0 },
    { key: 'aulas_mes', label: 'Aulas por mês', type: 'number', def: 4 },
    { key: 'familia_id', label: 'ID família (opcional)', type: 'number' },
    { key: 'observacoes', label: 'Observações', type: 'textarea' },
  ], a || {}, async d => {
    d.professor_id = pid;
    await run(a ? sb.from('alunos').update(d).eq('id', a.id) : sb.from('alunos').insert(d));
    alunos(v);
  });
  v.innerHTML = `<div class="bar"><input id="q" class="grow" placeholder="Buscar nome ou telefone"><select id="fst"><option value="">Todos status</option><option>Novo</option><option>Assinante</option><option>Inativo</option></select><button class="primary" id="new">+ Aluno</button></div>
    <div class="tablewrap"><table><thead><tr><th>Nome</th><th>Telefone</th><th>Status</th><th>Experimental</th><th>Valor/h-aula</th><th>Aulas/mês</th><th>Obs.</th><th></th></tr></thead><tbody id="tb"></tbody></table></div>`;
  document.getElementById('q').oninput = draw; document.getElementById('fst').onchange = draw;
  document.getElementById('new').onclick = () => form(null);
  draw();
}

// ---------- Aulas ----------
async function aulas(v) {
  const pid = state.prof.id;
  const alunosL = await run(sb.from('alunos').select('id,nome,valor_hora_aula').eq('professor_id', pid).order('nome'));
  const nome = id => (alunosL.find(a => a.id === id) || {}).nome || '—';
  const mes = window._mes || monthOf();
  const first = mes + '-01', [y, m] = mes.split('-').map(Number);
  const next = new Date(y, m, 1).toISOString().slice(0, 10);
  const rows = await run(sb.from('aulas').select('*').eq('professor_id', pid).gte('data_aula', first).lt('data_aula', next).order('data_aula', { ascending: false }).order('horario', { ascending: false }));
  const form = a => openForm(a ? 'Editar aula' : 'Nova aula', [
    { key: 'aluno_id', label: 'Aluno', type: 'select', options: alunosL.map(x => [x.id, x.nome]) },
    { key: 'data_aula', label: 'Data', type: 'date', req: true, def: today() },
    { key: 'horario', label: 'Horário', type: 'time' },
    { key: 'duracao_horas', label: 'Horas-aula', type: 'number', step: '0.25', def: 1 },
    { key: 'tipo', label: 'Tipo', type: 'select', options: ['Regular', 'Experimental', 'Reposição', 'Mentoria'] },
    { key: 'status', label: 'Status', type: 'select', options: ['Agendada', 'Realizada', 'Cancelada', 'Faltou'] },
    { key: 'observacoes', label: 'Observações', type: 'textarea' },
  ], a || {}, async d => {
    d.professor_id = pid; d.aluno_id = Number(d.aluno_id);
    const al = alunosL.find(x => x.id === d.aluno_id);
    d.valor = +(Number(al.valor_hora_aula) * Number(d.duracao_horas || 1)).toFixed(2);
    const saved = await run(a ? sb.from('aulas').update(d).eq('id', a.id).select().single() : sb.from('aulas').insert(d).select().single());
    if (d.status === 'Realizada' && d.valor > 0) {
      const ex = await run(sb.from('pagamentos').select('id').eq('aula_id', saved.id));
      if (!ex.length) await run(sb.from('pagamentos').insert({ aluno_id: d.aluno_id, professor_id: pid, aula_id: saved.id, valor: d.valor, status: 'Pendente' }));
    }
    aulas(v);
  });
  v.innerHTML = `<div class="bar"><input type="month" id="mes" value="${mes}"><span class="grow"></span><button class="primary" id="new">+ Aula</button></div>
    <div class="tablewrap"><table><thead><tr><th>Data</th><th>Hora</th><th>Aluno</th><th>Tipo</th><th>H-aula</th><th>Valor</th><th>Status</th><th>Obs.</th><th></th></tr></thead><tbody>
    ${rows.length ? rows.map(a => `<tr><td>${fmtDate(a.data_aula)}</td><td>${(a.horario || '').slice(0, 5)}</td><td>${esc(nome(a.aluno_id))}</td><td>${a.tipo}</td><td>${a.duracao_horas}</td><td>${brl(a.valor)}</td>
    <td><span class="tag ${a.status}">${a.status}</span></td><td>${esc(a.observacoes)}</td>
    <td class="act"><button class="link" data-e="${a.id}">Editar</button><button class="link danger" data-d="${a.id}">Excluir</button></td></tr>`).join('') : '<tr><td colspan="9" class="empty">Nenhuma aula neste mês.</td></tr>'}</tbody></table></div>`;
  document.getElementById('mes').onchange = e => { window._mes = e.target.value || monthOf(); aulas(v); };
  document.getElementById('new').onclick = () => alunosL.length ? form(null) : toast('Cadastre um aluno primeiro.');
  v.querySelectorAll('[data-e]').forEach(b => b.onclick = () => form(rows.find(a => a.id == b.dataset.e)));
  v.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
    if (!confirm('Excluir esta aula?')) return;
    await run(sb.from('aulas').delete().eq('id', b.dataset.d)); aulas(v);
  });
}

// ---------- Pagamentos ----------
async function pagamentos(v) {
  const pid = state.prof.id, fst = window._pst ?? '';
  const alunosL = await run(sb.from('alunos').select('id,nome').eq('professor_id', pid).order('nome'));
  const nome = id => (alunosL.find(a => a.id === id) || {}).nome || '—';
  let q = sb.from('pagamentos').select('*, aulas(data_aula)').eq('professor_id', pid).order('created_at', { ascending: false });
  if (fst) q = q.eq('status', fst);
  const rows = await run(q);
  const total = rows.reduce((s, r) => s + Number(r.valor), 0);
  const form = () => openForm('Novo pagamento', [
    { key: 'aluno_id', label: 'Aluno', type: 'select', options: alunosL.map(x => [x.id, x.nome]) },
    { key: 'valor', label: 'Valor (R$)', type: 'number', step: '0.01', req: true },
    { key: 'status', label: 'Status', type: 'select', options: ['Pago', 'Pendente'] },
    { key: 'data_pagamento', label: 'Data do pagamento', type: 'date', def: today() },
    { key: 'forma', label: 'Forma', type: 'select', options: ['Pix', 'Dinheiro', 'Cartão', 'Transferência', 'Outro'] },
    { key: 'observacoes', label: 'Observações', type: 'textarea' },
  ], {}, async d => {
    d.professor_id = pid; d.aluno_id = Number(d.aluno_id);
    if (d.status === 'Pendente') d.data_pagamento = null;
    await run(sb.from('pagamentos').insert(d)); pagamentos(v);
  });
  v.innerHTML = `<div class="bar"><select id="fst"><option value="">Todos</option><option ${fst === 'Pendente' ? 'selected' : ''}>Pendente</option><option ${fst === 'Pago' ? 'selected' : ''}>Pago</option></select>
    <span class="grow" style="color:var(--muted)">Total listado: <b style="color:#fff">${brl(total)}</b></span><button class="primary" id="new">+ Pagamento</button></div>
    <div class="tablewrap"><table><thead><tr><th>Aluno</th><th>Aula</th><th>Valor</th><th>Status</th><th>Pago em</th><th>Forma</th><th>Obs.</th><th></th></tr></thead><tbody>
    ${rows.length ? rows.map(p => `<tr><td>${esc(nome(p.aluno_id))}</td><td>${fmtDate(p.aulas?.data_aula)}</td><td>${brl(p.valor)}</td><td><span class="tag ${p.status}">${p.status}</span></td>
    <td>${fmtDate(p.data_pagamento)}</td><td>${p.forma || ''}</td><td>${esc(p.observacoes)}</td>
    <td class="act">${p.status === 'Pendente' ? `<button class="link" data-pay="${p.id}">Marcar pago</button>` : ''}<button class="link danger" data-d="${p.id}">Excluir</button></td></tr>`).join('') : '<tr><td colspan="8" class="empty">Nenhum pagamento.</td></tr>'}</tbody></table></div>`;
  document.getElementById('fst').onchange = e => { window._pst = e.target.value; pagamentos(v); };
  document.getElementById('new').onclick = () => alunosL.length ? form() : toast('Cadastre um aluno primeiro.');
  v.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => openForm('Marcar como pago', [
    { key: 'data_pagamento', label: 'Data', type: 'date', def: today(), req: true },
    { key: 'forma', label: 'Forma', type: 'select', options: ['Pix', 'Dinheiro', 'Cartão', 'Transferência', 'Outro'] },
  ], {}, async d => { await run(sb.from('pagamentos').update({ ...d, status: 'Pago' }).eq('id', b.dataset.pay)); pagamentos(v); }));
  v.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
    if (!confirm('Excluir este pagamento?')) return;
    await run(sb.from('pagamentos').delete().eq('id', b.dataset.d)); pagamentos(v);
  });
}

// ---------- Material ----------
async function material(v) {
  const rows = await run(sb.from('material').select('*').order('ordem'));
  v.innerHTML = rows.length ? rows.map(r => `<div class="sec"><h3>${esc(r.secao)}</h3><pre>${esc(r.conteudo)}</pre></div>`).join('') : '<div class="empty">Sem material.</div>';
}

boot();
})();
