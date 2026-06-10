---
id: orquestracao-agentes-llm
titulo: Padrões de Orquestração de Agentes LLM
aplica-quando: routing entre agentes, handoff, detecção de especialista, tool-calling
---

# KB: Padrões de Orquestração de Agentes LLM

## Quando esta KB se aplica

Briefings técnicos que envolvam: rotear entre múltiplos agentes, decidir qual agente ou ferramenta lida com uma tarefa, handoff entre agentes, ou detectar quando escalar para um especialista.

---

## Os três padrões de routing

### 1. Instrução na persona (prompting livre)

O agente decide o routing interpretando texto livre no system prompt. Ex.: "quando a questão for sobre pagamentos, responda como especialista em meios de pagamento BR".

**Trade-off real:** frágil em casos de borda. O modelo erra a classificação quando a entrada é ambígua, usa sinônimos ou mistura domínios. Barato de montar, comportamento imprevisível na cauda longa. Adequado para protótipos ou quando os domínios são bem separados e o volume de casos de borda é aceitável.

### 2. Lógica no código (routing determinístico)

Regras explícitas em código (keyword matching, if/else, classificador simples) decidem qual agente ou persona carregar, fora do modelo.

**Trade-off real:** previsível e testável — você sabe exatamente quando o routing dispara e pode escrever testes. Mas é rígido: keyword matching quebra em sinônimos e variações não previstas; exige manutenção ativa das regras à medida que o vocabulário do usuário evolui. Adequado quando os gatilhos são termos técnicos estáveis e bem definidos.

### 3. Tool-calling / function routing (estruturado)

O modelo escolhe a ação via chamada de função estruturada, não via interpretação de texto livre. O sistema define um schema (ex.: `escalar_para_especialista(dominio: string)`) e o modelo retorna JSON validável.

**Trade-off real:** mais confiável que prompting livre para decisões de routing porque a saída é estruturada e validável — você pode tratar o erro de classificação como erro de tipo, não como comportamento emergente. O OpenRouter suporta tool-calling (parâmetro `tools` na API). Custo: exige definir o schema das funções, aumenta latência em ~1 round-trip quando o tool é chamado, e o modelo precisa ter boa aderência a function calling (grok-4.3 tem).

---

## A escolha que se erra com frequência

O dilema real **não é** "routing explícito vs. implícito". É escolher entre os três padrões acima conforme a previsibilidade exigida.

Para detectar "preciso de um especialista", tool-calling é geralmente mais confiável do que pedir ao modelo em prosa — porque a decisão vira uma função validável em vez de interpretação de texto. A diferença fica visível em produção, não em protótipo.

---

## Tabela de decisão rápida

| Critério                        | Instrução na persona | Lógica no código | Tool-calling       |
|---------------------------------|----------------------|------------------|--------------------|
| Previsibilidade                 | Baixa                | Alta             | Alta               |
| Robustez em casos de borda      | Fraca                | Fraca a média    | Boa                |
| Esforço de setup                | Mínimo               | Baixo a médio    | Médio              |
| Testável sem LLM                | Não                  | Sim              | Parcialmente       |
| Manutenção ao crescer           | Cresce com o modelo  | Cresce com regras| Cresce com schema  |
| Quando usar                     | Protótipo, domínios óbvios | Gatilhos estáveis e bem definidos | Routing crítico, múltiplos domínios, produção |
