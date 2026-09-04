# Chatbot IA

Chatbot con **interfaz de chat propia** (sin depender de ChatGPT/Claude.ai): el usuario escribe lo que
quiere que se genere (texto, código, ideas, documentos, scripts, etc.) y el asistente lo genera en la
misma conversación, con streaming en tiempo real.

## Stack

- **Backend:** Node.js + Express (TypeScript), usando el SDK oficial `@anthropic-ai/sdk` para hablar
  con la API de Claude.
- **Frontend:** HTML/CSS/JS puro (sin frameworks), servido como archivos estáticos por el mismo backend.
- **Streaming:** el backend reenvía la respuesta del modelo al navegador vía Server-Sent Events, para
  que el texto aparezca token a token como en un chat real.

## Requisitos

- Node.js 20 o superior.
- Una API key de Anthropic: https://console.anthropic.com/settings/keys

## Puesta en marcha

```bash
npm install
cp .env.example .env
# Editar .env y pegar tu ANTHROPIC_API_KEY
npm run dev
```

Abrí http://localhost:3000 y empezá a chatear.

Para producción:

```bash
npm run build
npm start
```

## Variables de entorno (`.env`)

| Variable            | Descripción                                                                 |
| ------------------- | ---------------------------------------------------------------------------- |
| `ANTHROPIC_API_KEY`  | Clave de la API de Anthropic. Obligatoria.                                   |
| `PORT`               | Puerto del servidor (por defecto `3000`).                                    |
| `DEFAULT_MODEL`      | Modelo usado si el frontend no especifica uno. Por defecto `claude-sonnet-5`. |

## Elegir modelo (costo vs. calidad)

Desde la interfaz se puede elegir el modelo por conversación:

| Modelo             | Cuándo usarlo                                              |
| ------------------- | ------------------------------------------------------------ |
| `claude-haiku-4-5`   | Tareas simples, respuestas rápidas, menor costo.              |
| `claude-sonnet-5`    | Uso general, buen equilibrio entre calidad, velocidad y costo (recomendado por defecto). |
| `claude-opus-5`      | Tareas complejas donde se prioriza la máxima calidad sobre el costo. |

Si querés agregar o quitar modelos disponibles, editá `ALLOWED_MODELS` en `src/server.ts` y las
`<option>` en `public/index.html`.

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
3. El backend llama a `client.messages.stream(...)` de la API de Claude con ese historial y un
   `system prompt` que indica al modelo que debe generar directamente lo que se le pida.
4. La respuesta se transmite en streaming (SSE) y se va renderizando en el chat a medida que llega.

## Próximos pasos posibles

- Persistir conversaciones (por ejemplo en SQLite o Postgres) para tener historial entre sesiones.
- Autenticación de usuarios si se va a exponer públicamente.
- Adjuntar archivos (imágenes, PDFs) usando `type: "image"` / `type: "document"` en los mensajes.
- Desplegar en un servicio gratuito/económico (Render, Railway, Fly.io) para tener el chat online.
