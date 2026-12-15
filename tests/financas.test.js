const { test } = require('node:test');
const assert = require('node:assert/strict');
const F = require('../financas');

const base = [
  { id: '1', criadoEm: 1, tipo: 'receita', descricao: 'Salário', categoria: 'Salário', valor: 3000, data: '2026-11-05' },
  { id: '2', criadoEm: 2, tipo: 'despesa', descricao: 'Aluguel', categoria: 'Moradia', valor: 1200, data: '2026-11-08' },
  { id: '3', criadoEm: 3, tipo: 'despesa', descricao: 'Mercado', categoria: 'Alimentação', valor: 0.1, data: '2026-11-10' },
  { id: '4', criadoEm: 4, tipo: 'despesa', descricao: 'Padaria', categoria: 'Alimentação', valor: 0.2, data: '2026-11-11' },
  { id: '5', criadoEm: 5, tipo: 'receita', descricao: 'Freela', categoria: 'Freelance', valor: 500, data: '2026-12-02' },
  { id: '6', criadoEm: 6, tipo: 'despesa', descricao: 'Cinema', categoria: 'Lazer', valor: 60, data: '2026-12-03' },
];

test('resumo do mês soma sem erro de arredondamento', () => {
  assert.deepEqual(F.resumoDoMes(base, '2026-11'), { receitas: 3000, despesas: 1200.3, saldo: 1799.7 });
});

test('saldo acumulado considera todos os meses até o escolhido', () => {
  assert.equal(F.saldoAcumulado(base, '2026-11'), 1799.7);
  assert.equal(F.saldoAcumulado(base, '2026-12'), 2239.7);
  assert.equal(F.saldoAcumulado(base, '2026-10'), 0);
});

test('despesas por categoria vêm ordenadas e com percentual', () => {
  const r = F.despesasPorCategoria(base, '2026-11');
  assert.deepEqual(r.map((x) => x.categoria), ['Moradia', 'Alimentação']);
  assert.equal(r[1].valor, 0.3);
  assert.equal(r[0].percentual, 100);
});

test('histórico cobre 6 meses, inclusive virada de ano', () => {
  assert.deepEqual(F.mesesAnteriores('2026-02', 6), ['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
  const h = F.historico(base, '2026-12', 6);
  assert.equal(h.length, 6);
  assert.equal(h[5].receitas, 500);
});

test('validação aponta cada problema do lançamento', () => {
  assert.deepEqual(F.validarLancamento({ tipo: 'despesa', descricao: 'Ok', valor: 10, data: '2026-12-01', categoria: 'Lazer' }), []);
  const erros = F.validarLancamento({ tipo: 'despesa', descricao: ' ', valor: 0, data: '2026-13-40', categoria: 'Salário' });
  assert.equal(erros.length, 4);
});

test('filtro por mês, tipo e busca, do mais recente para o mais antigo', () => {
  assert.deepEqual(F.filtrar(base, { mes: '2026-11', tipo: 'despesa' }).map((l) => l.id), ['4', '3', '2']);
  assert.deepEqual(F.filtrar(base, { busca: 'alimen' }).map((l) => l.id), ['4', '3']);
});

test('CSV usa ponto e vírgula, vírgula decimal e escapa aspas', () => {
  const csv = F.paraCsv([{ data: '2026-12-01', tipo: 'despesa', descricao: 'Pizza "grande"', categoria: 'Lazer', valor: 59.9 }]);
  assert.equal(csv.split('\n')[1], '2026-12-01;despesa;"Pizza ""grande""";"Lazer";59,90');
});

test('dados de exemplo são válidos e cobrem 6 meses', () => {
  const ex = F.exemplo(new Date(2026, 11, 20));
  assert.ok(ex.length > 40);
  for (const l of ex) assert.deepEqual(F.validarLancamento(l), [], JSON.stringify(l));
  assert.equal(new Set(ex.map((l) => l.data.slice(0, 7))).size, 6);
});

test('valor digitado no formato brasileiro é lido corretamente (#3)', () => {
  assert.equal(F.lerValor('42,90'), 42.9);
  assert.equal(F.lerValor('42.90'), 42.9);
  assert.equal(F.lerValor('1.234,56'), 1234.56);
  assert.equal(F.lerValor('R$ 1.234,56'), 1234.56);
  assert.equal(F.lerValor('1.234.567'), 1234567);
  assert.equal(F.lerValor(' 15 '), 15);
  assert.ok(Number.isNaN(F.lerValor('abc')));
  assert.ok(Number.isNaN(F.lerValor('')));
  assert.ok(Number.isNaN(F.lerValor('-5')));
});

test('CSV neutraliza fórmulas na descrição (#5)', () => {
  const linha = (descricao) => F.paraCsv([{ data: '2026-12-01', tipo: 'despesa', descricao, categoria: 'Lazer', valor: 1 }]).split('\n')[1];
  assert.equal(linha('=HYPERLINK("http://x","y")'), '2026-12-01;despesa;"\'=HYPERLINK(""http://x"",""y"")";"Lazer";1,00');
  for (const perigoso of ['+1', '-1', '@SOMA(A1)', '\tx']) assert.match(linha(perigoso), /;"'/);
  assert.equal(linha('Mercado'), '2026-12-01;despesa;"Mercado";"Lazer";1,00');
});

test('valor tem mínimo de R$ 0,01, máximo de R$ 1 bilhão e 2 casas decimais (#6, #7)', () => {
  const erroDe = (valor) => F.validarLancamento({ tipo: 'despesa', descricao: 'X', valor, data: '2026-12-01', categoria: 'Lazer' });
  assert.deepEqual(erroDe(0.001), ['O valor precisa ser de pelo menos R$ 0,01.']);
  assert.deepEqual(erroDe(NaN), ['O valor precisa ser de pelo menos R$ 0,01.']);
  assert.deepEqual(erroDe(12345678901234), ['O valor máximo é R$ 1.000.000.000,00.']);
  assert.deepEqual(erroDe(10.999), ['Use no máximo 2 casas decimais.']);
  for (const ok of [0.01, 0.1 + 0.2, 42.9, 1_000_000_000]) assert.deepEqual(erroDe(ok), [], String(ok));
});

test('data precisa existir e estar entre 2000 e 2100 (#8)', () => {
  const erroDe = (data) => F.validarLancamento({ tipo: 'despesa', descricao: 'X', valor: 1, data, categoria: 'Lazer' });
  assert.deepEqual(erroDe('0001-01-01'), ['Informe uma data entre 2000 e 2100.']);
  assert.deepEqual(erroDe('9999-12-31'), ['Informe uma data entre 2000 e 2100.']);
  assert.deepEqual(erroDe('2026-02-30'), ['Informe uma data válida.']);
  assert.deepEqual(erroDe(''), ['Informe uma data válida.']);
  assert.deepEqual(erroDe('2028-02-29'), []);
});
