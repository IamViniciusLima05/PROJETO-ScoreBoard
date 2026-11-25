/* ScoreBoard — placar com times/jogadores, meta de pontos, cronômetro e histórico */

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const banco = {
  ler(k, padrao) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? padrao; } catch { return padrao; } },
  salvar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem storage */ } }
};
const dois = (n) => String(n).padStart(2, '0');
const CORES = ['#2ee59d', '#ff5d73', '#4dabf7', '#ffd43b', '#b197fc', '#ff922b', '#63e6be', '#f783ac'];
const PRESETS = [
  { nome: 'Truco', meta: 12, passos: '1, 3, 6, 9', p: ['Nós', 'Eles'] },
  { nome: 'Vôlei', meta: 25, passos: '1', p: ['Time A', 'Time B'] },
  { nome: 'Gincana', meta: '', passos: '10, 50, 100', p: ['Equipe Azul', 'Equipe Vermelha', 'Equipe Amarela'] },
  { nome: 'Dominó', meta: 100, passos: '5, 10, 25', p: ['Dupla 1', 'Dupla 2'] },
  { nome: 'Quiz', meta: '', passos: '1, 2, 3', p: ['Ana', 'Bruno', 'Carla', 'Diego'] }
];

let partida = banco.ler('sb_partida', null);
let historico = banco.ler('sb_historico', null) ?? [
  { id: 1, nome: 'Truco', fim: Date.now() - 864e5 * 2, dur: 1840, meta: 12, times: [{ nome: 'Nós', cor: '#2ee59d', pontos: 12 }, { nome: 'Eles', cor: '#ff5d73', pontos: 9 }] },
  { id: 2, nome: 'Gincana da firma', fim: Date.now() - 864e5 * 6, dur: 5400, meta: null, times: [{ nome: 'Equipe Azul', cor: '#4dabf7', pontos: 380 }, { nome: 'Equipe Vermelha', cor: '#ff5d73', pontos: 410 }, { nome: 'Equipe Amarela', cor: '#ffd43b', pontos: 290 }] }
];
const salvarPartida = () => banco.salvar('sb_partida', partida);
const salvarHist = () => banco.salvar('sb_historico', historico);

/* ---------- Telas ---------- */
function mostrar(tela) {
  $('#tela-config').hidden = !(tela === 'placar' && !partida);
  $('#tela-placar').hidden = !(tela === 'placar' && partida);
  $('#tela-historico').hidden = tela !== 'historico';
  $$('[data-tela]').forEach((b) => b.setAttribute('aria-current', b.dataset.tela === tela));
  if (tela === 'historico') desenharHistorico();
  if (tela === 'placar' && partida) desenharPlacar();
  if (tela === 'placar' && !partida) prepararConfig();
}
$$('[data-tela]').forEach((b) => b.addEventListener('click', () => mostrar(b.dataset.tela)));

/* ---------- Configuração ---------- */
function linhaParticipante(nome = '', cor = null) {
  const ol = $('#c-participantes');
  if (ol.children.length >= 8) return;
  const li = document.createElement('li');
  const n = ol.children.length;
  li.innerHTML = `<input type="color" value="${cor || CORES[n % CORES.length]}" aria-label="Cor"><input class="nome" maxlength="24" placeholder="Time ou jogador ${n + 1}" aria-label="Nome ${n + 1}"><button type="button" class="x" aria-label="Remover">×</button>`;
  li.querySelector('.nome').value = nome;
  ol.append(li);
  atualizarRemover();
}
function atualizarRemover() {
  const lis = $$('#c-participantes li');
  lis.forEach((li) => { li.querySelector('.x').disabled = lis.length <= 2; });
  $('#c-add').hidden = lis.length >= 8;
}
function prepararConfig(base = null) {
  $('#c-participantes').innerHTML = '';
  const p = base || { nome: '', meta: '', passos: '1, 2, 5', p: ['', ''] };
  $('#c-nome').value = p.nome; $('#c-meta').value = p.meta ?? ''; $('#c-passos').value = p.passos;
  (p.times || p.p.map((n) => ({ nome: n }))).forEach((t) => linhaParticipante(t.nome, t.cor));
  $('#c-erro').textContent = '';
}
$('#presets').innerHTML = PRESETS.map((p, i) => `<button type="button" data-preset="${i}">${p.nome}</button>`).join('');
$('#presets').addEventListener('click', (e) => { const b = e.target.closest('[data-preset]'); if (b) prepararConfig(PRESETS[+b.dataset.preset]); });
$('#c-add').addEventListener('click', () => { linhaParticipante(); $$('#c-participantes .nome').at(-1).focus(); });
$('#c-participantes').addEventListener('click', (e) => { const x = e.target.closest('.x'); if (x && !x.disabled) { x.parentElement.remove(); atualizarRemover(); } });
$('#form-config').addEventListener('submit', (e) => {
  e.preventDefault();
  const times = $$('#c-participantes li').map((li, i) => ({ nome: li.querySelector('.nome').value.trim() || `Time ${i + 1}`, cor: li.querySelector('[type=color]').value, pontos: 0 }));
  const nomes = times.map((t) => t.nome.toLowerCase());
  if (new Set(nomes).size !== nomes.length) { $('#c-erro').textContent = 'Use nomes diferentes para cada time.'; return; }
  const passos = [...new Set($('#c-passos').value.split(/[,;\s]+/).map((n) => Math.abs(parseInt(n, 10))).filter((n) => n > 0 && n < 10000))].slice(0, 4).sort((a, b) => a - b);
  iniciarPartida({ nome: $('#c-nome').value.trim() || 'Partida', meta: +$('#c-meta').value || null, passos: passos.length ? passos : [1], tempo: $('#c-tempo').checked, times });
});
function iniciarPartida(cfg) {
  partida = { ...cfg, inicio: Date.now(), acumulado: 0, rodando: true, retomada: Date.now(), lances: [], venceu: null };
  salvarPartida(); mostrar('placar');
}

