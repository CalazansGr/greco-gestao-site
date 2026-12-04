(() => {
const cfg = window.GRECO_CONFIG;
const $app = document.getElementById('app');
const modal = document.getElementById('modal');
const modalForm = document.getElementById('modal-form');
const sb = supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

const COLORS = ['#e50914', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#0891b2'];
const MESES = ['JANEIRO','FEVEREIRO','MARÇO','ABRIL','MAIO','JUNHO','JULHO','AGOSTO','SETEMBRO','OUTUBRO','NOVEMBRO','DEZEMBRO'];
const state = { prof: null, tab: 'dashboard', profs: [], cobAluno: null, mes: null, fAluno: '' };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = n => Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = d => d ? d.split('-').reverse().join('/') : '';
const fmtShort = d => { const [y, m, dd] = d.split('-'); return `${dd}/${m}/${y.slice(2)}`; };
const pad = n => String(n).padStart(2, '0');
const localISO = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => localISO();
const monthOf = d => d.slice(0, 7);
const hhmm = t => (t || '').slice(0, 5);
const initial = n => (n || '?').trim().charAt(0).toUpperCase();
const hm = h => { const m = Math.round(Number(h) * 60); return `${Math.floor(m / 60)}h ${pad(m % 60)}m`; };
const hoursBetween = (i, f) => { const [a, b] = i.split(':').map(Number), [c, d] = f.split(':').map(Number); return ((c * 60 + d) - (a * 60 + b)) / 60; };
const wa = tel => { const d = String(tel || '').replace(/\D/g, ''); return d.length >= 10 ? (d.length <= 11 ? '55' + d : d) : ''; };
// Contato clicável: e-mail -> mailto, telefone -> WhatsApp, outro texto -> só mostra
const ct = v => {
  if (!v || v === '--') return '<span style="color:var(--muted)">—</span>';
  if (v.includes('@')) return `<a class="ct" href="mailto:${esc(v)}">${esc(v)}</a>`;
  const n = wa(v);
  return n ? `<a class="ct" href="https://wa.me/${n}" target="_blank" rel="noopener">${esc(v)}</a>` : esc(v);
};

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2600);
}
async function run(q) {
  const { data, error } = await q;
  if (error) { toast('Erro: ' + error.message); throw error; }
  return data;
}

// ---------- Formulário genérico ----------
function openForm(title, fields, values, onSave, extra = '') {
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
      input = `<input name="${f.key}" type="${f.type || 'text'}" value="${esc(v)}" ${f.step ? `step="${f.step}"` : ''} ${f.req ? 'required' : ''} ${f.ph ? `placeholder="${esc(f.ph)}"` : ''}>`;
    }
    return `<div class="${f.full || f.type === 'textarea' ? 'full' : ''}"><label>${f.label}</label>${input}</div>`;
  }).join('');
  modalForm.innerHTML = `<h2 style="margin-top:0">${title}</h2><div class="row2">${html}</div>${extra}
    <div class="actions"><button type="button" id="m-cancel">Cancelar</button><button class="primary" id="m-save">Salvar</button></div>`;
  modal.showModal();
  document.getElementById('m-cancel').onclick = () => modal.close();
  modalForm.onsubmit = async e => {
    e.preventDefault();
    const out = {};
    new FormData(modalForm).forEach((v, k) => out[k] = v === '' ? null : v);
    try { await onSave(out); modal.close(); } catch (_) {}
  };
}

