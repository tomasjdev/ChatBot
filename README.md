# Chatbot IA

Chatbot con **interfaz de chat propia** (sin depender de ChatGPT/Claude.ai/Gemini web): el usuario escribe
lo que quiere que se genere (texto, código, ideas, documentos, scripts, etc.) y el asistente lo genera en
la misma conversación, con streaming en tiempo real.

## Stack

- **Backend:** Node.js + Express (TypeScript), usando el SDK oficial `@google/genai` para hablar con la
  API de **Google Gemini** (tiene free tier real, sin tarjeta de crédito).
- **Frontend:** HTML/CSS/JS puro (sin frameworks), servido como archivos estáticos por el mismo backend.
- **Streaming:** el backend reenvía la respuesta del modelo al navegador vía Server-Sent Events, para
  que el texto aparezca token a token como en un chat real.

## Requisitos

- Node.js 20 o superior.
- Una API key gratuita de Google Gemini: https://aistudio.google.com/apikey (login con cuenta de Google,
  sin tarjeta).

## Puesta en marcha

```bash
npm install
cp .env.example .env
# Editar .env y pegar tu GEMINI_API_KEY
npm run dev
```

Abrí http://localhost:3000 y empezá a chatear.

Para producción:

```bash
npm run build
npm start
```

## Variables de entorno (`.env`)

| Variable         | Descripción                                                             |
| ----------------- | -------------------------------------------------------------------------- |
| `GEMINI_API_KEY`  | Clave de la API de Google Gemini. Obligatoria.                             |
| `PORT`            | Puerto del servidor (por defecto `3000`).                                  |
| `DEFAULT_MODEL`   | Modelo usado si el frontend no especifica uno. Por defecto `gemini-2.5-flash`. |

## Elegir modelo (costo vs. calidad)

Desde la interfaz se puede elegir el modelo por conversación:

| Modelo                  | Cuándo usarlo                                                        |
| ------------------------ | ------------------------------------------------------------------------ |
| `gemini-2.5-flash-lite`  | Tareas simples, respuestas rápidas, mayor margen dentro del free tier.   |
| `gemini-2.5-flash`       | Uso general, buen equilibrio entre calidad, velocidad y cuota gratuita (recomendado por defecto). |
| `gemini-2.5-pro`         | Tareas complejas donde se prioriza la máxima calidad (cuota gratuita más ajustada). |

Si querés agregar o quitar modelos disponibles, editá `ALLOWED_MODELS` en `src/server.ts` y las
`<option>` en `public/index.html`.

> **Sobre el free tier de Gemini:** es gratis pero con límites de solicitudes por minuto/día que varían
> según el modelo y pueden cambiar con el tiempo. Si necesitás más volumen, Google ofrece un tier de pago
> (pay-as-you-go) con precios bajos. Revisá los límites vigentes en https://ai.google.dev/gemini-api/docs/rate-limits

## Estructura del proyecto

```
src/
  server.ts        # Servidor Express + endpoint /api/chat con streaming SSE
public/
  index.html        # Interfaz del chat
  style.css         # Estilos (tema oscuro)
  app.js            # Lógica del cliente: historial, envío de mensajes, render de streaming
```

## Cómo funciona el flujo de generación

1. El usuario escribe una petición en el chat ("generame un script en Python que...",
   "escribime un email para...", "dame ideas para...", etc.).
2. El frontend envía todo el historial de la conversación a `POST /api/chat`.
3. El backend llama a `ai.models.generateContentStream(...)` de la API de Gemini con ese historial y una
   `systemInstruction` que indica al modelo que debe generar directamente lo que se le pida.
4. La respuesta se transmite en streaming (SSE) y se va renderizando en el chat a medida que llega.

## Cambiar de proveedor de IA

El único lugar que conoce la API de Gemini es `src/server.ts` (el resto del código — frontend,
formato de mensajes `{role, content}` — es agnóstico al proveedor). Si en el futuro querés volver a
Claude, usar OpenAI, Groq, etc., alcanza con reescribir ese archivo manteniendo el mismo contrato:
recibe `{ messages, model }` y responde eventos SSE `delta` / `done` / `error`.

## Próximos pasos posibles

- Persistir conversaciones (por ejemplo en SQLite o Postgres) para tener historial entre sesiones.
- Autenticación de usuarios si se va a exponer públicamente.
- Adjuntar archivos (imágenes, PDFs) como partes multimodales del contenido.
- Desplegar en un servicio gratuito/económico (Render, Railway, Fly.io) para tener el chat online.
