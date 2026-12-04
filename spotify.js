const { app, shell, safeStorage } = require("electron");
const http = require("node:http");
const crypto = require("node:crypto");
const { URL } = require("node:url");
const banco = require("./database");

const REDIRECT_URI = "http://127.0.0.1:43821/callback";
const AUTH_URL = "https://accounts.spotify.com/authorize";
const TOKEN_URL = "https://accounts.spotify.com/api/token";
const API = "https://api.spotify.com/v1";
const SCOPES = [
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-currently-playing",
  "playlist-read-private",
  "playlist-read-collaborative",
  "user-library-read"
].join(" ");

let callbackServer = null;
let pendingAuth = null;

function enc(value) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error("Criptografia segura indisponível neste sistema.");
  return safeStorage.encryptString(value).toString("base64");
}
function dec(value) {
  if (!value) return null;
  try { return safeStorage.decryptString(Buffer.from(value,"base64")); } catch { return null; }
}
function getClientId() { return banco.settings.get("spotify_client_id") || ""; }
function getTokens() {
  const access = dec(banco.settings.get("spotify_access_enc"));
  const refresh = dec(banco.settings.get("spotify_refresh_enc"));
  const expires = Number(banco.settings.get("spotify_expires_at") || 0);
  return { access, refresh, expires };
}
function saveTokens(data) {
  if (data.access_token) banco.settings.set("spotify_access_enc",enc(data.access_token));
  if (data.refresh_token) banco.settings.set("spotify_refresh_enc",enc(data.refresh_token));
  if (data.expires_in) banco.settings.set("spotify_expires_at",String(Date.now() + data.expires_in * 1000 - 60000));
}
function status() {
  const t = getTokens();
  return { configured: !!getClientId(), connected: !!t.refresh || (!!t.access && t.expires > Date.now()), redirectUri: REDIRECT_URI };
}
function setClientId(id) {
  const clean = String(id || "").trim();
  if (clean && !/^[a-zA-Z0-9]+$/.test(clean)) throw new Error("Client ID do Spotify inválido.");
  banco.settings.set("spotify_client_id",clean);
  return true;
}
function randomString(bytes=48) { return crypto.randomBytes(bytes).toString("base64url"); }
function sha256(value) { return crypto.createHash("sha256").update(value).digest("base64url"); }

async function tokenRequest(params) {
  const response = await fetch(TOKEN_URL,{
    method:"POST",
    headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams(params)
  });
  const body = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(body.error_description || body.error || "Falha na autenticação do Spotify.");
  return body;
}

async function connect() {
  const clientId = getClientId();
  if (!clientId) throw new Error("Primeiro informe o Client ID do Spotify nas configurações.");
  if (callbackServer) throw new Error("Já existe uma autenticação do Spotify em andamento.");

  const verifier = randomString(64);
  const challenge = sha256(verifier);
  const state = randomString(24);

  return new Promise((resolve,reject) => {
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Tempo de autenticação esgotado. Tente conectar novamente."));
    }, 180000);

    function cleanup() {
      clearTimeout(timeout);
      if (callbackServer) callbackServer.close();
      callbackServer = null;
      pendingAuth = null;
    }

    pendingAuth = { verifier,state,resolve,reject,cleanup,clientId };

    callbackServer = http.createServer(async (req,res) => {
      const url = new URL(req.url,REDIRECT_URI);
      if (url.pathname !== "/callback") {
        res.writeHead(404); res.end("Not found"); return;
      }
      if (url.searchParams.get("state") !== state) {
        res.writeHead(400); res.end("Estado OAuth inválido."); cleanup();
        reject(new Error("Resposta de autenticação inválida.")); return;
      }
      const code = url.searchParams.get("code");
      const error = url.searchParams.get("error");
      if (error || !code) {
        res.writeHead(400,{"Content-Type":"text/plain; charset=utf-8"});
        res.end("Autorização cancelada. Você pode fechar esta janela.");
        cleanup(); reject(new Error("Você não autorizou o Spotify.")); return;
      }
      try {
        const tokens = await tokenRequest({
          client_id:clientId,
          grant_type:"authorization_code",
          code,
          redirect_uri:REDIRECT_URI,
          code_verifier:verifier
        });
        saveTokens(tokens);
        res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});
        res.end("<h2>Spotify conectado à Yummiko!</h2><p>Você já pode fechar esta janela e voltar ao aplicativo.</p>");
        cleanup();
        resolve(status());
      } catch(e) {
        res.writeHead(500,{"Content-Type":"text/plain; charset=utf-8"});
        res.end("Não foi possível concluir a conexão. Volte ao aplicativo.");
        cleanup(); reject(e);
      }
    });

    callbackServer.on("error",(e)=>{cleanup();reject(e);});
    callbackServer.listen(43821,"127.0.0.1",async()=>{
      const auth = new URL(AUTH_URL);
      auth.search = new URLSearchParams({
        response_type:"code",
        client_id:clientId,
        scope:SCOPES,
        redirect_uri:REDIRECT_URI,
        code_challenge_method:"S256",
        code_challenge:challenge,
        state
      }).toString();
      try { await shell.openExternal(auth.toString()); }
      catch(e) { cleanup(); reject(new Error("Não consegui abrir o navegador para autenticar.")); }
    });
  });
}

