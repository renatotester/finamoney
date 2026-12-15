// Tela do FinaMoney: estado salvo no localStorage, formulário, lista e gráficos em SVG/HTML puro.
const F = window.Financas;
const CHAVE = 'finamoney-v1';
const $ = (id) => document.getElementById(id);
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nomeMes = (mes, formato = 'short') => new Date(`${mes}-15T12:00:00`).toLocaleDateString('pt-BR', { month: formato, ...(formato === 'long' ? { year: 'numeric' } : {}) }).replace('.', '');

// ---------- Estado ----------
function carregar() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE));
    if (salvo && Array.isArray(salvo.lancamentos)) return salvo;
  } catch { /* dados corrompidos: recomeça com o exemplo */ }
  return { lancamentos: F.exemplo(), exemplo: true };
}
const estado = carregar();
const salvar = () => localStorage.setItem(CHAVE, JSON.stringify(estado));
let mesAtual = hojeIso().slice(0, 7);
let editando = null;

// ---------- Formulário ----------
const form = $('form');
const campoCategoria = $('categoria');
const tipoSelecionado = () => form.querySelector('input[name=tipo]:checked').value;

function preencherCategorias(tipo, selecionada) {
  campoCategoria.innerHTML = F.CATEGORIAS[tipo].map((c) => `<option${c === selecionada ? ' selected' : ''}>${esc(c)}</option>`).join('');
}
form.querySelectorAll('input[name=tipo]').forEach((r) => r.addEventListener('change', () => preencherCategorias(r.value)));

function limparFormulario() {
  editando = null;
  form.reset();
  $('data').value = hojeIso();
  preencherCategorias('despesa');
  $('salvar').textContent = 'Adicionar';
  $('cancelar').hidden = true;
  $('erros').textContent = '';
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const l = {
    tipo: tipoSelecionado(),
    descricao: $('descricao').value.trim(),
    valor: F.lerValor($('valor').value),
    data: $('data').value,
    categoria: campoCategoria.value,
  };
  const erros = F.validarLancamento(l);
  if (erros.length) {
    $('erros').textContent = erros.join(' ');
    return;
  }
  const emEdicao = editando && estado.lancamentos.find((x) => x.id === editando);
  if (emEdicao) {
    Object.assign(emEdicao, l);
  } else {
    estado.lancamentos.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), criadoEm: Date.now(), ...l });
  }
  salvar();
  mesAtual = l.data.slice(0, 7);
  limparFormulario();
  render();
  $('descricao').focus();
});
$('cancelar').addEventListener('click', limparFormulario);

function editar(id) {
  const l = estado.lancamentos.find((x) => x.id === id);
  if (!l) return;
  editando = id;
  form.querySelector(`input[name=tipo][value=${l.tipo}]`).checked = true;
  preencherCategorias(l.tipo, l.categoria);
  $('descricao').value = l.descricao;
  $('valor').value = String(l.valor).replace('.', ',');
  $('data').value = l.data;
  $('salvar').textContent = 'Salvar alteração';
  $('cancelar').hidden = false;
  $('descricao').focus();
}

function excluir(id) {
  const l = estado.lancamentos.find((x) => x.id === id);
  if (!l || !confirm(`Excluir "${l.descricao}" (${brl.format(l.valor)})?`)) return;
  estado.lancamentos = estado.lancamentos.filter((x) => x.id !== id);
  if (editando === id) limparFormulario(); // o item em edição deixou de existir
  salvar();
  render();
}

// ---------- Mês ----------
function mudarMes(delta) {
  const [a, m] = mesAtual.split('-').map(Number);
  const d = new Date(a, m - 1 + delta, 1);
  mesAtual = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  render();
}
$('mes-anterior').addEventListener('click', () => mudarMes(-1));
$('mes-seguinte').addEventListener('click', () => mudarMes(1));
$('mes').addEventListener('change', (e) => { if (e.target.value) { mesAtual = e.target.value; render(); } });
$('busca').addEventListener('input', renderLista);
$('filtro-tipo').addEventListener('change', renderLista);

$('limpar-exemplo').addEventListener('click', () => {
  if (!confirm('Apagar os dados de exemplo e começar do zero?')) return;
  estado.lancamentos = [];
  estado.exemplo = false;
  salvar();
  render();
});

