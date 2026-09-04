import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type Request, type Response } from "express";
import Anthropic from "@anthropic-ai/sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT ?? 3000);
const DEFAULT_MODEL = process.env.DEFAULT_MODEL ?? "claude-sonnet-5";

// Modelos que el cliente puede seleccionar desde la interfaz.
const ALLOWED_MODELS = new Set([
  "claude-opus-5",
  "claude-sonnet-5",
  "claude-haiku-4-5",
]);

const SYSTEM_PROMPT =
  "Eres un asistente de IA integrado en un chat propio. El usuario te pedirá " +
  "cosas que quiere que generes (texto, código, ideas, documentos, scripts, etc.) " +
  "y tu tarea es generarlas directamente en la respuesta, de forma clara y completa. " +
  "Usa Markdown cuando ayude a la legibilidad (bloques de código con el lenguaje indicado, listas, etc.).";

if (!process.env.ANTHROPIC_API_KEY) {
  console.warn(
    "[aviso] ANTHROPIC_API_KEY no está definida. Copia .env.example a .env y agrega tu clave.",
  );
}

const client = new Anthropic();
const app = express();

app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

function isValidHistory(value: unknown): value is ChatMessage[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (m) =>
        m &&
        typeof m === "object" &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.length > 0,
    )
  );
}

app.post("/api/chat", async (req: Request, res: Response) => {
  const { messages, model } = req.body as {
    messages?: unknown;
    model?: unknown;
  };

  if (!isValidHistory(messages)) {
    res.status(400).json({ error: "Se requiere un arreglo 'messages' no vacío con role/content." });
    return;
  }

  const selectedModel =
    typeof model === "string" && ALLOWED_MODELS.has(model) ? model : DEFAULT_MODEL;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const stream = client.messages.stream({
      model: selectedModel,
      max_tokens: 8000,
      system: SYSTEM_PROMPT,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    });

    stream.on("text", (delta) => {
      send("delta", { text: delta });
    });

    const finalMessage = await stream.finalMessage();
    send("done", {
      stopReason: finalMessage.stop_reason,
      usage: finalMessage.usage,
      model: finalMessage.model,
    });
  } catch (error) {
    console.error("Error al llamar a la API de Claude:", error);
    const message =
      error instanceof Anthropic.APIError
        ? `Error de la API (${error.status}): ${error.message}`
        : "Ocurrió un error inesperado al generar la respuesta.";
    send("error", { message });
  } finally {
    res.end();
  }
});

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true, model: DEFAULT_MODEL });
});

app.listen(PORT, () => {
  console.log(`Chatbot IA disponible en http://localhost:${PORT}`);
});
