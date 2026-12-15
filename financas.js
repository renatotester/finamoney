// Regras de negócio do FinaMoney (funções puras, sem tela).
// Funciona no navegador (window.Financas) e no Node (require), onde é testado.
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Financas = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  const CATEGORIAS = {
    receita: ['Salário', 'Freelance', 'Investimentos', 'Vendas', 'Outros'],
    despesa: ['Moradia', 'Alimentação', 'Transporte', 'Saúde', 'Educação', 'Lazer', 'Assinaturas', 'Outros'],
  };

  const VALOR_MIN = 0.01;
  const VALOR_MAX = 1_000_000_000; // acima disso a soma em centavos perderia precisão
  const ANO_MIN = 2000;
  const ANO_MAX = 2100;
  // Centavos inteiros evitam erro de arredondamento (0,1 + 0,2).
  const paraCentavos = (valor) => Math.round(Number(valor) * 100);
  const mesDe = (data) => data.slice(0, 7); // "2026-12-15" -> "2026-12"

  // Lê o valor como o brasileiro digita: "42,90", "42.90", "1.234,56", "R$ 1.234,56".
  // Devolve NaN quando não é um número.
  function lerValor(entrada) {
    if (typeof entrada === 'number') return entrada;
    let t = String(entrada ?? '').replace(/R\$|\s/g, '');
    if (!t) return NaN;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); // vírgula é o decimal; pontos são milhar
    else if ((t.match(/\./g) || []).length > 1) t = t.replace(/\./g, ''); // "1.234.567" = milhar
    return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
  }

  function validarLancamento(l) {
    const erros = [];
    if (!['receita', 'despesa'].includes(l.tipo)) erros.push('Escolha receita ou despesa.');
    if (!l.descricao || !String(l.descricao).trim()) erros.push('Escreva uma descrição.');
    const v = Number(l.valor);
    if (!Number.isFinite(v) || v < VALOR_MIN) erros.push('O valor precisa ser de pelo menos R$ 0,01.');
    else if (v > VALOR_MAX) erros.push('O valor máximo é R$ 1.000.000.000,00.');
    else if (Math.abs(v * 100 - Math.round(v * 100)) > 1e-6) erros.push('Use no máximo 2 casas decimais.');
    const d = new Date(`${l.data}T12:00:00`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(l.data || '') || Number.isNaN(d.getTime()) || d.getDate() !== Number(l.data.slice(8, 10))) erros.push('Informe uma data válida.');
    else if (d.getFullYear() < ANO_MIN || d.getFullYear() > ANO_MAX) erros.push(`Informe uma data entre ${ANO_MIN} e ${ANO_MAX}.`);
    if (l.tipo && CATEGORIAS[l.tipo] && !CATEGORIAS[l.tipo].includes(l.categoria)) erros.push('Escolha uma categoria.');
    return erros;
  }

  function resumoDoMes(lancamentos, mes) {
    let receitas = 0;
    let despesas = 0;
    for (const l of lancamentos) {
      if (mesDe(l.data) !== mes) continue;
      if (l.tipo === 'receita') receitas += paraCentavos(l.valor);
      else despesas += paraCentavos(l.valor);
    }
    return { receitas: receitas / 100, despesas: despesas / 100, saldo: (receitas - despesas) / 100 };
  }

  // Saldo acumulado de tudo até o fim do mês (inclusive).
  function saldoAcumulado(lancamentos, mes) {
    let total = 0;
    for (const l of lancamentos) {
      if (mesDe(l.data) > mes) continue;
      total += l.tipo === 'receita' ? paraCentavos(l.valor) : -paraCentavos(l.valor);
    }
    return total / 100;
  }

  function despesasPorCategoria(lancamentos, mes) {
    const mapa = new Map();
    for (const l of lancamentos) {
      if (l.tipo !== 'despesa' || mesDe(l.data) !== mes) continue;
      mapa.set(l.categoria, (mapa.get(l.categoria) || 0) + paraCentavos(l.valor));
    }
    const total = [...mapa.values()].reduce((a, b) => a + b, 0);
    return [...mapa.entries()]
      .map(([categoria, c]) => ({ categoria, valor: c / 100, percentual: total ? Math.round((c / total) * 1000) / 10 : 0 }))
      .sort((a, b) => b.valor - a.valor);
  }

  function mesesAnteriores(mes, quantidade) {
    const [ano, m] = mes.split('-').map(Number);
    const lista = [];
    for (let i = quantidade - 1; i >= 0; i--) {
      const d = new Date(ano, m - 1 - i, 1);
      lista.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return lista;
  }

  function historico(lancamentos, mes, quantidade = 6) {
    return mesesAnteriores(mes, quantidade).map((m) => ({ mes: m, ...resumoDoMes(lancamentos, m) }));
  }

  function filtrar(lancamentos, { mes, tipo = 'todos', busca = '' } = {}) {
    const termo = busca.trim().toLowerCase();
    return lancamentos
      .filter((l) => (!mes || mesDe(l.data) === mes) && (tipo === 'todos' || l.tipo === tipo) &&
        (!termo || l.descricao.toLowerCase().includes(termo) || l.categoria.toLowerCase().includes(termo)))
      .sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm - a.criadoEm);
  }

  function paraCsv(lancamentos) {
    // Célula que começa com = + - @ (ou tab/quebra de linha) vira fórmula no Excel: prefixar com ' (OWASP CSV Injection).
    const seguro = (t) => (/^[=+\-@\t\r]/.test(String(t)) ? `'${t}` : String(t));
    const aspas = (t) => `"${seguro(t).replace(/"/g, '""')}"`;
    const linhas = lancamentos.map((l) =>
      [l.data, l.tipo, aspas(l.descricao), aspas(l.categoria), Number(l.valor).toFixed(2).replace('.', ',')].join(';'));
    return ['data;tipo;descricao;categoria;valor', ...linhas].join('\n');
  }

  function exemplo(hoje = new Date()) {
    const lista = [];
    const fixos = [
      ['receita', 'Salário', 'Salário', 4800, 5],
      ['despesa', 'Aluguel', 'Moradia', 1500, 8],
      ['despesa', 'Conta de luz', 'Moradia', 180, 12],
      ['despesa', 'Supermercado', 'Alimentação', 720, 10],
      ['despesa', 'Transporte por aplicativo', 'Transporte', 260, 15],
      ['despesa', 'Academia', 'Saúde', 120, 6],
      ['despesa', 'Curso online', 'Educação', 89.9, 3],
      ['despesa', 'Streaming e música', 'Assinaturas', 55.8, 2],
      ['despesa', 'Cinema e restaurante', 'Lazer', 210, 20],
    ];
    for (let i = 5; i >= 0; i--) {
      const base = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
      const ultimoDia = i === 0 ? hoje.getDate() : 28;
      const variacao = 1 + ((i * 37) % 9 - 4) / 40; // varia de mês para mês, mas sempre igual
      for (const [tipo, descricao, categoria, valor, dia] of fixos) {
        if (dia > ultimoDia) continue;
        const v = tipo === 'despesa' && !['Moradia', 'Educação', 'Assinaturas'].includes(categoria) ? valor * variacao : valor;
        lista.push({ tipo, descricao, categoria, valor: Math.round(v * 100) / 100, data: `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}` });
      }
      if (i % 2 === 0 && ultimoDia >= 18) {
        lista.push({ tipo: 'receita', descricao: 'Projeto freelance', categoria: 'Freelance', valor: 950, data: `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-18` });
      }
    }
    return lista.map((l, i) => ({ id: `ex-${i}`, criadoEm: i, ...l }));
  }

  return { CATEGORIAS, lerValor, validarLancamento, resumoDoMes, saldoAcumulado, despesasPorCategoria, historico, mesesAnteriores, filtrar, paraCsv, exemplo };
});
