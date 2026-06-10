---
id: persistencia-json-nodejs
titulo: Persistência em Arquivo JSON no Stack Node.js
aplica-quando: arquivo json como persistência, dados.json, subscriptions.json, historico.json, append-only em arquivo, AT que promete "persiste automaticamente"
---

# KB: Persistência em Arquivo JSON no Stack Node.js

## Quando esta KB se aplica

Briefings técnicos onde a persistência proposta é arquivo JSON (`dados.json`, `subscriptions.json`, `historico.json`, log append-only em arquivo) — explícito ou assumido como default. Especialmente quando há: múltiplos processos/requisições escrevendo, crescimento contínuo do arquivo, ou uma AT que promete que algo "persiste", "salva", "registra" automaticamente.

---

## A pergunta que precede a escolha

Antes de aceitar JSON, responda DUAS coisas (se não souber, é risco a registrar):

1. **Concorrência**: mais de um processo ou requisição escreve no mesmo arquivo ao mesmo tempo?
2. **Crescimento**: o arquivo cresce a cada uso, sem teto? Quanto em 3, 6, 12 meses?

---

## Quando JSON SERVE (não complique)

- Dado de configuração: lido muito, escrito raramente, por um só processo.
- Volume pequeno e estável (cabe na memória sem dor; centenas a poucos milhares de registros).
- Single-process garantido (sem PM2 cluster, sem serverless concorrente, sem múltiplos workers).
- Protótipo/piloto onde perder o arquivo não é catastrófico.

Nestes casos, JSON é a escolha certa de baixo esforço. Não troque por banco só por hábito.

---

## Quando JSON COMEÇA A DOER (os thresholds)

- **Escrita concorrente**: dois processos escrevendo = race condition. O último `write` sobrescreve o do outro; dados somem silenciosamente. PM2 em cluster, serverless, ou múltiplos workers JÁ é concorrência. Isto não é "vai escalar depois" — quebra na segunda escrita simultânea.
- **Escrita não-atômica**: `fs.writeFile` no meio de um crash deixa o arquivo truncado/corrompido — perde tudo, não só a última escrita. Quanto maior o arquivo, maior a janela de corrupção.
- **Crescimento sem teto**: append-only de eventos/logs vira arquivo que não cabe na memória para parse. ~180k registros/ano já torna o `JSON.parse` do arquivo inteiro lento e custoso. Ler tudo para escrever um registro é O(n) que piora.
- **Busca/filtro**: filtrar JSON exige carregar tudo e iterar. Funciona em centenas; sofre em dezenas de milhares.

---

## O que fazer quando dói — em ordem de esforço

### 1. Escrita atômica (resolve corrupção, esforço mínimo)
Escrever em arquivo temporário e renomear (`rename` é atômico no mesmo filesystem). Não resolve concorrência, mas elimina truncação.

```ts
import { writeFileSync, renameSync } from "fs";
const tmp = `${path}.tmp`;
writeFileSync(tmp, JSON.stringify(data, null, 2));
renameSync(tmp, path); // atômico
```

### 2. Lock de arquivo (resolve concorrência simples, esforço baixo)
Biblioteca de lock (ex. `proper-lockfile`) serializa as escritas. Serve para concorrência baixa; vira gargalo sob carga alta.

### 3. SQLite (resolve concorrência + atomicidade + busca, esforço médio, zero servidor)
Arquivo único como JSON, mas com transações ACID, escrita concorrente segura, e query. Driver puro-JS (`better-sqlite3` ou `@libsql/client`) mantém deploy simples. É o salto natural quando JSON dói mas você não quer servidor de banco. Para a maioria dos casos "JSON deixou de servir", SQLite é a resposta.

### 4. Banco servido (Postgres/etc., esforço alto)
Só quando há volume real, múltiplas máquinas, ou necessidade de concorrência alta sustentada.

---

## Tabela de decisão rápida

| Critério                     | JSON puro     | JSON + atômico | JSON + lock  | SQLite        | Postgres       |
|------------------------------|---------------|----------------|--------------|---------------|----------------|
| Concorrência segura          | Não           | Não            | Parcial      | Sim           | Sim            |
| Corrupção por crash          | Risco alto    | Eliminado      | Eliminado    | Eliminado     | Eliminado      |
| Crescimento ilimitado        | Não           | Não            | Não          | Sim           | Sim            |
| Busca/filtro eficiente       | Não           | Não            | Não          | Sim           | Sim            |
| Esforço de setup             | Mínimo        | Mínimo         | Baixo        | Médio         | Alto           |
| Servidor necessário          | Não           | Não            | Não          | Não           | Sim            |
| Quando usar                  | Config, protótipo, single-process, volume estável | Mesmos + crash-safety | Concorrência baixa, volume estável | Concorrência ou crescimento sem teto | Multi-machine, alta carga |

---

## Recomendação padrão para o stack

Se o projeto é single-process, volume pequeno e estável → JSON com escrita atômica.
Assim que houver concorrência (PM2 cluster, serverless, multi-worker) OU crescimento sem teto → SQLite, antes de prometer qualquer AT de persistência.
Não pule de JSON direto para Postgres por medo; SQLite cobre a maioria dos saltos com esforço médio e zero servidor.

---

## Como usar isto num TechBrief

Quando a persistência for JSON e houver concorrência ou crescimento, NÃO prometa "persiste automaticamente" sem nomear o mecanismo. Diga o threshold ("JSON serve para o volume inicial; a partir de concorrência entre processos, migra para SQLite") e registre a migração como decisão consciente, não como risco vago.
