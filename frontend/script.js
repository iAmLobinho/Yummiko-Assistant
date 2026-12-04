const $ = id => document.getElementById(id);
const api = window.yummiko;
const input = $("input"), messagesEl = $("messages"), welcome = $("welcome");
let conversationId = null, history = [], voiceEnabled = true, voices = [], recognition = null, activeIAProvider = "anthropic";
let customCommands = [], reminders = [], sending = false, jarvisActive = false;
let localMusic = [], localMusicIndex = -1;

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(()=>$("toast").classList.remove("show"),2800);
}
function addMessage(text,role) {
  welcome.hidden = true;
  const article = document.createElement("article");
  article.className = `message ${role}`;
  const avatar = document.createElement("div"); avatar.className = "avatar"; avatar.textContent = role==="user" ? "EU" : "✦";
  const content = document.createElement("div"); content.className = "message-content";
  const name = document.createElement("div"); name.className = "message-name"; name.textContent = role==="user" ? "Você" : "Yummiko";
  const body = document.createElement("div"); body.className = "message-text"; body.textContent = text;
  content.append(name,body); article.append(avatar,content); messagesEl.append(article);
  article.scrollIntoView({behavior:"smooth",block:"nearest"});
}
function speak(text) {
  if (!voiceEnabled || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "pt-BR"; utterance.rate = Number($("rate").value); utterance.pitch = Number($("pitch").value);
  const selected = voices.find(v=>v.name===$("voiceSelect").value);
  if (selected) utterance.voice = selected;
  speechSynthesis.speak(utterance);
}
function reply(text) { addMessage(text,"assistant"); speak(text); }
async function ensureConversation() {
  if (!conversationId) conversationId = await api.db.chat.newConversation();
  return conversationId;
}
async function saveMessage(role,content) {
  try { const id = await ensureConversation(); await api.db.chat.addMessage({conversationId:id,role,content}); }
  catch(e) { console.warn("Não foi possível salvar o histórico:",e); }
}
async function send() {
  const text = input.value.trim();
  if (!text || sending) return;
  input.value = ""; input.style.height = "auto";
  addMessage(text,"user"); history.push({role:"user",content:text});
  await saveMessage("user",text);
  sending = true; $("send").disabled = true; $("statusText").textContent = "Yummiko está pensando…";
  try {
    const local = await handleDirectCommand(text);
    if (local !== null) {
      reply(local); history.push({role:"assistant",content:local}); await saveMessage("assistant",local);
    } else {
      const result = await api.ia.ask({history:history.slice(-16,-1),text,provider:activeIAProvider});
      const answer = result.text || "Não consegui formular uma resposta.";
      reply(answer); history.push({role:"assistant",content:answer}); await saveMessage("assistant",answer);
    }
  } catch(e) {
    const msg = e.message || "Ocorreu um erro.";
    reply(msg);
  } finally {
    sending = false; $("send").disabled = false; $("statusText").textContent = "Disponível neste dispositivo";
  }
}
$("send").addEventListener("click",send);
input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send();}});
input.addEventListener("input",()=>{input.style.height="auto";input.style.height=Math.min(input.scrollHeight,150)+"px";});
$("newChat").addEventListener("click",()=>{conversationId=null;history=[];messagesEl.replaceChildren();welcome.hidden=false;input.focus();$("sidebar").classList.remove("open");});
$("menu").addEventListener("click",()=>$("sidebar").classList.toggle("open"));

