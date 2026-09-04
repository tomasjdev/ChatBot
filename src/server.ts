import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type Request, type Response } from "express";
import { GoogleGenAI, ApiError } from "@google/genai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT ?? 3000);
const DEFAULT_MODEL = process.env.DEFAULT_MODEL ?? "gemini-2.5-flash";

// Modelos que el cliente puede seleccionar desde la interfaz.
const ALLOWED_MODELS = new Set([
  "gemini-2.5-pro",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
]);

const SYSTEM_PROMPT =
  "Eres un asistente de IA integrado en un chat propio. El usuario te pedirá " +
  "cosas que quiere que generes (texto, código, ideas, documentos, scripts, etc.) " +
  "y tu tarea es generarlas directamente en la respuesta, de forma clara y completa. " +
  "Usa Markdown cuando ayude a la legibilidad (bloques de código con el lenguaje indicado, listas, etc.).";

// El SDK de Gemini a veces entrega error.message como JSON (a veces doblemente
// anidado): { error: { message: "...", code, status } }. Esta función intenta
// extraer solo el texto legible para mostrarlo en el chat.
function extractGeminiErrorMessage(raw: string): string {
  let text = raw;
  for (let i = 0; i < 4; i++) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return text; // no es JSON: este es el mensaje legible final
    }
    if (parsed && typeof parsed === "object") {
      const obj = parsed as Record<string, unknown>;
      const inner = "error" in obj ? obj.error : obj;
      if (inner && typeof inner === "object" && "message" in (inner as Record<string, unknown>)) {
        const msg = (inner as Record<string, unknown>).message;
        if (typeof msg === "string") {
          text = msg;
          continue;
        }
      }
    }
    return text;
  }
  return text;
}

if (!process.env.GEMINI_API_KEY) {
  console.warn(
    "[aviso] GEMINI_API_KEY no está definida. Copia .env.example a .env y agrega tu clave (gratis en https://aistudio.google.com/apikey).",
  );
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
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
    // Gemini usa el rol "model" para el asistente en vez de "assistant".
    const contents = messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const stream = await ai.models.generateContentStream({
      model: selectedModel,
      contents,
      config: { systemInstruction: SYSTEM_PROMPT },
    });

    let finishReason: string | undefined;
    for await (const chunk of stream) {
      if (chunk.text) send("delta", { text: chunk.text });
      finishReason = chunk.candidates?.[0]?.finishReason;
    }
    send("done", { stopReason: finishReason, model: selectedModel });
  } catch (error) {
    console.error("Error al llamar a la API de Gemini:", error);
    const message =
      error instanceof ApiError
        ? `Error de la API (${error.status}): ${extractGeminiErrorMessage(error.message)}`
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