async function accessToken() {
  const t = getTokens();
  if (t.access && t.expires > Date.now()) return t.access;
  if (!t.refresh) throw new Error("Conecte sua conta Spotify primeiro.");
  const body = await tokenRequest({
    client_id:getClientId(),
    grant_type:"refresh_token",
    refresh_token:t.refresh
  });
  saveTokens(body);
  return body.access_token;
}
async function api(endpoint, options={}) {
  const token = await accessToken();
  const response = await fetch(API + endpoint,{
    ...options,
    headers:{
      Authorization:`Bearer ${token}`,
      "Content-Type":"application/json",
      ...(options.headers || {})
    },
    signal:AbortSignal.timeout(20000)
  });
  if (response.status === 204) return { ok:true };
  const body = await response.json().catch(()=>({}));
  if (!response.ok) {
    if (response.status === 401) throw new Error("A sessão do Spotify expirou. Conecte novamente.");
    if (response.status === 403) throw new Error("O Spotify recusou o controle. Confira se sua conta é Premium e se há um dispositivo ativo.");
    if (response.status === 404) throw new Error("Nenhum dispositivo Spotify ativo foi encontrado. Abra o Spotify em um dispositivo e tente novamente.");
    throw new Error(body.error?.message || `Erro do Spotify (${response.status}).`);
  }
  return body;
}
async function search(query,type="track") {
  const q = String(query || "").trim();
  if (!q) throw new Error("Diga o nome da música ou playlist.");
  const data = await api(`/search?${new URLSearchParams({q,type,limit:"10"})}`);
  const items = data[`${type}s`]?.items || [];
  return items.map(x => ({
    id:x.id,
    name:x.name,
    uri:x.uri,
    url:x.external_urls?.spotify || "",
    artists:(x.artists || []).map(a=>a.name).join(", "),
    owner:x.owner?.display_name || "",
    tracks:x.tracks?.total ?? null
  }));
}
async function playTrack(query) {
  const items = await search(query,"track");
  if (!items.length) throw new Error(`Não encontrei a música ${query}.`);
  await api("/me/player/play",{method:"PUT",body:JSON.stringify({uris:[items[0].uri]})});
  return { ok:true, item:items[0] };
}
async function playPlaylist(query) {
  const items = await search(query,"playlist");
  if (!items.length) throw new Error(`Não encontrei a playlist ${query}.`);
  await api("/me/player/play",{method:"PUT",body:JSON.stringify({context_uri:items[0].uri})});
  return { ok:true, playlist:items[0] };
}
async function command(action, query="") {
  switch(action) {
    case "searchTrack": return search(query,"track");
    case "searchPlaylist": return search(query,"playlist");
    case "playTrack": return playTrack(query);
    case "playPlaylist": return playPlaylist(query);
    case "play": return api("/me/player/play",{method:"PUT"});
    case "pause": return api("/me/player/pause",{method:"PUT"});
    case "next": return api("/me/player/next",{method:"POST"});
    case "previous": return api("/me/player/previous",{method:"POST"});
    case "current": return api("/me/player/currently-playing");
    case "devices": return api("/me/player/devices");
    default: throw new Error("Comando Spotify desconhecido.");
  }
}
async function disconnect() {
  banco.settings.set("spotify_access_enc","");
  banco.settings.set("spotify_refresh_enc","");
  banco.settings.set("spotify_expires_at","0");
  return true;
}

module.exports = { status,setClientId,connect,disconnect,command,search };