async function handleDirectCommand(raw) {
  const text = raw.trim(), lower = text.toLocaleLowerCase("pt-BR");
  const custom = customCommands.find(c=>c.trigger.toLocaleLowerCase("pt-BR")===lower);
  if (custom) {
    if (custom.type==="url") { const u=new URL(custom.action); if(!["http:","https:"].includes(u.protocol)) throw Error("URL inválida."); window.open(u.href,"_blank"); return `Abrindo ${u.hostname}.`; }
    if (custom.type==="search") { window.open("https://www.google.com/search?q="+encodeURIComponent(custom.action),"_blank"); return `Pesquisando ${custom.action}.`; }
    return custom.action;
  }
  if (/^(oi|olá|ola|bom dia|boa tarde|boa noite)\b/.test(lower)) {
    const h=new Date().getHours(); return `${h<12?"Bom dia":h<18?"Boa tarde":"Boa noite"}! Que bom falar com você. Como posso ajudar?`;
  }
  if (lower.includes("que horas")) return `Agora são ${new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}.`;
  if (lower.includes("que dia") || lower.includes("data de hoje")) return `Hoje é ${new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}.`;
  const spotifyAction = parseSpotifyCommand(text);
  if (spotifyAction) {
    await spotifyAction.run();
    return spotifyAction.message;
  }
  if (/^(ajuda|comandos disponíveis)$/i.test(text)) return "Posso conversar usando a IA, consultar o clima, criar lembretes, fazer cálculos, pesquisar na web e controlar o Spotify. Experimente dizer: Yummiko, toque minha playlist de estudos.";
  return null;
}
function parseSpotifyCommand(text) {
  const t=text.toLocaleLowerCase("pt-BR").trim();
  let m;
  if ((m=t.match(/(?:toque|toca|reproduza|reproduzir)\s+(?:a\s+)?playlist\s+(.+)/i))) {
    const name=text.slice(m.index).replace(/^(?:toque|toca|reproduza|reproduzir)\s+(?:a\s+)?playlist\s+/i,"").trim();
    return {run:()=>api.spotify.command("playPlaylist",name),message:`Certo! Vou tocar a playlist ${name}.`};
  }
  if ((m=t.match(/(?:toque|toca|reproduza|reproduzir)\s+(?:a\s+música\s+)?(.+)/i))) {
    const name=text.slice(m.index).replace(/^(?:toque|toca|reproduza|reproduzir)\s+(?:a\s+música\s+)?/i,"").trim();
    if (!name || /^(spotify|música)$/i.test(name)) return null;
    return {run:()=>api.spotify.command("playTrack",name),message:`Procurando ${name} no Spotify e iniciando a reprodução.`};
  }
  if (/\b(pausar|pause|pausa|pare|parar)\b/.test(t)) return {run:()=>api.spotify.command("pause"),message:"Pausando a música."};
  if (/\b(continuar|continue|retomar|reproduzir|play)\b/.test(t)) return {run:()=>api.spotify.command("play"),message:"Continuando a reprodução."};
  if (/\b(próxima|proxima|passar|pular|seguinte)\b/.test(t)) return {run:()=>api.spotify.command("next"),message:"Passando para a próxima música."};
  if (/\b(anterior|voltar|música passada|musica passada)\b/.test(t)) return {run:()=>api.spotify.command("previous"),message:"Voltando para a música anterior."};
  if (/\b(abrir|conectar)\s+(o\s+)?spotify\b/.test(t)) return {run:async()=>{$("spotifyModal").classList.add("show");await refreshSpotifyStatus();},message:"Abrindo as configurações do Spotify."};
  return null;
}

function loadVoices() {
  if (!("speechSynthesis" in window)) return;
  voices = speechSynthesis.getVoices();
  const select = $("voiceSelect"), previous = select.value;
  select.replaceChildren();
  const pt = voices.filter(v=>v.lang.toLowerCase().startsWith("pt"));
  (pt.length?pt:voices).forEach(v=>{const o=document.createElement("option");o.value=v.name;o.textContent=`${v.name} — ${v.lang}`;select.append(o);});
  if (previous && [...select.options].some(o=>o.value===previous)) select.value=previous;
}
if ("speechSynthesis" in window) {
  loadVoices(); speechSynthesis.addEventListener("voiceschanged",loadVoices);
}
$("voiceToggle").addEventListener("click",()=>{voiceEnabled=!voiceEnabled;$("voiceToggle").classList.toggle("active",voiceEnabled);api.db.settings.set("voice",voiceEnabled?"on":"off");if(!voiceEnabled)speechSynthesis.cancel();toast(voiceEnabled?"Voz ativada":"Voz desativada");});
$("voiceSettingsOpen").addEventListener("click",()=>{$("voiceModal").classList.add("show");loadVoices();});
$("rate").addEventListener("input",()=>$("rateValue").textContent=Number($("rate").value).toFixed(2)+"×");
$("pitch").addEventListener("input",()=>$("pitchValue").textContent=Number($("pitch").value).toFixed(2));
$("testVoice").addEventListener("click",()=>speak("Olá! Eu sou a Yummiko. Estou pronta para ajudar você."));
$("voiceSelect").addEventListener("change",()=>api.db.settings.set("voice_name",$("voiceSelect").value));
$("rate").addEventListener("change",()=>api.db.settings.set("voice_rate",$("rate").value));
$("pitch").addEventListener("change",()=>api.db.settings.set("voice_pitch",$("pitch").value));

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "pt-BR"; recognition.interimResults = false; recognition.continuous = false; recognition.maxAlternatives = 1;
  recognition.onstart = ()=>$("mic").classList.add("listening");
  recognition.onresult = e=>{input.value=e.results[0][0].transcript;send();};
  recognition.onerror = e=>toast(e.error==="not-allowed"?"Permita o acesso ao microfone.":`Falha no reconhecimento: ${e.error}`);
  recognition.onend = ()=>$("mic").classList.remove("listening");
  $("mic").addEventListener("click",()=>{try{recognition.start();}catch(e){toast("O microfone já está ativo.");}});
} else {
  $("mic").addEventListener("click",()=>toast("Reconhecimento de voz não disponível. Use Chrome ou Edge."));
}

