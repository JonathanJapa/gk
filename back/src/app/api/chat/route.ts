import { type NextRequest, NextResponse } from "next/server";
import { appendAudit } from "@/lib/audit";
import { getModel } from "@/lib/models";
import { YODA_PERSONA } from "@/lib/persona";
import { getApiKey } from "@/lib/config";
import { readGroguContext } from "@/lib/groguContext";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const CODE_CONTEXT_MAX_CHARS = 60_000;

interface Message {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatRequestBody {
  messages: Message[];
  codeContext?: string;
  phase?: string;
}

function mentorError(detail: string): NextResponse {
  return NextResponse.json(
    {
      error: "Disturbed, the Force is.",
      hint: "Configure your environment, you must. " + detail,
    },
    { status: 500 }
  );
}

function buildMessages(
  messages: Message[],
  codeContext?: string,
  groguWorkspace?: string
): Message[] {
  // System prompt — Grogu workspace injected here so Yoda "knows" the project
  let systemContent = YODA_PERSONA;
  if (groguWorkspace?.trim()) {
    const workspace =
      groguWorkspace.length > CODE_CONTEXT_MAX_CHARS
        ? groguWorkspace.slice(0, CODE_CONTEXT_MAX_CHARS) + "\n\n[…truncated]"
        : groguWorkspace;
    systemContent +=
      "\n\n---\n## Projeto do desenvolvedor\n\n" +
      "Os arquivos abaixo são o projeto em que o desenvolvedor está trabalhando. " +
      "Conheça a arquitetura, entenda o que está sendo feito, e use esse contexto " +
      "em todas as suas respostas — mesmo quando a pergunta não mencionar o código explicitamente.\n\n" +
      "```\n" + workspace + "\n```";
  }

  const withPersona: Message[] = [
    { role: "system", content: systemContent },
    ...messages,
  ];

  // Manual CodePanel context — appended to the last user message as supplement
  if (!codeContext?.trim()) return withPersona;

  const truncated =
    codeContext.length > CODE_CONTEXT_MAX_CHARS
      ? codeContext.slice(0, CODE_CONTEXT_MAX_CHARS) +
        "\n\n[…truncated — read-only context, do not modify]"
      : codeContext;

  const last = withPersona[withPersona.length - 1];
  if (last.role !== "user") return withPersona;

  return [
    ...withPersona.slice(0, -1),
    {
      ...last,
      content:
        last.content +
        `\n\n---\n**[CONTEXTO ADICIONAL — read-only]**\n\`\`\`\n${truncated}\n\`\`\``,
    },
  ];
}

export async function POST(req: NextRequest): Promise<NextResponse | Response> {
  const apiKey = getApiKey();
  if (!apiKey) {
    return mentorError(
      "OPENROUTER_API_KEY is not set. Add it to .env.local or configure it via the settings panel, you must."
    );
  }

  let body: ChatRequestBody;
  try {
    body = (await req.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { messages, codeContext, phase } = body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return NextResponse.json(
      { error: "messages array is required and must not be empty." },
      { status: 400 }
    );
  }

  const model = getModel(phase);
  const groguCtx = readGroguContext();
  // Inject workspace only on the first turn — the model retains it via conversation history
  const isFirstTurn = messages.length === 1;
  const fullMessages = buildMessages(messages, codeContext, isFirstTurn ? groguCtx?.codeContext : undefined);

  const inputSize = JSON.stringify(fullMessages).length;
  const codeContextSize = codeContext?.length ?? 0;

  // Fire-and-forget — audit must not block the streaming response
  void appendAudit({ phase, model, inputSize, codeContextSize });

  let upstream: globalThis.Response;
  try {
    upstream = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://mestre-yoda.app",
        "X-Title": "Mestre Yoda",
      },
      body: JSON.stringify({
        model,
        messages: fullMessages,
        stream: true,
        max_tokens: 2048,
      }),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown network error";
    return NextResponse.json(
      {
        error: "Reach OpenRouter, I could not.",
        detail: "A network error occurred. Try again, you must.",
        debug: msg,
      },
      { status: 502 }
    );
  }

  if (!upstream.ok) {
    let detail = "Check your OpenRouter account and model availability.";
    try {
      const errJson = (await upstream.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) {
        // Sanitize: don't leak raw upstream errors to clients
        detail = errJson.error.message.slice(0, 200);
      }
    } catch {
      /* upstream body unreadable — use default detail */
    }
    return NextResponse.json(
      {
        error: "Returned an error, the OpenRouter has.",
        hint: detail,
      },
      { status: 502 }
    );
  }

  const upstreamBody = upstream.body;
  if (!upstreamBody) {
    return NextResponse.json(
      { error: "Empty response from upstream." },
      { status: 502 }
    );
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstreamBody.getReader();
      const decoder = new TextDecoder();
      const encoder = new TextEncoder();
      let buffer = "";

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          // Keep the last (potentially incomplete) line in buffer
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            // Skip SSE comments and empty lines
            if (line.startsWith(":") || line.trim() === "") continue;

            if (!line.startsWith("data: ")) continue;

            const data = line.slice("data: ".length).trim();

            if (data === "[DONE]") {
              controller.close();
              return;
            }

            let parsed: { choices?: { delta?: { content?: string } }[] };
            try {
              parsed = JSON.parse(data) as typeof parsed;
            } catch {
              continue;
            }

            const content = parsed?.choices?.[0]?.delta?.content;
            if (content != null && content !== "") {
              controller.enqueue(encoder.encode(content));
            }
          }
        }

        // Flush any remaining buffer content
        if (buffer.startsWith("data: ")) {
          const data = buffer.slice("data: ".length).trim();
          if (data && data !== "[DONE]") {
            try {
              const parsed = JSON.parse(data) as {
                choices?: { delta?: { content?: string } }[];
              };
              const content = parsed?.choices?.[0]?.delta?.content;
              if (content) controller.enqueue(encoder.encode(content));
            } catch {
              /* ignore malformed trailing chunk */
            }
          }
        }

        controller.close();
      } catch {
        const closing =
          "\n\n[A disturbance in the Force, there was. The stream has ended unexpectedly.]";
        controller.enqueue(encoder.encode(closing));
        controller.close();
      } finally {
        reader.releaseLock();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Transfer-Encoding": "chunked",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
