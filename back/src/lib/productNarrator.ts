/**
 * Code Narrator — translates raw source code into a product-language report.
 * ARCHON-01 (ProductBrief conductor) consumes this report instead of raw code,
 * staying informed about what already exists without being contaminated by "how".
 */

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

const NARRATOR_PROMPT = `Você é um analista de produto sênior. Receberá o código-fonte de um projeto de software e produzirá um relatório estruturado em LINGUAGEM DE PRODUTO — focado inteiramente no que o sistema faz, não em como foi implementado.

Produza exatamente as cinco seções abaixo. Seja conciso: máximo 700 palavras no total.
NÃO mencione frameworks, bancos de dados, bibliotecas, padrões de código ou detalhes de implementação.
Traduza tudo para linguagem de negócio.

---

## Capacidades Existentes
O que o sistema já consegue fazer, do ponto de vista do usuário ou do negócio? Liste capacidades em verbos de negócio ("recebe pedidos de pagamento", "notifica o usuário por e-mail", "permite múltiplos projetos simultaneamente"). Seja específico com o que existe hoje.

## Entidades e Domínios de Dados
Quais informações o sistema gerencia ou armazena? Quais domínios de dados estão presentes? (relevante para perguntas de LGPD e compliance)

## Regras de Negócio Enforçadas
Quais restrições ou regras de negócio o sistema já impõe? O que ele verifica, valida ou bloqueia?

## Lacunas e Incompletos Visíveis
O que parece incompleto, ausente ou estruturalmente sugerido mas não implementado? (relevante para avaliar viabilidade de novas features)

## Dependências Externas (perspectiva de produto)
De quais serviços ou provedores externos este sistema depende para funcionar? (ex: "processador de pagamentos Stripe", "provedor de e-mail transacional") — sem nomes técnicos de SDKs, apenas o papel de negócio.`;

export async function generateProductReport(
  codeContext: string,
  apiKey: string,
  model: string,
): Promise<string | null> {
  const MAX_CODE_CHARS = 50_000;
  const truncated =
    codeContext.length > MAX_CODE_CHARS
      ? codeContext.slice(0, MAX_CODE_CHARS) + "\n\n[...código truncado para análise]"
      : codeContext;

  let res: Response;
  try {
    res = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://archon-01.app",
        "X-Title": "ARCHON-01 Code Narrator",
      },
      body: JSON.stringify({
        model,
        stream: false,
        max_tokens: 1024,
        messages: [
          { role: "system", content: NARRATOR_PROMPT },
          {
            role: "user",
            content: `Código do projeto:\n\n${truncated}`,
          },
        ],
      }),
    });
  } catch {
    return null;
  }

  if (!res.ok) return null;

  try {
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    return json.choices?.[0]?.message?.content ?? null;
  } catch {
    return null;
  }
}