document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",() => $(b.dataset.close).classList.remove("show")));
document.querySelectorAll(".modal-backdrop").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)m.classList.remove("show");}));
document.querySelectorAll("[data-tool]").forEach(b=>b.addEventListener("click",()=>openTool(b.dataset.tool)));
function openTool(name) {
  const labels={weather:["Clima","Temperatura e previsão"],agenda:["Agenda e lembretes","Seus compromissos salvos"],calculator:["Calculadora","Cálculos rápidos"],spotify:["Spotify","Controle sua música"],search:["Pesquisa na web","Abra uma pesquisa no Google"]};
  if(name==="spotify") { $("spotifyModal").classList.add("show"); refreshSpotifyStatus(); return; }
  $("toolTitle").textContent=labels[name][0]; $("toolSubtitle").textContent=labels[name][1];
  document.querySelectorAll("[data-pane]").forEach(p=>p.hidden=p.dataset.pane!==name);
  $("toolsModal").classList.add("show");
  if(name==="agenda") renderReminders();
}
async function loadData() {
  try {
    customCommands=await api.db.commands.list();
    reminders=await api.db.reminders.list();
    voiceEnabled=(await api.db.settings.get("voice"))!=="off";
    $("voiceToggle").classList.toggle("active",voiceEnabled);
    const rate=await api.db.settings.get("voice_rate"),pitch=await api.db.settings.get("voice_pitch");
    if(rate)$("rate").value=rate;if(pitch)$("pitch").value=pitch;
    if(rate)$("rateValue").textContent=Number(rate).toFixed(2)+"×";
    if(pitch)$("pitchValue").textContent=Number(pitch).toFixed(2);
    loadVoices();renderReminders();checkReminders();
  } catch(e) { toast("Não consegui carregar os dados locais: "+e.message); }
}
async function renderReminders() {
  const list=$("reminderList");list.replaceChildren();
  if(!reminders.length){list.textContent="Nenhum lembrete salvo.";return;}
  for(const r of reminders) {
    const row=document.createElement("div");row.className="command-row";
    const info=document.createElement("div");info.textContent=r.text;
    const small=document.createElement("small");small.textContent=new Date(r.when).toLocaleString("pt-BR");info.append(small);
    const del=document.createElement("button");del.className="delete-command";del.textContent="Excluir";
    del.addEventListener("click",async()=>{await api.db.reminders.remove(r.id);reminders=reminders.filter(x=>x.id!==r.id);renderReminders();});
    row.append(info,del);list.append(row);
  }
}
$("addReminder").addEventListener("click",async()=>{
  const text=$("reminderText").value.trim(),when=$("reminderDate").value;
  if(!text||!when){toast("Informe o texto e a data.");return;}
  if(new Date(when).getTime()<=Date.now()){toast("Escolha uma data futura.");return;}
  const item=await api.db.reminders.add({text,when});reminders.push(item);$("reminderText").value="";$("reminderDate").value="";renderReminders();toast("Lembrete salvo!");
  if("Notification" in window && Notification.permission==="default") await Notification.requestPermission();
});
function checkReminders() {
  const now=Date.now();
  reminders.forEach(async r=>{
    if(!r.notified && new Date(r.when).getTime()<=now) {
      r.notified=true;await api.db.reminders.markNotified(r.id);
      if("Notification" in window && Notification.permission==="granted")new Notification("Yummiko — Lembrete",{body:r.text});
      else toast("Lembrete: "+r.text);
      speak("Lembrete: "+r.text);
    }
  });
}
setInterval(checkReminders,15000);
$("getWeather").addEventListener("click",async()=>{
  const city=$("weatherCity").value.trim();if(!city){toast("Digite uma cidade.");return;}
  $("weatherResult").textContent="Consultando…";
  try {
    const geo=await fetch("https://geocoding-api.open-meteo.com/v1/search?"+new URLSearchParams({name:city,count:"1",language:"pt",format:"json"}));
    const place=(await geo.json()).results?.[0];if(!place)throw Error("Cidade não encontrada.");
    const url="https://api.open-meteo.com/v1/forecast?"+new URLSearchParams({latitude:place.latitude,longitude:place.longitude,current:"temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code",daily:"temperature_2m_max,temperature_2m_min,precipitation_probability_max",timezone:"auto",forecast_days:"3"});
    const d=await (await fetch(url)).json(),c=d.current;
    const labels={0:"céu limpo",1:"predominantemente limpo",2:"parcialmente nublado",3:"nublado",45:"neblina",51:"garoa",61:"chuva leve",63:"chuva moderada",65:"chuva forte",80:"pancadas de chuva",95:"trovoadas"};
    const description=labels[c.weather_code]||"condição variável";
    $("weatherResult").textContent=`${place.name}: ${Math.round(c.temperature_2m)}°C, ${description}. Sensação ${Math.round(c.apparent_temperature)}°C.`;
    reply(`Em ${place.name}, agora faz ${Math.round(c.temperature_2m)} graus, com ${description}.`);
  } catch(e) {$("weatherResult").textContent=e.message;}
});
$("calculate").addEventListener("click",()=>{
  try {
    const exp=$("calcExpression").value.replace(/,/g,".").replace(/\s/g,"");
    if(!/^[0-9.+\-*/()%]+$/.test(exp))throw Error("Use números e operadores válidos.");
    const result=Function(`"use strict";return (${exp})`)();
    if(!Number.isFinite(result))throw Error("Resultado inválido.");
    $("calcResult").textContent="Resultado: "+result.toLocaleString("pt-BR");reply("O resultado é "+result.toLocaleString("pt-BR")+".");
  } catch(e) {$("calcResult").textContent=e.message;}
});
$("webSearchButton").addEventListener("click",()=>{
  const q=$("webSearchQuery").value.trim();if(!q){toast("Digite o que deseja pesquisar.");return;}
  window.open("https://www.google.com/search?q="+encodeURIComponent(q),"_blank","noopener,noreferrer");
});
$("customOpen").addEventListener("click",()=>{$("commandsModal").classList.add("show");renderCommands();});
async function renderCommands() {
  const list=$("savedCommands");list.replaceChildren();
  if(!customCommands.length){list.textContent="Nenhum comando cadastrado.";return;}
  customCommands.forEach((c,i)=>{
    const row=document.createElement("div");row.className="command-row";
    const info=document.createElement("div");info.textContent=c.trigger;
    const small=document.createElement("small");small.textContent=c.action;info.append(small);
    const del=document.createElement("button");del.className="delete-command";del.textContent="Excluir";
    del.addEventListener("click",async()=>{await api.db.commands.remove(c.id);customCommands=customCommands.filter(x=>x.id!==c.id);renderCommands();});
    row.append(info,del);list.append(row);
  });
}
$("saveCommand").addEventListener("click",async()=>{
  const trigger=$("trigger").value.trim(),action=$("action").value.trim(),type=$("actionType").value;
  if(!trigger||!action){toast("Preencha todos os campos.");return;}
  try {customCommands.push(await api.db.commands.add({trigger,action,type}));renderCommands();$("trigger").value="";$("action").value="";toast("Comando salvo.");}
  catch(e){toast(e.message);}
});

