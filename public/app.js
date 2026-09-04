const chatEl = document.getElementById("chat");
const formEl = document.getElementById("chat-form");
const inputEl = document.getElementById("chat-input");
const sendBtn = document.getElementById("send-btn");
const modelSelect = document.getElementById("model-select");
const clearBtn = document.getElementById("clear-btn");

/** @type {{role: "user" | "assistant", content: string}[]} */
let history = [];

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Renderizado ligero de Markdown: bloques de código, código inline y negritas.
function renderMarkdown(raw) {
  const escaped = escapeHtml(raw);
  const withCodeBlocks = escaped.replace(
    /```(\w*)\n([\s\S]*?)```/g,
    (_match, lang, code) => `<pre><code class="lang-${lang}">${code}</code></pre>`,
  );
  const withInlineCode = withCodeBlocks.replace(/`([^`]+)`/g, "<code>$1</code>");
  const withBold = withInlineCode.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  return withBold;
}

function addMessage(role, content) {
  const wrapper = document.createElement("div");
  wrapper.className = `message message--${role}`;

  const roleLabel = document.createElement("div");
  roleLabel.className = "message__role";
  roleLabel.textContent = role === "user" ? "Vos" : role === "error" ? "Error" : "Asistente";

  const body = document.createElement("div");
  body.className = "message__content";
  body.innerHTML = renderMarkdown(content);

  wrapper.appendChild(roleLabel);
  wrapper.appendChild(body);
  chatEl.appendChild(wrapper);
  chatEl.scrollTop = chatEl.scrollHeight;
  return body;
}

function autoResize() {
  inputEl.style.height = "auto";
  inputEl.style.height = `${Math.min(inputEl.scrollHeight, 160)}px`;
}
inputEl.addEventListener("input", autoResize);

async function sendMessage(text) {
  history.push({ role: "user", content: text });
  addMessage("user", text);

  inputEl.value = "";
  autoResize();
  sendBtn.disabled = true;

  const assistantBody = addMessage("assistant", "");
  assistantBody.innerHTML = '<span class="typing">Generando…</span>';
  let assistantText = "";
  let firstChunk = true;

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history, model: modelSelect.value }),
    });

    if (!response.ok || !response.body) {
      throw new Error(`El servidor respondió con estado ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split("\n\n");
      buffer = events.pop() ?? "";

      for (const rawEvent of events) {
        const lines = rawEvent.split("\n");
        let eventType = "message";
        let dataLine = "";
        for (const line of lines) {
          if (line.startsWith("event:")) eventType = line.slice(6).trim();
          if (line.startsWith("data:")) dataLine += line.slice(5).trim();
        }
        if (!dataLine) continue;
        const payload = JSON.parse(dataLine);

        if (eventType === "delta") {
          if (firstChunk) {
            assistantBody.innerHTML = "";
            firstChunk = false;
          }
          assistantText += payload.text;
          assistantBody.innerHTML = renderMarkdown(assistantText);
          chatEl.scrollTop = chatEl.scrollHeight;
        } else if (eventType === "error") {
          throw new Error(payload.message);
        }
      }
    }

    if (firstChunk) {
      assistantBody.innerHTML = "<em>(sin contenido)</em>";
    }
    history.push({ role: "assistant", content: assistantText });
  } catch (err) {
    assistantBody.parentElement.classList.add("message--error");
    assistantBody.innerHTML = escapeHtml(err.message || "Error de conexión con el servidor.");
    // No se agrega la respuesta fallida al historial; el mensaje del usuario queda
    // para poder reintentar sin perderlo.
  } finally {
    sendBtn.disabled = false;
    inputEl.focus();
  }
}

formEl.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = inputEl.value.trim();
  if (!text) return;
  sendMessage(text);
});

inputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    formEl.requestSubmit();
  }
});

clearBtn.addEventListener("click", () => {
  history = [];
  chatEl.innerHTML = "";
  addMessage(
    "assistant",
    "¡Listo! Empezamos de nuevo. Decime qué querés que genere.",
  );
});
