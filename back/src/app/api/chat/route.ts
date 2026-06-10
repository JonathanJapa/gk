import { type NextRequest, NextResponse } from "next/server";
import { appendAudit } from "@/lib/audit";
import { getModel } from "@/lib/models";
import { YODA_PERSONA } from "@/lib/persona";
import { EMPIRE_FORGE_PERSONA } from "@/lib/empireForgePersona";
import { getApiKey } from "@/lib/config";
import {
  readStoredContext,
  writeStoredContext,
  buildCodeContext,
} from "@/lib/groguContext";
import { generateProductReport } from "@/lib/productNarrator";
import { loadMatchingKBs } from "@/lib/kbLoader";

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
  analyze?: boolean;
  projectId?: string;
  productBrief?: string;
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
  phase?: string,
  codeContext?: string,
  productReport?: string,
  productBrief?: string
): Message[] {
  const persona = phase === "techbriefing" ? EMPIRE_FORGE_PERSONA : YODA_PERSONA;
  let systemContent = persona;

  if (phase === "techbriefing" && productBrief?.trim()) {
    systemContent += "\n\n---\n## ProductBrief recebido do ARCHON-01\n\n" + productBrief;

    // KB injection: search ProductBrief + conversation for matching triggers
    const searchText = [productBrief, ...messages.map((m) => m.content)].join(" ");
    const kbContent = loadMatchingKBs(searchText);
    if (kbContent) {
      systemContent += "\n\n---\n## Conhecimento de referência (KB)\n\n" + kbContent;
    }
  }

  if (productReport?.trim()) {
    systemContent +=
      "\n\n---\n## Contexto de produto do projeto\n\n" +
      "O relatório abaixo descreve o que o projeto já faz, em linguagem de produto — " +
      "sem detalhes de implementação. Use esse contexto para entender o estado atual " +
      "do negócio e calibrar suas perguntas, sem deixar o 'como' contaminar " +
      "a investigação.\n\n" +
      productReport;
  }

  const withPersona: Message[] = [
    { role: "system", content: systemContent },
    ...messages,
  ];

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

  const { messages, codeContext, phase, analyze, projectId, productBrief } = body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return NextResponse.json(
      { error: "messages array is required and must not be empty." },
      { status: 400 }
    );
  }

  const model = getModel(phase);

  let productReport: string | undefined;
  if (analyze && projectId) {
    const stored = readStoredContext(projectId);
    if (stored) {
      if (stored.productReportStale || !stored.productReport) {
        const codeCtx = buildCodeContext(stored.files);
        const generated = await generateProductReport(codeCtx, apiKey, model);
        if (generated) {
          writeStoredContext({ ...stored, productReport: generated, productReportStale: false });
          productReport = generated;
        } else {
          productReport = stored.productReport;
        }
      } else {
        productReport = stored.productReport;
      }
    }
  }

  const fullMessages = buildMessages(messages, phase, codeContext, productReport, productBrief);

  const inputSize = JSON.stringify(fullMessages).length;
  const codeContextSize = codeContext?.length ?? 0;

  void appendAudit({ phase, model, inputSize, codeContextSize });

  let upstream: globalThis.Response;
  try {
    upstream = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://archon-01.app",
        "X-Title": "ARCHON-01",
      },
      body: JSON.stringify({
        model,
        messages: fullMessages,
        stream: true,
        max_tokens: 2048,
      }),
      // Propagate client abort to upstream — prevents leaked connections on navigation
      signal: req.signal,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown network error";
    // AbortError is expected when the client disconnects — not an app error
    if (err instanceof Error && err.name === "AbortError") {
      return new Response(null, { status: 499 });
    }
    console.error("[chat] OpenRouter network error:", msg);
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
    let rawError = "";
    try {
      const errJson = (await upstream.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) {
        rawError = errJson.error.message;
        detail = rawError.slice(0, 200);
      }
    } catch {
      /* upstream body unreadable — use default detail */
    }
    console.error(
      `[chat] OpenRouter error ${upstream.status} for model "${model}":`,
      rawError || "(no message)"
    );
    return NextResponse.json(
      {
        error: "Returned an error, the OpenRouter has.",
        hint: detail,
        model,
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
      let closed = false;

      const safeClose = () => {
        if (!closed) {
          closed = true;
          controller.close();
        }
      };

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (line.startsWith(":") || line.trim() === "") continue;
            if (!line.startsWith("data: ")) continue;

            const data = line.slice("data: ".length).trim();

            if (data === "[DONE]") {
              safeClose();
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

        // Flush remaining buffer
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

        safeClose();
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          const closing =
            "\n\n[A disturbance in the Force, there was. The stream has ended unexpectedly.]";
          if (!closed) controller.enqueue(encoder.encode(closing));
        }
        safeClose();
      } finally {
        // Always release the lock to free the upstream TCP connection
        try {
          reader.releaseLock();
        } catch {
          /* already released */
        }
      }
    },

    cancel() {
      // Stream was cancelled by the client — upstream will be aborted via req.signal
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