async function refreshIAStatus(providerOverride) {
  const base = await api.ia.status();
  activeIAProvider = providerOverride || base.provider || "anthropic";
  const s = await api.ia.status(activeIAProvider);
  $("iaProvider").value = activeIAProvider;
  const modelSelect = $("iaModel");
  modelSelect.replaceChildren();
  s.models.forEach(model => {
    const option = document.createElement("option");
    option.value = model.id;
    option.textContent = model.label;
    modelSelect.append(option);
  });
  modelSelect.value = s.model;
  $("iaKey").placeholder = activeIAProvider === "openai" ? "sk-... (OpenAI)" : "sk-ant-... (Anthropic)";
  const anth = s.providers.anthropic;
  const open = s.providers.openai;
  $("iaStatus").textContent = `Claude: ${anth.hasKey ? "configurado" : "sem chave"} · OpenAI: ${open.hasKey ? "configurado" : "sem chave"}. Provedor ativo: ${s.label}.`;
  const memories = await api.db.memory.list();
  const list = $("memoryList"); list.replaceChildren();
  if (!memories.length) { list.textContent = "Ainda não há memórias salvas."; return; }
  memories.forEach(m => {
    const row = document.createElement("div"); row.className = "command-row";
    const info = document.createElement("div"); info.textContent = m.content;
    const del = document.createElement("button"); del.className = "delete-command"; del.textContent = "Excluir";
    del.addEventListener("click", async () => { await api.db.memory.remove(m.id); refreshIAStatus(); });
    row.append(info, del); list.append(row);
  });
}
$("iaOpen").addEventListener("click", async () => { $("iaModal").classList.add("show"); await refreshIAStatus(); });
$("iaProvider").addEventListener("change", async () => {
  try { await refreshIAStatus($("iaProvider").value); }
  catch (e) { toast(e.message); }
});
$("iaSave").addEventListener("click", async () => {
  try {
    const provider = $("iaProvider").value;
    const key = $("iaKey").value.trim();
    if (key) await api.ia.saveKey(key, provider);
    await api.ia.setProvider(provider);
    await api.ia.setModel($("iaModel").value, provider);
    $("iaKey").value = "";
    await refreshIAStatus(provider);
    toast("Configuração da inteligência artificial salva.");
  } catch (e) { toast(e.message); }
});
$("iaClear").addEventListener("click", async () => {
  const provider = $("iaProvider").value;
  if (!confirm(`Remover a chave da ${provider === "openai" ? "OpenAI" : "Anthropic"} deste computador?`)) return;
  try { await api.ia.saveKey("", provider); await refreshIAStatus(provider); toast("Chave removida."); }
  catch (e) { toast(e.message); }
});

