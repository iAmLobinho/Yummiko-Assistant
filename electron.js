
const {
  app,
  BrowserWindow,
  ipcMain,
  shell,
  dialog
} = require("electron");

const path = require("node:path");

const banco = require("./database");
const ia = require("./ia");
const spotify = require("./spotify");

let mainWindow;

// ==========================================
// 1. CRIAR JANELA PRINCIPAL
// ==========================================

function criarJanela() {
  console.log("[Yummiko] Criando janela principal...");

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 850,
    minWidth: 900,
    minHeight: 620,
    title: "Yummiko",
    backgroundColor: "#100b19",

    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  // Carregar página principal
  mainWindow.loadFile(
    path.join(__dirname, "frontend", "index.html")
  ).catch((erro) => {
    console.error("[Yummiko] Erro ao carregar HTML:", erro);

    dialog.showErrorBox(
      "Erro ao abrir a Yummiko",
      "Não foi possível carregar frontend/index.html.\n\n" +
      erro.message
    );
  });

  // Detectar falhas no carregamento
  mainWindow.webContents.on(
    "did-fail-load",
    (_, code, description) => {
      console.error(
        "[Yummiko] Falha ao carregar página:",
        code,
        description
      );
    }
  );

  // Detectar encerramento do processo visual
  mainWindow.webContents.on(
    "render-process-gone",
    (_, details) => {
      console.error(
        "[Yummiko] Processo visual encerrado:",
        details
      );
    }
  );

  // Abrir links externos no navegador padrão
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (
      url.startsWith("https://") ||
      url.startsWith("http://")
    ) {
      shell.openExternal(url);
    }

    return { action: "deny" };
  });

  // FERRAMENTA TEMPORÁRIA DE DIAGNÓSTICO
  mainWindow.webContents.openDevTools();

  // Limpar referência ao fechar janela
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  console.log("[Yummiko] Janela criada!");
}

// ==========================================
// 2. COMUNICAÇÃO COM SQLITE, IA E SPOTIFY
// ==========================================

const handlers = {

  // CONFIGURAÇÕES
  "db:settings:get": (_, key) =>
    banco.settings.get(key),

  "db:settings:set": (_, key, value) =>
    banco.settings.set(key, value),

  // COMANDOS PERSONALIZADOS
  "db:commands:list": () =>
    banco.commands.list(),

  "db:commands:add": (_, data) =>
    banco.commands.add(data),

  "db:commands:remove": (_, id) =>
    banco.commands.remove(id),

  // LEMBRETES
  "db:reminders:list": () =>
    banco.reminders.list(),

  "db:reminders:add": (_, data) =>
    banco.reminders.add(data),

  "db:reminders:mark": (_, id) =>
    banco.reminders.markNotified(id),

  "db:reminders:remove": (_, id) =>
    banco.reminders.remove(id),

  // CONVERSAS
  "db:chat:new": (_, title) =>
    banco.chat.newConversation(title),

  "db:chat:add": (_, data) =>
    banco.chat.addMessage(data),

  "db:chat:list": () =>
    banco.chat.listConversations(),

  "db:chat:get": (_, id) =>
    banco.chat.getMessages(id),

  "db:chat:delete": (_, id) =>
    banco.chat.deleteConversation(id),

  // MEMÓRIAS
  "db:memory:list": () =>
    banco.memory.list(),

  "db:memory:remove": (_, id) =>
    banco.memory.remove(id),

  // INTELIGÊNCIA ARTIFICIAL
  "ia:status": () =>
    ia.status(),

  "ia:save-key": (_, key, provider) =>
    ia.saveKey(key, provider),

  "ia:set-provider": (_, provider) =>
    ia.setProvider(provider),

  "ia:set-model": (_, model, provider) =>
    ia.setModel(model, provider),

  "ia:ask": (_, payload) =>
    ia.perguntar(payload),

  // SPOTIFY
  "spotify:status": () =>
    spotify.status(),

  "spotify:set-client": (_, id) =>
    spotify.setClientId(id),

  "spotify:connect": () =>
    spotify.connect(),

  "spotify:disconnect": () =>
    spotify.disconnect(),

  "spotify:command": (_, action, query) =>
    spotify.command(action, query),

  "spotify:search": (_, query, type) =>
    spotify.search(query, type)
};

// ==========================================
// 3. INICIALIZAR A APLICAÇÃO
// ==========================================

app.whenReady()
  .then(() => {
    console.log("[Yummiko] Electron iniciado!");

    // Inicializar SQLite
    console.log("[Yummiko] Inicializando banco de dados...");

    banco.iniciar(app.getPath("userData"));

    console.log("[Yummiko] Banco de dados iniciado!");

    // Registrar canais IPC
    for (const [channel, handler] of Object.entries(handlers)) {
      ipcMain.handle(channel, handler);
    }

    console.log("[Yummiko] Comunicação IPC registrada!");

    // Criar janela
    criarJanela();

    // Reabrir janela no macOS
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        criarJanela();
      }
    });
  })
  .catch((erro) => {
    console.error("[Yummiko] ERRO AO INICIAR:", erro);

    dialog.showErrorBox(
      "Erro ao iniciar a Yummiko",
      erro.stack || String(erro)
    );

    app.quit();
  });

// ==========================================
// 4. ENCERRAR A APLICAÇÃO
// ==========================================

app.on("before-quit", () => {
  console.log("[Yummiko] Encerrando aplicação...");

  try {
    banco.fechar();

    console.log("[Yummiko] Banco de dados fechado!");
  } catch (erro) {
    console.error(
      "[Yummiko] Erro ao fechar banco de dados:",
      erro
    );
  }
});

// ==========================================
// 5. COMPORTAMENTO AO FECHAR A JANELA
// ==========================================

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
