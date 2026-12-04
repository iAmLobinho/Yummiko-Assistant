const { safeStorage, shell } = require("electron");
const banco = require("./database");
const spotify = require("./spotify");

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const OPENAI_URL = "https://api.openai.com/v1/responses";
const PROVIDERS = {
  anthropic: {
    label: "Claude (Anthropic)",
    keySetting: "ia_key_anthropic_enc",
    legacyKeySetting: "ia_key_enc",
    modelSetting: "ia_model_anthropic",
    models: [
      { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 — rápido" },
      { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 — equilibrado" },
      { id: "claude-opus-5-5", label: "Claude Opus 5.5 — avançado" }
    ],
    defaultModel: "claude-haiku-5-5"
  },
  openai: {
    label: "OpenAI",
    keySetting: "ia_key_openai_enc",
    modelSetting: "ia_model_openai",
    models: [
      { id: "gpt-6.2-sol", label: "GPT-6.2 Sol — equilibrado" },
      { id: "gpt-6.2-astra", label: "GPT-6.2 Astra — avançado" }
    ],
    defaultModel: "gpt-6.2-sol"
  }
};

function providerConfig(provider) {
  const config = PROVIDERS[provider];
  if (!config) throw new Error("Provedor de IA inválido.");
  return config;
}
function decrypt(value) {
  if (!value) return null;
  try { return safeStorage.decryptString(Buffer.from(value, "base64")); }
  catch { return null; }
}
function getKey(provider) {
  const config = providerConfig(provider);
  return decrypt(banco.settings.get(config.keySetting)) ||
    (config.legacyKeySetting ? decrypt(banco.settings.get(config.legacyKeySetting)) : null);
}
function getProvider() {
  return banco.settings.get("ia_provider") || "anthropic";
}
function getModel(provider) {
  const config = providerConfig(provider);
  const saved = banco.settings.get(config.modelSetting);
  return config.models.some(m => m.id === saved) ? saved : config.defaultModel;
}
function status(provider = getProvider()) {
  const config = providerConfig(provider);
  return {
    provider,
    label: config.label,
    hasKey: !!getKey(provider),
    model: getModel(provider),
    models: config.models,
    providers: Object.fromEntries(Object.keys(PROVIDERS).map(name => [name, {
      label: PROVIDERS[name].label,
      hasKey: !!getKey(name),
      model: getModel(name)
    }]))
  };
}
function saveKey(value, provider = getProvider()) {
  const config = providerConfig(provider);
  const key = String(value || "").trim();
  if (!key) {
    banco.settings.set(config.keySetting, "");
    if (config.legacyKeySetting) banco.settings.set(config.legacyKeySetting, "");
    return true;
  }
  if (key.length < 20) throw new Error("A chave parece inválida. Confira se copiou a chave completa.");
  if (!safeStorage.isEncryptionAvailable()) throw new Error("Criptografia segura indisponível neste computador.");
  banco.settings.set(config.keySetting, safeStorage.encryptString(key).toString("base64"));
  return true;
}
function setProvider(provider) {
  providerConfig(provider);
  banco.settings.set("ia_provider", provider);
  return true;
}
function setModel(model, provider = getProvider()) {
  const config = providerConfig(provider);
  if (!config.models.some(m => m.id === model)) throw new Error("Modelo de IA inválido para esse provedor.");
  banco.settings.set(config.modelSetting, model);
  return true;
}
function systemPrompt() {
  const memories = banco.memory.list().slice(0, 40);
  const memoryText = memories.length ? memories.map(m => `- [${m.id}] ${m.content}`).join("\n") : "(vazia)";
  return `Você é Yummiko, assistente pessoal em português brasileiro. Personalidade amigável, delicada, eficiente e bem-humorada.
Responda naturalmente, de forma concisa, sem excesso de emojis. O usuário pode falar com você por voz.
Use ferramentas quando necessário. Nunca afirme que uma ação foi concluída se a ferramenta falhar.
Para lembretes, se a data/hora estiver ambígua, pergunte antes de criar.
A hora local atual é ${new Date().toLocaleString("pt-BR")}.
Memória persistente conhecida:
${memoryText}`;
}

const TOOLS = [
  { name: "consultar_clima", description: "Consulta clima atual e previsão para uma cidade.", input_schema: { type: "object", properties: { cidade: { type: "string" } }, required: ["cidade"], additionalProperties: false } },
  { name: "criar_lembrete", description: "Cria um lembrete para data e hora local no formato YYYY-MM-DDTHH:mm. A data precisa ser futura.", input_schema: { type: "object", properties: { texto: { type: "string" }, quando: { type: "string" } }, required: ["texto", "quando"], additionalProperties: false } },
  { name: "listar_lembretes", description: "Lista os lembretes salvos.", input_schema: { type: "object", properties: {}, required: [], additionalProperties: false } },
  { name: "calcular", description: "Calcula uma expressão matemática com números, + - * / % e parênteses.", input_schema: { type: "object", properties: { expressao: { type: "string" } }, required: ["expressao"], additionalProperties: false } },
  { name: "pesquisar_na_web", description: "Abre uma pesquisa do Google no navegador padrão.", input_schema: { type: "object", properties: { consulta: { type: "string" } }, required: ["consulta"], additionalProperties: false } },
  { name: "abrir_site", description: "Abre um endereço http ou https no navegador.", input_schema: { type: "object", properties: { url: { type: "string" } }, required: ["url"], additionalProperties: false } },
  { name: "lembrar", description: "Salva uma informação duradoura que o usuário pediu para lembrar.", input_schema: { type: "object", properties: { fato: { type: "string" } }, required: ["fato"], additionalProperties: false } },
  { name: "esquecer", description: "Remove uma memória pelo identificador.", input_schema: { type: "object", properties: { id: { type: "integer" } }, required: ["id"], additionalProperties: false } },
  { name: "spotify_buscar_musica", description: "Procura uma música no Spotify sem iniciar reprodução.", input_schema: { type: "object", properties: { nome: { type: "string" } }, required: ["nome"], additionalProperties: false } },
  { name: "spotify_tocar_musica", description: "Procura e toca a música indicada no Spotify.", input_schema: { type: "object", properties: { nome: { type: "string" } }, required: ["nome"], additionalProperties: false } },
  { name: "spotify_tocar_playlist", description: "Procura e toca uma playlist pelo nome no Spotify.", input_schema: { type: "object", properties: { nome: { type: "string" } }, required: ["nome"], additionalProperties: false } },
  { name: "spotify_controle", description: "Controla reprodução Spotify: play, pause, next, previous ou current.", input_schema: { type: "object", properties: { acao: { type: "string", enum: ["play", "pause", "next", "previous", "current"] } }, required: ["acao"], additionalProperties: false } }
];

async function weather(city) {
  const geo = await fetch("https://geocoding-api.open-meteo.com/v1/search?" + new URLSearchParams({ name: city, count: "1", language: "pt", format: "json" }));
  if (!geo.ok) throw new Error("Serviço de localização indisponível.");
  const place = (await geo.json()).results?.[0];
  if (!place) throw new Error("Cidade não encontrada.");
  const url = "https://api.open-meteo.com/v1/forecast?" + new URLSearchParams({
    latitude: place.latitude, longitude: place.longitude,
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto", forecast_days: "3"
  });
  const r = await fetch(url);
  if (!r.ok) throw new Error("Não foi possível consultar a previsão.");
  const data = await r.json();
  return { cidade: place.name, estado: place.admin1, agora: data.current, previsao: data.daily };
}
function calculate(raw) {
  const exp = String(raw).replace(/,/g, ".").replace(/\s+/g, "");
  if (!/^[0-9.+\-*/()%]+$/.test(exp)) throw new Error("Expressão matemática inválida.");
  const result = Function(`"use strict"; return (${exp});`)();
  if (!Number.isFinite(result)) throw new Error("Resultado inválido.");
  return result;
}
async function runTool(name, args) {
  switch (name) {
    case "consultar_clima": return weather(String(args.cidade || ""));
    case "criar_lembrete": {
      if (new Date(args.quando).getTime() <= Date.now()) throw new Error("A data do lembrete precisa estar no futuro.");
      return banco.reminders.add({ text: args.texto, when: args.quando });
    }
    case "listar_lembretes": return banco.reminders.list().filter(x => !x.notified);
    case "calcular": return { resultado: calculate(args.expressao) };
    case "pesquisar_na_web": {
      const url = "https://www.google.com/search?q=" + encodeURIComponent(String(args.consulta || ""));
      await shell.openExternal(url); return { ok: true };
    }
    case "abrir_site": {
      const u = new URL(String(args.url || ""));
      if (!["http:", "https:"].includes(u.protocol)) throw new Error("Só posso abrir links http e https.");
      await shell.openExternal(u.href); return { ok: true };
    }
    case "lembrar": return banco.memory.add(args.fato);
    case "esquecer": return banco.memory.remove(args.id);
    case "spotify_buscar_musica": return spotify.command("searchTrack", args.nome);
    case "spotify_tocar_musica": return spotify.command("playTrack", args.nome);
    case "spotify_tocar_playlist": return spotify.command("playPlaylist", args.nome);
    case "spotify_controle": return spotify.command(args.acao);
    default: throw new Error("Ferramenta não reconhecida.");
  }
}
function apiError(provider, status, body) {
  if (status === 401) return provider === "openai" ? "A chave da OpenAI é inválida. Confira as configurações." : "A chave da Anthropic é inválida. Confira as configurações.";
  if (status === 403) return "Sua conta ou chave não tem permissão para usar esse modelo ou recurso.";
  if (status === 429) return "A API está temporariamente limitada ou sem crédito disponível. Confira o faturamento e tente novamente.";
  return body?.error?.message || `Erro da API ${provider === "openai" ? "OpenAI" : "Anthropic"} (${status}).`;
}
async function requestJson(url, options, provider) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(60000) }).catch(() => {
    throw new Error(`Não consegui conectar à API ${provider === "openai" ? "OpenAI" : "Anthropic"}. Verifique sua internet.`);
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(apiError(provider, response.status, data));
  return data;
}
function normalizeHistory(history, text) {
  const prior = (Array.isArray(history) ? history : [])
    .filter(m => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string" && m.content.trim())
    .slice(-16).map(m => ({ role: m.role, content: m.content }));
  while (prior.length && prior[0].role !== "user") prior.shift();
  return [...prior, { role: "user", content: text }];
}
async function askAnthropic(key, model, history, text) {
  const messages = normalizeHistory(history, text);
  for (let turn = 0; turn < 5; turn++) {
    const data = await requestJson(ANTHROPIC_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model, max_tokens: 1200, system: systemPrompt(), tools: TOOLS, messages })
    }, "anthropic");
    messages.push({ role: "assistant", content: data.content || [] });
    if (data.stop_reason !== "tool_use") {
      const answer = (data.content || []).filter(b => b.type === "text").map(b => b.text).join("\n").trim();
      return { text: answer || "Prontinho." };
    }
    const results = [];
    for (const block of (data.content || []).filter(b => b.type === "tool_use")) {
      let result;
      try { result = await runTool(block.name, block.input || {}); }
      catch (e) { result = { erro: e.message }; }
      results.push({ type: "tool_result", tool_use_id: block.id, content: JSON.stringify(result) });
    }
    messages.push({ role: "user", content: results });
  }
  return { text: "Não consegui concluir essa solicitação. Pode tentar de outro jeito?" };
}
async function askOpenAI(key, model, history, text) {
  let input = normalizeHistory(history, text);
  const tools = TOOLS.map(t => ({ type: "function", name: t.name, description: t.description, parameters: t.input_schema, strict: false }));
  for (let turn = 0; turn < 5; turn++) {
    const data = await requestJson(OPENAI_URL, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, instructions: systemPrompt(), input, tools, max_output_tokens: 1200 })
    }, "openai");
    const calls = (data.output || []).filter(item => item.type === "function_call");
    if (!calls.length) {
      const answer = data.output_text || (data.output || []).filter(item => item.type === "message")
        .flatMap(item => item.content || []).filter(part => part.type === "output_text").map(part => part.text).join("\n");
      return { text: String(answer || "Prontinho.").trim() };
    }
    input = [...input, ...(data.output || [])];
    for (const call of calls) {
      let result;
      try {
        const args = JSON.parse(call.arguments || "{}");
        result = await runTool(call.name, args);
      } catch (e) { result = { erro: e.message }; }
      input.push({ type: "function_call_output", call_id: call.call_id, output: JSON.stringify(result) });
    }
  }
  return { text: "Não consegui concluir essa solicitação. Pode tentar de outro jeito?" };
}
async function perguntar({ history = [], text, provider = getProvider() } = {}) {
  providerConfig(provider);
  const key = getKey(provider);
  if (!key) throw new Error(`Configure a chave da API ${provider === "openai" ? "OpenAI" : "Anthropic"} nas configurações primeiro.`);
  const userText = String(text || "").trim();
  if (!userText) throw new Error("Digite uma mensagem.");
  const model = getModel(provider);
  if (provider === "openai") return askOpenAI(key, model, history, userText);
  return askAnthropic(key, model, history, userText);
}

module.exports = { status, saveKey, setProvider, setModel, perguntar };