async function refreshSpotifyStatus() {
  const s=await api.spotify.status();
  $("spotifyClientId").value="";
  $("spotifyStatus").textContent=s.connected?"Spotify conectado.":s.configured?"Client ID salvo. Conecte sua conta.":"Ainda não configurado.";
}
$("spotifyConnect").addEventListener("click",async()=>{
  try {
    if($("spotifyClientId").value.trim())await api.spotify.setClientId($("spotifyClientId").value.trim());
    await api.spotify.connect();toast("Spotify conectado!");$("spotifyModal").classList.remove("show");
  } catch(e){toast(e.message);}
});
$("spotifyDisconnect").addEventListener("click",async()=>{await api.spotify.disconnect();await refreshSpotifyStatus();toast("Spotify desconectado.");});
async function spotifyAction(action,query) {
  try {
    const result=await api.spotify.command(action,query);
    if(Array.isArray(result))$("spotifyResults").textContent=result.map(x=>`${x.name} — ${x.artists||x.owner}`).join("\n");
    else $("spotifyResults").textContent="Comando enviado ao Spotify.";
    return result;
  } catch(e) {toast(e.message);throw e;}
}
$("spotifySearchTrack").addEventListener("click",async()=>{try{const q=$("spotifyQuery").value.trim();const r=await api.spotify.search(q,"track");$("spotifyResults").textContent=r.map(x=>`${x.name} — ${x.artists}`).join("\n")||"Nenhuma música encontrada."; }catch(e){toast(e.message);}});
$("spotifyPlayTrack").addEventListener("click",async()=>{try{const r=await spotifyAction("playTrack",$("spotifyQuery").value.trim());$("spotifyResults").textContent=`Tocando: ${r.item.name} — ${r.item.artists}`;}catch(_){}});
$("spotifyPlayPlaylist").addEventListener("click",async()=>{try{const r=await spotifyAction("playPlaylist",$("spotifyQuery").value.trim());$("spotifyResults").textContent=`Tocando playlist: ${r.playlist.name}`;}catch(_){}});
$("spotifyPrev").addEventListener("click",()=>spotifyAction("previous"));
$("spotifyPlay").addEventListener("click",()=>spotifyAction("play"));
$("spotifyPause").addEventListener("click",()=>spotifyAction("pause"));
$("spotifyNext").addEventListener("click",()=>spotifyAction("next"));

async function boot() {
  await loadData();
  await refreshIAStatus();
  await refreshSpotifyStatus();
}
boot().catch(e=>toast(e.message));