// ---------- Login / perfis ----------
async function boot() {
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
  await loadBase();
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

const TABS = [['dashboard', 'Hoje'], ['devedores', 'Devedores'], ['cobranca', 'Cobrança'], ['aulas', 'Aulas'], ['pagamentos', 'Pagamentos'], ['alunos', 'Alunos']];

function showMain() {
  const p = state.prof;
  $app.innerHTML = `<header class="top"><div class="mini" style="background:${esc(p.cor)}">${esc(initial(p.nome))}</div><b>${esc(p.nome)}</b>
    <span class="sp"></span><button class="link" id="switch">Trocar perfil</button><button class="link" id="logout">Sair</button></header>
    <nav class="tabs">${TABS.map(([k, l]) => `<button data-t="${k}" class="${k === state.tab ? 'on' : ''}">${l}</button>`).join('')}</nav><main id="view"></main>`;
  $app.querySelectorAll('nav button').forEach(b => b.onclick = () => go(b.dataset.t));
  document.getElementById('switch').onclick = showProfiles;
  document.getElementById('logout').onclick = async () => { await sb.auth.signOut(); showLogin(); };
  ({ dashboard, devedores, cobranca, aulas, pagamentos, alunos })[state.tab](document.getElementById('view'));
}
const go = t => { state.tab = t; showMain(); };

const getAlunos = () => run(sb.from('alunos_saldo').select('*').eq('professor_id', state.prof.id).order('nome'));
const stSaldo = a => a.saldo_atual < 0 ? 'Devendo' : a.saldo_atual > 0 ? 'Crédito' : 'Em dia';

// ---------- Hoje ----------
async function dashboard(v) {
  const hoje = today(), mes = monthOf(hoje);
  const [al, aulasMes] = await Promise.all([
    getAlunos(),
    run(sb.from('aulas_situacao').select('*').eq('professor_id', state.prof.id).gte('data', mes + '-01').order('data').order('inicio')),
  ]);
  const ativos = al.filter(a => a.ativo);
  const dev = ativos.filter(a => a.saldo_atual < 0).sort((a, b) => b.devendo_rs - a.devendo_rs);
  const cred = ativos.filter(a => a.saldo_atual > 0);
  const totalDev = dev.reduce((s, a) => s + Number(a.devendo_rs), 0);
  const aulasHoje = aulasMes.filter(a => a.data === hoje);
  const horasMes = aulasMes.reduce((s, a) => s + Number(a.horas), 0);
  const valorMes = aulasMes.reduce((s, a) => s + Number(a.valor), 0);
  const stat = (n, l, cls = '') => `<div class="stat ${cls}"><b>${n}</b><span>${l}</span></div>`;
  v.innerHTML = `<div class="grid">
    ${stat(brl(totalDev), 'Total devendo', totalDev ? 'red' : '')}
    ${stat(dev.length, 'Alunos devendo')}
    ${stat(num(cred.reduce((s, a) => s + Number(a.saldo_atual), 0)) + 'h', `Crédito pré-pago (${cred.length} alunos)`)}
    ${stat(aulasMes.length + ' · ' + num(horasMes) + 'h', 'Aulas no mês')}
    ${stat(brl(valorMes), 'Valor das aulas no mês')}</div>
    <h3>Quem está devendo</h3>
    ${dev.length ? `<div class="tablewrap"><table><thead><tr><th>Aluno</th><th>Contato do aluno</th><th>Responsável</th><th>Contato do responsável</th><th>Horas</th><th>Devendo</th><th></th></tr></thead><tbody>
    ${dev.map(a => `<tr><td>${esc(a.nome)}</td><td>${ct(a.contato_aluno)}</td><td>${esc(a.responsavel)}</td><td>${ct(a.contato_responsavel)}</td><td>${num(a.devendo_h)}h</td><td><b>${brl(a.devendo_rs)}</b></td>
      <td class="act"><button class="link" data-cob="${a.id}">Cobrança</button><button class="link" data-pay="${a.id}">Registrar pagamento</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Ninguém devendo. 🎉</div>'}
    <h3 style="margin-top:24px">Aulas de hoje (${fmtDate(hoje)})</h3>
    ${aulasHoje.length ? `<div class="tablewrap"><table><tbody>${aulasHoje.map(a => `<tr><td>${hhmm(a.inicio)}–${hhmm(a.fim)}</td><td>${esc(a.nome)}</td><td>${num(a.horas)}h</td><td><span class="tag ${a.situacao.replace(' ', '')}">${a.situacao}</span></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="empty">Nenhuma aula registrada hoje. As aulas entram pela aba Aulas (ou peça ao Claude: “atualiza”).</div>'}`;
  v.querySelectorAll('[data-cob]').forEach(b => b.onclick = () => { state.cobAluno = Number(b.dataset.cob); go('cobranca'); });
  v.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => payForm(al, Number(b.dataset.pay), () => dashboard(v)));
}

// ---------- Devedores ----------
async function devedores(v) {
  const al = (await getAlunos()).filter(a => a.ativo);
  const ord = { Devendo: 0, Crédito: 1, 'Em dia': 2 };
  al.sort((a, b) => ord[stSaldo(a)] - ord[stSaldo(b)] || b.devendo_rs - a.devendo_rs || a.nome.localeCompare(b.nome));
  const total = al.reduce((s, a) => s + Number(a.devendo_rs), 0);
  v.innerHTML = `<div class="bar"><span class="grow" style="color:var(--muted)">Total devendo: <b style="color:#fff;font-size:20px">${brl(total)}</b> · saldo desde ${fmtDate(cfgBase)}</span></div>
    <div class="tablewrap"><table><thead><tr><th>Aluno</th><th>Contato do aluno</th><th>Responsável</th><th>Contato do responsável</th><th>Preço/h</th><th>Saldo inicial</th><th>Dadas</th><th>Pagas</th><th>Saldo atual</th><th>Situação</th><th>Devendo</th><th></th></tr></thead><tbody>
    ${al.map(a => `<tr><td>${esc(a.nome)}</td><td>${ct(a.contato_aluno)}</td><td>${esc(a.responsavel)}</td><td>${ct(a.contato_responsavel)}</td>
    <td>${brl(a.preco_hora)}</td><td>${num(a.saldo_inicial_h)}</td><td>${num(a.horas_dadas)}</td><td>${num(a.horas_pagas)}</td>
    <td><b>${num(a.saldo_atual)}h</b></td><td><span class="tag ${stSaldo(a).replace(' ', '').replace('é', 'e')}">${stSaldo(a)}</span></td><td>${a.devendo_rs > 0 ? `<b>${brl(a.devendo_rs)}</b>` : '—'}</td>
    <td class="act">${a.devendo_rs > 0 ? `<button class="link" data-cob="${a.id}">Cobrança</button>` : ''}<button class="link" data-pay="${a.id}">Pagamento</button></td></tr>`).join('')}</tbody></table></div>`;
  v.querySelectorAll('[data-cob]').forEach(b => b.onclick = () => { state.cobAluno = Number(b.dataset.cob); go('cobranca'); });
  v.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => payForm(al, Number(b.dataset.pay), () => devedores(v)));
}

// ---------- Cobrança ----------
async function cobranca(v) {
  const al = (await getAlunos()).filter(a => a.ativo);
  const cfgRow = await run(sb.from('config').select('*').single());
  const devs = al.filter(a => a.devendo_rs > 0);
  if (!state.cobAluno || !al.find(a => a.id === state.cobAluno)) state.cobAluno = (devs[0] || al[0] || {}).id;
  const a = al.find(x => x.id === state.cobAluno);
  let texto = '', aviso = '';
  if (a) {
    if (a.devendo_h <= 0) {
      texto = a.saldo_atual > 0 ? '' : '';
      aviso = a.saldo_atual > 0 ? `${a.nome} tem crédito de ${num(a.saldo_atual)}h. Não há cobrança.` : `${a.nome} está em dia. Não há cobrança.`;
    } else {
      const ab = await run(sb.from('aulas_situacao').select('data,inicio,horas,horas_abertas').eq('aluno_id', a.id).gt('horas_abertas', 0).order('data').order('inicio'));
      const porMes = {};
      ab.forEach(x => (porMes[monthOf(x.data)] ||= []).push(x));
      const linha = '='.repeat(20);
      const caixas = Object.keys(porMes).sort().map(m => {
        const [y, mm] = m.split('-');
        return [`${MESES[Number(mm) - 1]} - ${y}`, linha, ...porMes[m].map(x => `=  ${fmtShort(x.data)} = ${hm(x.horas_abertas)}  =`), linha].join('\n');
      });
      const reg = ab.reduce((s, x) => s + Number(x.horas_abertas), 0);
      if (reg < Number(a.devendo_h) - 0.001)
        aviso = `Atenção: ${a.nome} deve ${hm(a.devendo_h)}, mas só ${hm(reg)} têm aula registrada aqui. As ${hm(a.devendo_h - reg)} restantes são de aulas anteriores ao histórico: busque as datas na Agenda e acrescente à mensagem.`;
      const total = Number(a.devendo_rs);
      texto = [...caixas, '', cfgRow.pix_chave || '', cfgRow.pix_nome || '', `Total: ${total % 1 ? brl(total) : 'R$ ' + total.toLocaleString('pt-BR')}`].join('\n').replace(/\n\n\n/g, '\n\n');
    }
  }
  v.innerHTML = `<div class="bar"><select id="sel">${al.map(x => `<option value="${x.id}" ${x.id === state.cobAluno ? 'selected' : ''}>${esc(x.nome)}${x.devendo_rs > 0 ? ' — ' + brl(x.devendo_rs) : ''}</option>`).join('')}</select>
    ${wa(a?.contato_responsavel) ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${wa(a.contato_responsavel)}">WhatsApp de ${esc(a.responsavel || 'responsável')}</a>` : ''}
    ${wa(a?.contato_aluno) ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${wa(a.contato_aluno)}">WhatsApp de ${esc(a.nome)}</a>` : ''}</div>
    ${a ? `<div class="contatos"><div><span>Responsável</span><b>${esc(a.responsavel || '—')}</b> ${ct(a.contato_responsavel)}</div><div><span>Aluno</span><b>${esc(a.nome)}</b> ${ct(a.contato_aluno)}</div></div>` : ''}
    ${aviso ? `<div class="aviso">${esc(aviso)}</div>` : ''}
    ${texto ? `<pre class="msg" id="msg">${esc(texto)}</pre><div class="bar"><button class="primary" id="copy">Copiar mensagem</button><span style="color:var(--muted)">Só gera o texto: nada é enviado aos pais. Confira a chave Pix em “Alunos”.</span></div>` : ''}`;
  document.getElementById('sel').onchange = e => { state.cobAluno = Number(e.target.value); cobranca(v); };
  const c = document.getElementById('copy');
  if (c) c.onclick = async () => { await navigator.clipboard.writeText(texto); toast('Mensagem copiada'); };
}

// ---------- Aulas ----------
async function aulas(v) {
  const al = (await getAlunos()).filter(a => a.ativo);
  const mes = state.mes || monthOf(today());
  const [y, m] = mes.split('-').map(Number);
  const prox = `${m === 12 ? y + 1 : y}-${pad(m === 12 ? 1 : m + 1)}-01`;
  let q = sb.from('aulas_situacao').select('*').eq('professor_id', state.prof.id).gte('data', mes + '-01').lt('data', prox).order('data', { ascending: false }).order('inicio', { ascending: false });
  if (state.fAluno) q = q.eq('aluno_id', state.fAluno);
  const rows = await run(q);
  const horas = rows.reduce((s, r) => s + Number(r.horas), 0), valor = rows.reduce((s, r) => s + Number(r.valor), 0);
  const form = a => openForm(a ? 'Editar aula' : 'Nova aula', [
    { key: 'aluno_id', label: 'Aluno', type: 'select', options: [...al.map(x => [x.id, x.nome]), ['avulso', 'Aula pontual (não é aluno)…']], def: a?.aluno_id || '' , full: true},
    { key: 'avulso_nome', label: 'Nome (só aula pontual)', def: a?.aluno_avulso || '' },
    { key: 'avulso_preco', label: 'Preço/h pontual', type: 'number', step: '0.01', def: a?.aluno_id ? '' : a?.preco_hora || '' },
    { key: 'data', label: 'Data', type: 'date', req: true, def: today() },
    { key: 'tipo', label: 'Tipo', type: 'select', options: ['Regular', 'Experimental', 'Pontual'] },
    { key: 'inicio', label: 'Início', type: 'time', req: true },
    { key: 'fim', label: 'Fim', type: 'time', req: true },
    { key: 'obs', label: 'Obs.', type: 'textarea' },
  ], a ? { ...a, inicio: hhmm(a.inicio), fim: hhmm(a.fim) } : {}, async d => {
    const avulso = d.aluno_id === 'avulso';
    const aluno = avulso ? null : al.find(x => x.id === Number(d.aluno_id));
    if (avulso && !d.avulso_nome) { toast('Informe o nome da aula pontual.'); throw 0; }
    const h = hoursBetween(d.inicio, d.fim);
    if (h <= 0) { toast('O fim precisa ser depois do início.'); throw 0; }
    const preco = d.tipo === 'Experimental' ? 0 : avulso ? Number(d.avulso_preco || 0) : Number(aluno.preco_hora);
    const row = { data: d.data, inicio: d.inicio, fim: d.fim, aluno_id: aluno ? aluno.id : null, aluno_avulso: avulso ? d.avulso_nome : null,
      professor_id: aluno ? aluno.professor_id : state.prof.id, tipo: avulso ? 'Pontual' : d.tipo, horas: +h.toFixed(2), preco_hora: preco, valor: +(h * preco).toFixed(2), obs: d.obs };
    await run(a ? sb.from('aulas').update(row).eq('id', a.id) : sb.from('aulas').insert(row));
    aulas(v);
  }, '<div style="color:var(--muted);font-size:13px;margin-top:8px">Horas e valor são calculados pelo horário e pelo preço/h do aluno. Experimental = grátis.</div>');
  v.innerHTML = `<div class="bar"><input type="month" id="mes" value="${mes}">
    <select id="fal"><option value="">Todos os alunos</option>${al.map(x => `<option value="${x.id}" ${state.fAluno == x.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select>
    <span class="grow" style="color:var(--muted)">${rows.length} aulas · ${num(horas)}h · ${brl(valor)}</span><button class="primary" id="new">+ Aula</button></div>
    <div class="tablewrap"><table><thead><tr><th>Data</th><th>Horário</th><th>Aluno</th><th>Horas</th><th>Preço/h</th><th>Valor</th><th>Situação</th><th>Obs.</th><th></th></tr></thead><tbody>
    ${rows.length ? rows.map(r => `<tr><td>${fmtDate(r.data)}</td><td>${hhmm(r.inicio)}–${hhmm(r.fim)}</td><td>${esc(r.nome)}</td><td>${num(r.horas)}</td><td>${brl(r.preco_hora)}</td><td>${brl(r.valor)}</td>
    <td><span class="tag ${r.situacao.replace(' ', '')}">${r.situacao}${r.situacao === 'Parcial' ? ` (${num(r.horas_abertas)}h)` : ''}</span></td><td>${esc(r.obs)}</td>
    <td class="act"><button class="link" data-e="${r.id}">Editar</button><button class="link danger" data-d="${r.id}">Excluir</button></td></tr>`).join('') : '<tr><td colspan="9" class="empty">Nenhuma aula.</td></tr>'}</tbody></table></div>`;
  document.getElementById('mes').onchange = e => { state.mes = e.target.value || null; aulas(v); };
  document.getElementById('fal').onchange = e => { state.fAluno = e.target.value; aulas(v); };
  document.getElementById('new').onclick = () => form(null);
  v.querySelectorAll('[data-e]').forEach(b => b.onclick = () => form(rows.find(r => r.id == b.dataset.e)));
  v.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
    if (!confirm('Excluir esta aula? O saldo do aluno será recalculado.')) return;
    await run(sb.from('aulas').delete().eq('id', b.dataset.d)); aulas(v);
  });
}

// ---------- Pagamentos ----------
function payForm(al, alunoId, after) {
  const defDT = (() => { const d = new Date(); return `${localISO(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; })();
  const sel = al.find(a => a.id === alunoId);
  openForm('Registrar pagamento', [
    { key: 'aluno_id', label: 'Aluno', type: 'select', options: al.map(x => [x.id, `${x.nome} (${num(x.saldo_atual)}h)`]), def: alunoId, full: true },
    { key: 'data_hora', label: 'Data e hora', type: 'datetime-local', req: true, def: defDT },
    { key: 'horas', label: 'Horas pagas', type: 'number', step: '0.25', ph: sel && sel.devendo_h > 0 ? `deve ${num(sel.devendo_h)}h` : '' },
    { key: 'valor', label: 'Valor pago (R$) — opcional', type: 'number', step: '0.01', ph: sel && sel.devendo_rs > 0 ? `deve ${num(sel.devendo_rs)}` : '' },
    { key: 'obs', label: 'Obs.', type: 'textarea' },
  ], {}, async d => {
    const a = al.find(x => x.id === Number(d.aluno_id));
    let horas = d.horas ? Number(d.horas) : null;
    const valor = d.valor ? Number(d.valor) : null;
    if (horas == null && valor != null) {
      horas = +(valor / Number(a.preco_hora)).toFixed(2);
      if (!confirm(`R$ ${valor} ÷ R$ ${a.preco_hora}/h = ${horas}h para ${a.nome}. Confirma?`)) throw 0;
    }
    if (!horas || horas <= 0) { toast('Informe as horas pagas (ou o valor).'); throw 0; }
    await run(sb.from('pagamentos').insert({ aluno_id: a.id, data_hora: new Date(d.data_hora).toISOString(), horas, valor, obs: d.obs }));
    toast(`Pagamento registrado: ${a.nome}, ${num(horas)}h`);
    after();
  });
}

async function pagamentos(v) {
  const al = (await getAlunos()).filter(a => a.ativo);
  const rows = await run(sb.from('pagamentos').select('*').in('aluno_id', al.map(a => a.id)).order('data_hora', { ascending: false }));
  const nome = id => (al.find(a => a.id === id) || {}).nome || '—';
  v.innerHTML = `<div class="bar"><span class="grow" style="color:var(--muted)">Cada pagamento abate horas do saldo do aluno. Só contam pagamentos depois de ${fmtDate(cfgBase)}.</span><button class="primary" id="new">+ Pagamento</button></div>
    <div class="tablewrap"><table><thead><tr><th>Data</th><th>Aluno</th><th>Horas pagas</th><th>Valor</th><th>Obs.</th><th></th></tr></thead><tbody>
    ${rows.length ? rows.map(p => `<tr><td>${new Date(p.data_hora).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</td><td>${esc(nome(p.aluno_id))}</td><td>${num(p.horas)}h</td><td>${p.valor != null ? brl(p.valor) : '—'}</td><td>${esc(p.obs)}</td>
    <td class="act"><button class="link danger" data-d="${p.id}">Excluir</button></td></tr>`).join('') : '<tr><td colspan="6" class="empty">Nenhum pagamento.</td></tr>'}</tbody></table></div>`;
  document.getElementById('new').onclick = () => payForm(al, (al.find(a => a.devendo_rs > 0) || al[0]).id, () => pagamentos(v));
  v.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
    if (!confirm('Excluir este pagamento? O saldo do aluno será recalculado.')) return;
    await run(sb.from('pagamentos').delete().eq('id', b.dataset.d)); pagamentos(v);
  });
}

// ---------- Alunos + configurações ----------
async function alunos(v) {
  const al = await getAlunos();
  const cfgRow = await run(sb.from('config').select('*').single());
  const form = a => openForm(a ? 'Editar aluno' : 'Novo aluno', [
    { key: 'nome', label: 'Aluno', req: true },
    { key: 'preco_hora', label: 'Preço por hora (R$)', type: 'number', step: '0.01', req: true, def: 70 },
    { key: 'responsavel', label: 'Responsável' },
    { key: 'contato_responsavel', label: 'Celular do responsável' },
    { key: 'contato_aluno', label: 'Contato do aluno' },
    { key: 'whatsapp', label: 'WhatsApp', type: 'select', options: ['Business', 'Normal'] },
    { key: 'saldo_inicial_h', label: 'Saldo inicial (h) — negativo = devendo', type: 'number', step: '0.25', def: 0 },
    { key: 'ativo', label: 'Situação', type: 'select', options: [['true', 'Ativo'], ['false', 'Inativo']], def: a ? String(a.ativo) : 'true' },
    { key: 'obs', label: 'Obs.', type: 'textarea' },
  ], a || {}, async d => {
    d.professor_id = state.prof.id; d.ativo = d.ativo === 'true';
    await run(a ? sb.from('alunos').update(d).eq('id', a.id) : sb.from('alunos').insert(d));
    alunos(v);
  }, '<div style="color:var(--muted);font-size:13px;margin-top:8px">O saldo inicial vale na data base. Depois dela o saldo muda sozinho com aulas e pagamentos.</div>');
  v.innerHTML = `<div class="bar"><span class="grow" style="color:var(--muted)">${al.filter(a => a.ativo).length} alunos ativos</span><button id="cfg">Pix e data base</button><button class="primary" id="new">+ Aluno</button></div>
    <div class="tablewrap"><table><thead><tr><th>Aluno</th><th>Contato do aluno</th><th>Responsável</th><th>Contato do responsável</th><th>Preço/h</th><th>WhatsApp</th><th>Saldo atual</th><th>Obs.</th><th></th></tr></thead><tbody>
    ${al.map(a => `<tr style="${a.ativo ? '' : 'opacity:.5'}"><td>${esc(a.nome)}</td><td>${ct(a.contato_aluno)}</td><td>${esc(a.responsavel)}</td><td>${ct(a.contato_responsavel)}</td>
    <td>${brl(a.preco_hora)}</td><td>${a.whatsapp || ''}</td><td>${num(a.saldo_atual)}h</td><td>${esc(a.obs)}</td>
    <td class="act"><button class="link" data-e="${a.id}">Editar</button></td></tr>`).join('')}</tbody></table></div>`;
  document.getElementById('new').onclick = () => form(null);
  document.getElementById('cfg').onclick = () => openForm('Pix e data base', [
    { key: 'pix_chave', label: 'Chave Pix', def: cfgRow.pix_chave },
    { key: 'pix_nome', label: 'Nome que aparece na cobrança', def: cfgRow.pix_nome },
    { key: 'data_base', label: 'Data/hora base do saldo', type: 'datetime-local', full: true, def: new Date(cfgRow.data_base).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 16).replace(' ', 'T') },
  ], {}, async d => {
    await run(sb.from('config').update({ pix_chave: d.pix_chave, pix_nome: d.pix_nome, data_base: new Date(d.data_base + ':00-03:00').toISOString() }).eq('id', 1));
    await loadBase(); alunos(v);
  }, '<div style="color:#ffb4b4;font-size:13px;margin-top:8px">Mudar a data base só deve ser feito no fechamento do mês, junto com o novo saldo inicial de cada aluno.</div>');
  v.querySelectorAll('[data-e]').forEach(b => b.onclick = () => form(al.find(a => a.id == b.dataset.e)));
}

let cfgBase = '';
async function loadBase() {
  const c = await run(sb.from('config').select('data_base').single());
  cfgBase = new Date(c.data_base).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
}
boot();
})();