$('exportar').addEventListener('click', () => {
  const lista = F.filtrar(estado.lancamentos, { mes: mesAtual });
  const blob = new Blob(['﻿' + F.paraCsv(lista)], { type: 'text/csv;charset=utf-8' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `finamoney-${mesAtual}.csv` });
  a.click();
  URL.revokeObjectURL(a.href);
});

// ---------- Desenho ----------
function render() {
  $('mes').value = mesAtual;
  $('aviso-exemplo').hidden = !estado.exemplo;

  const r = F.resumoDoMes(estado.lancamentos, mesAtual);
  $('c-receitas').textContent = brl.format(r.receitas);
  $('c-despesas').textContent = brl.format(r.despesas);
  $('c-resultado').textContent = brl.format(r.saldo);
  $('c-resultado').className = r.saldo < 0 ? 'negativo' : '';
  const saldo = F.saldoAcumulado(estado.lancamentos, mesAtual);
  $('c-saldo').textContent = brl.format(saldo);
  $('c-saldo').className = saldo < 0 ? 'negativo' : '';

  renderCategorias();
  renderHistorico();
  renderLista();
}

function renderCategorias() {
  const dados = F.despesasPorCategoria(estado.lancamentos, mesAtual);
  const alvo = $('grafico-categorias');
  if (!dados.length) {
    alvo.innerHTML = '<p class="vazio">Nenhuma despesa neste mês.</p>';
    $('tabela-categorias').innerHTML = '';
    return;
  }
  const max = dados[0].valor;
  alvo.innerHTML = dados.map((d) => `
    <div class="barra-linha" title="${esc(d.categoria)}: ${brl.format(d.valor)} (${String(d.percentual).replace('.', ',')}%)">
      <span class="rotulo">${esc(d.categoria)}</span>
      <span class="trilho"><span class="barra" style="width:${Math.max(2, (d.valor / max) * 100)}%"></span></span>
      <span class="valor">${brl.format(d.valor)} <small>${String(d.percentual).replace('.', ',')}%</small></span>
    </div>`).join('');
  $('tabela-categorias').innerHTML = `<thead><tr><th>Categoria</th><th>Valor</th><th>%</th></tr></thead><tbody>${dados.map((d) =>
    `<tr><td>${esc(d.categoria)}</td><td>${brl.format(d.valor)}</td><td>${String(d.percentual).replace('.', ',')}%</td></tr>`).join('')}</tbody>`;
}

