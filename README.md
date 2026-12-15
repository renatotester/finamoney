# FinaMoney

[![Testes unitários](https://github.com/renatotester/finamoney/actions/workflows/testes.yml/badge.svg)](https://github.com/renatotester/finamoney/actions/workflows/testes.yml) · Testado de ponta a ponta pelo projeto [qa-finamoney](https://github.com/renatotester/qa-finamoney)

Controle financeiro pessoal que roda direto no navegador: registre receitas e despesas, veja o resultado do mês, para onde vai o seu dinheiro e a evolução dos últimos 6 meses.

**[▶ Abrir o FinaMoney](https://renatotester.github.io/finamoney/)** (abre com dados de exemplo; um clique e você começa do zero)

![Tela do FinaMoney](docs/tela.png)

## Funcionalidades

- Lançamentos de receita e despesa com categoria, valor e data: adicionar, editar e excluir
- Resumo do mês (receitas, despesas, resultado) e saldo acumulado
- Gráfico de despesas por categoria, com percentual
- Gráfico de receitas × despesas dos últimos 6 meses, com dica ao passar o mouse (clique num mês para abri-lo)
- Busca, filtro por tipo e navegação entre meses
- Exportação para CSV (abre no Excel, com vírgula decimal)
- Dados salvos no próprio navegador (localStorage); nada é enviado para servidor
- Acessível: navegação por teclado, foco visível, rótulos nos campos e tabelas alternativas aos gráficos

## Tecnologia

HTML, CSS e JavaScript puro, sem frameworks nem bibliotecas: os gráficos são desenhados em SVG e HTML.
As regras de negócio ficam em `financas.js` (funções puras), separadas da tela (`app.js`). Os valores são somados em centavos inteiros, para evitar erros de arredondamento como `0,1 + 0,2`.

## Testes

```bash
npm test   # 8 testes da lógica financeira com node:test
```