/* ---------- Placar ---------- */
const tempoMs = () => partida.acumulado + (partida.rodando ? Date.now() - partida.retomada : 0);
const fmtTempo = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}:` : '') + `${dois(Math.floor((s % 3600) / 60))}:${dois(s % 60)}`;
function desenharPlacar(animar = null) {
  const p = partida;
  $('#p-nome').textContent = p.nome;
  $('#p-info').textContent = `${p.times.length} ${p.times.length === 2 ? 'times' : 'participantes'}${p.meta ? ` · vence quem fizer ${p.meta}` : ' · sem limite de pontos'}`;
  $('#p-relogio').hidden = !p.tempo;
  const ordem = [...p.times].sort((a, b) => b.pontos - a.pontos);
  const max = ordem[0].pontos, empate = ordem.filter((t) => t.pontos === max).length > 1;
  const box = $('#placares');
  box.className = `placares ${p.times.length === 2 ? 'dois' : ''}`;
  box.innerHTML = p.times.map((t, i) => {
    const pos = ordem.findIndex((o) => o.pontos === t.pontos) + 1;
    const lider = t.pontos === max && max > 0 && !empate;
    return `<section class="time ${lider ? 'lider' : ''}" style="--c:${t.cor}" aria-label="${escapar(t.nome)}">
      <div class="time__topo"><h2>${lider ? '<span class="coroa" aria-hidden="true">♛</span> ' : ''}${escapar(t.nome)}</h2><span class="posicao">${max > 0 ? `${pos}º lugar` : ''}</span></div>
      <button class="pontos" data-custom="${i}" aria-label="${t.pontos} pontos. Toque para lançar outro valor" title="Toque para lançar um valor">${t.pontos}</button>
      <p class="falta">${p.meta && !p.venceu ? (t.pontos >= p.meta ? 'Chegou na meta!' : `faltam ${p.meta - t.pontos}`) : ''}</p>
      <div class="botoes"><button class="menos" data-time="${i}" data-v="-1" aria-label="Tirar 1 ponto de ${escapar(t.nome)}">−1</button>${p.passos.map((v) => `<button data-time="${i}" data-v="${v}" aria-label="Somar ${v} para ${escapar(t.nome)}">+${v}</button>`).join('')}</div>
    </section>`;
  }).join('');
  if (animar !== null) { const el = box.querySelectorAll('.pontos')[animar]; el?.classList.add('pulo'); }
  $('#p-desfazer').disabled = !p.lances.length;
  $('#p-pausar').textContent = p.rodando ? 'Pausar tempo' : 'Retomar tempo';
  $('#p-pausar').hidden = !p.tempo;
  $('#n-lances').textContent = p.lances.length ? `(${p.lances.length})` : '';
  $('#lances').innerHTML = [...p.lances].reverse().map((l) => `<li>${fmtTempo(Math.floor(l.t / 1000))} · <b>${escapar(p.times[l.i].nome)}</b> ${l.v > 0 ? '+' : ''}${l.v} → ${l.total}</li>`).join('');
  tique();
}
function lancar(i, v) {
  const p = partida, t = p.times[i];
  if (!t || !v) return;
  const novo = Math.max(0, t.pontos + v);
  if (novo === t.pontos) return;
  p.lances.push({ i, v: novo - t.pontos, total: novo, t: tempoMs() });
  t.pontos = novo;
  salvarPartida(); desenharPlacar(i);
  if (navigator.vibrate) navigator.vibrate(15);
  if (p.meta && !p.venceu && t.pontos >= p.meta) declararVencedor(i);
}
function tique() {
  if (!partida || $('#tela-placar').hidden) return;
  const r = $('#p-relogio');
  r.textContent = fmtTempo(Math.floor(tempoMs() / 1000));
  r.classList.toggle('parado', !partida.rodando);
}
setInterval(tique, 500);

$('#placares').addEventListener('click', (e) => {
  const b = e.target.closest('[data-time]');
  if (b) { lancar(+b.dataset.time, +b.dataset.v); return; }
  const c = e.target.closest('[data-custom]');
  if (c) {
    const i = +c.dataset.custom;
    $('#dp-titulo').textContent = `Pontos para ${partida.times[i].nome}`;
    $('#dp-valor').value = ''; $('#dlg-pontos').dataset.time = i;
    $('#dlg-pontos').showModal(); $('#dp-valor').focus();
  }
});
$('#dlg-pontos').addEventListener('close', () => {
  if ($('#dlg-pontos').returnValue === 'ok') lancar(+$('#dlg-pontos').dataset.time, parseInt($('#dp-valor').value, 10) || 0);
});
$('#p-desfazer').addEventListener('click', () => {
  const l = partida.lances.pop();
  if (!l) return;
  partida.times[l.i].pontos = Math.max(0, partida.times[l.i].pontos - l.v);
  if (partida.venceu !== null && partida.meta && partida.times[partida.venceu].pontos < partida.meta) partida.venceu = null;
  salvarPartida(); desenharPlacar();
});
$('#p-pausar').addEventListener('click', () => {
  if (partida.rodando) { partida.acumulado = tempoMs(); partida.rodando = false; }
  else { partida.retomada = Date.now(); partida.rodando = true; }
  salvarPartida(); desenharPlacar();
});
let confirmaZerar = false;
$('#p-zerar').addEventListener('click', (e) => {
  if (!confirmaZerar) { confirmaZerar = true; e.target.textContent = 'Confirmar?'; setTimeout(() => { confirmaZerar = false; e.target.textContent = 'Zerar pontos'; }, 3000); return; }
  confirmaZerar = false; e.target.textContent = 'Zerar pontos';
  partida.times.forEach((t) => { t.pontos = 0; }); partida.lances = []; partida.venceu = null;
  salvarPartida(); desenharPlacar(); toast('Pontos zerados');
});

/* Atalhos: 1–8 somam o menor valor ao time; Shift tira 1 */
document.addEventListener('keydown', (e) => {
  if (!partida || $('#tela-placar').hidden || $('dialog[open]') || e.target.matches('input')) return;
  const n = parseInt(e.key, 10) || parseInt(e.code?.replace('Digit', ''), 10);
  if (n >= 1 && n <= partida.times.length) lancar(n - 1, e.shiftKey ? -1 : partida.passos[0]);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $('#p-desfazer').click(); }
});

/* ---------- Fim de partida ---------- */
function declararVencedor(i) {
  partida.venceu = i; salvarPartida();
  const t = partida.times[i];
  $('#dlg-vencedor').style.setProperty('--c', t.cor);
  $('#v-titulo').textContent = t.nome;
  $('#v-placar').textContent = [...partida.times].sort((a, b) => b.pontos - a.pontos).map((x) => `${x.nome} ${x.pontos}`).join(' · ');
  $('#dlg-vencedor').showModal();
  confete(t.cor);
}
function encerrar() {
  const p = partida;
  if (p.times.some((t) => t.pontos > 0)) {
    historico.unshift({ id: Date.now(), nome: p.nome, fim: Date.now(), dur: Math.floor(tempoMs() / 1000), meta: p.meta, times: p.times.map((t) => ({ nome: t.nome, cor: t.cor, pontos: t.pontos })) });
    historico = historico.slice(0, 100); salvarHist();
  }
  const cfg = { nome: p.nome, meta: p.meta, passos: p.passos.join(', '), times: p.times };
  partida = null; banco.salvar('sb_partida', null);
  return cfg;
}
$('#p-encerrar').addEventListener('click', (e) => {
  const b = e.currentTarget;
  if (b.textContent !== 'Confirmar encerramento') { b.textContent = 'Confirmar encerramento'; setTimeout(() => { b.textContent = 'Encerrar partida'; }, 3000); return; }
  b.textContent = 'Encerrar partida';
  const ordem = [...partida.times].sort((a, c) => c.pontos - a.pontos);
  const teveVencedor = ordem[0].pontos > (ordem[1]?.pontos ?? -1);
  encerrar(); mostrar('historico');
  toast(teveVencedor ? `Partida salva. ${ordem[0].nome} venceu!` : 'Partida salva no histórico');
});
$('#v-continuar').addEventListener('click', () => $('#dlg-vencedor').close());
$('#v-revanche').addEventListener('click', () => {
  const cfg = encerrar();
  $('#dlg-vencedor').close();
  iniciarPartida({ nome: cfg.nome, meta: cfg.meta, passos: cfg.passos.split(', ').map(Number), tempo: true, times: cfg.times.map((t) => ({ ...t, pontos: 0 })) });
  toast('Revanche! Placar zerado.');
});
$('#v-nova').addEventListener('click', () => { const cfg = encerrar(); $('#dlg-vencedor').close(); mostrar('placar'); prepararConfig({ ...cfg, meta: cfg.meta ?? '' }); });

/* ---------- Histórico ---------- */
function desenharHistorico() {
  // vitórias por nome (só partidas com vencedor claro)
  const vit = {};
  historico.forEach((h) => {
    const o = [...h.times].sort((a, b) => b.pontos - a.pontos);
    if (o[0].pontos > (o[1]?.pontos ?? -1)) { const k = o[0].nome; vit[k] = vit[k] || { n: 0, cor: o[0].cor }; vit[k].n++; }
  });
  const top = Object.entries(vit).sort((a, b) => b[1].n - a[1].n).slice(0, 4);
  $('#ranking').innerHTML = top.map(([nome, v]) => `<div style="--c:${v.cor}"><strong>${v.n}</strong><span>${v.n === 1 ? 'vitória' : 'vitórias'} · ${escapar(nome)}</span></div>`).join('');
  $('#historico').innerHTML = historico.length ? historico.map((h) => {
    const o = [...h.times].sort((a, b) => b.pontos - a.pontos), venc = o[0].pontos > (o[1]?.pontos ?? -1) ? o[0].nome : null;
    return `<li class="partida"><div><h3>${escapar(h.nome)}</h3><small>${new Date(h.fim).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })} · ${fmtTempo(h.dur)} de jogo${venc ? ` · 🏆 ${escapar(venc)}` : ' · empate'}</small></div>
      <div class="acoes-p"><button class="link" data-revanche="${h.id}">Jogar de novo</button></div>
      <div class="res">${o.map((t) => `<span class="${t.nome === venc ? 'venc' : ''}" style="--c:${t.cor}">${escapar(t.nome)} ${t.pontos}</span>`).join('')}</div></li>`;
  }).join('') : '<li class="vazio">Nenhuma partida no histórico ainda.</li>';
}
$('#historico').addEventListener('click', (e) => {
  const b = e.target.closest('[data-revanche]');
  if (!b) return;
  const h = historico.find((x) => x.id === +b.dataset.revanche);
  if (partida) { toast('Encerre a partida atual antes de começar outra'); mostrar('placar'); return; }
  mostrar('placar'); prepararConfig({ nome: h.nome, meta: h.meta ?? '', passos: '1, 2, 5', times: h.times });
});
let confirmaLimpar = false;
$('#h-limpar').addEventListener('click', (e) => {
  if (!confirmaLimpar) { confirmaLimpar = true; e.target.textContent = 'Clique de novo para limpar'; setTimeout(() => { confirmaLimpar = false; e.target.textContent = 'Limpar histórico'; }, 3000); return; }
  confirmaLimpar = false; e.target.textContent = 'Limpar histórico';
  historico = []; salvarHist(); desenharHistorico();
});

/* Confete na cor do vencedor */
function confete(cor) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = $('#confete'), ctx = c.getContext('2d');
  (document.querySelector('dialog[open]') || document.body).append(c);
  c.width = innerWidth; c.height = innerHeight;
  const cores = [cor, '#ffffff', '#ffd43b'];
  const ps = Array.from({ length: 160 }, () => ({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.5, vy: 2 + Math.random() * 4, vx: (Math.random() - 0.5) * 2, r: 4 + Math.random() * 6, a: Math.random() * 6, cor: cores[Math.floor(Math.random() * cores.length)] }));
  let t = 0;
  (function q() {
    ctx.clearRect(0, 0, c.width, c.height);
    ps.forEach((p) => { p.y += p.vy; p.x += p.vx + Math.sin((t + p.a * 10) / 15); p.a += 0.1; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.cor; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore(); });
    if (++t < 220) requestAnimationFrame(q); else ctx.clearRect(0, 0, c.width, c.height);
  })();
}

let timerToast;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(timerToast); timerToast = setTimeout(() => { t.hidden = true; }, 2600); }

mostrar('placar');