function renderHistorico() {
  const dados = F.historico(estado.lancamentos, mesAtual, 6);
  const svg = $('grafico-historico');
  const largura = Math.max(320, svg.parentElement.clientWidth);
  const altura = 240;
  const m = { topo: 12, dir: 8, base: 28, esq: 64 };
  const w = largura - m.esq - m.dir;
  const h = altura - m.topo - m.base;
  const maior = Math.max(1, ...dados.flatMap((d) => [d.receitas, d.despesas]));
  const passo = 10 ** Math.floor(Math.log10(maior));
  const topoEscala = Math.ceil(maior / passo) * passo;
  const y = (v) => m.topo + h - (v / topoEscala) * h;
  const coluna = w / dados.length;
  const larguraBarra = Math.min(28, coluna * 0.3);
  const marcas = [0, 0.25, 0.5, 0.75, 1].map((f) => f * topoEscala);
  const compacto = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 });

  // Barra com só o topo arredondado (4px), presa à linha de base.
  const barra = (x, valor, classe) => {
    const yv = y(valor);
    const alt = m.topo + h - yv;
    if (alt <= 0) return '';
    const r = Math.min(4, alt, larguraBarra / 2);
    return `<path class="${classe}" d="M${x},${m.topo + h} V${yv + r} Q${x},${yv} ${x + r},${yv} H${x + larguraBarra - r} Q${x + larguraBarra},${yv} ${x + larguraBarra},${yv + r} V${m.topo + h} Z"/>`;
  };

  svg.setAttribute('viewBox', `0 0 ${largura} ${altura}`);
  svg.setAttribute('height', altura);
  svg.innerHTML = `
    ${marcas.map((v) => `<line class="grade-linha" x1="${m.esq}" x2="${largura - m.dir}" y1="${y(v)}" y2="${y(v)}"/>
      <text class="eixo" x="${m.esq - 8}" y="${y(v) + 4}" text-anchor="end">${compacto.format(v)}</text>`).join('')}
    ${dados.map((d, i) => {
      const cx = m.esq + coluna * i + coluna / 2;
      const atual = d.mes === mesAtual;
      return `<g class="grupo${atual ? ' atual' : ''}" data-i="${i}">
        <rect class="alvo" x="${m.esq + coluna * i}" y="${m.topo}" width="${coluna}" height="${h}"/>
        ${barra(cx - larguraBarra - 1, d.receitas, 'receita')}
        ${barra(cx + 1, d.despesas, 'despesa')}
        <text class="eixo${atual ? ' forte' : ''}" x="${cx}" y="${altura - 8}" text-anchor="middle">${nomeMes(d.mes)}</text>
      </g>`;
    }).join('')}
    <line class="base" x1="${m.esq}" x2="${largura - m.dir}" y1="${m.topo + h}" y2="${m.topo + h}"/>`;

  const dica = $('dica');
  svg.querySelectorAll('.grupo').forEach((g) => {
    const d = dados[Number(g.dataset.i)];
    const mostrar = () => {
      dica.innerHTML = `<strong>${nomeMes(d.mes, 'long')}</strong>
        <span><i class="amostra receita"></i>Receitas <b>${brl.format(d.receitas)}</b></span>
        <span><i class="amostra despesa"></i>Despesas <b>${brl.format(d.despesas)}</b></span>
        <span>Resultado <b>${brl.format(d.saldo)}</b></span>`;
      dica.hidden = false;
      const caixa = g.querySelector('.alvo').getBoundingClientRect();
      const pai = svg.parentElement.getBoundingClientRect();
      const esquerda = caixa.left - pai.left + caixa.width / 2 - dica.offsetWidth / 2;
      dica.style.left = `${Math.min(Math.max(0, esquerda), pai.width - dica.offsetWidth)}px`;
      g.classList.add('foco');
    };
    const esconder = () => { dica.hidden = true; g.classList.remove('foco'); };
    g.addEventListener('mouseenter', mostrar);
    g.addEventListener('mouseleave', esconder);
    g.addEventListener('click', () => { mesAtual = d.mes; render(); });
  });

  $('tabela-historico').innerHTML = `<thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Resultado</th></tr></thead><tbody>${dados.map((d) =>
    `<tr><td>${nomeMes(d.mes, 'long')}</td><td>${brl.format(d.receitas)}</td><td>${brl.format(d.despesas)}</td><td>${brl.format(d.saldo)}</td></tr>`).join('')}</tbody>`;
}

function renderLista() {
  const lista = F.filtrar(estado.lancamentos, { mes: mesAtual, tipo: $('filtro-tipo').value, busca: $('busca').value });
  const ul = $('lista');
  if (!lista.length) {
    ul.innerHTML = `<li class="vazio">Nenhum lançamento em ${nomeMes(mesAtual, 'long')}. Use o formulário para adicionar.</li>`;
    return;
  }
  ul.innerHTML = lista.map((l) => `
    <li class="item ${l.tipo}">
      <span class="dia">${l.data.slice(8, 10)}/${l.data.slice(5, 7)}</span>
      <span class="desc"><b>${esc(l.descricao)}</b><small>${esc(l.categoria)}</small></span>
      <span class="quanto">${l.tipo === 'despesa' ? '−' : '+'} ${brl.format(l.valor)}</span>
      <span class="botoes">
        <button type="button" class="icone" data-editar="${esc(l.id)}" aria-label="Editar ${esc(l.descricao)}">✎</button>
        <button type="button" class="icone" data-excluir="${esc(l.id)}" aria-label="Excluir ${esc(l.descricao)}">🗑</button>
      </span>
    </li>`).join('');
  ul.querySelectorAll('[data-editar]').forEach((b) => b.addEventListener('click', () => editar(b.dataset.editar)));
  ul.querySelectorAll('[data-excluir]').forEach((b) => b.addEventListener('click', () => excluir(b.dataset.excluir)));
}

let redimensionar;
window.addEventListener('resize', () => { clearTimeout(redimensionar); redimensionar = setTimeout(renderHistorico, 150); });

limparFormulario();
render();
