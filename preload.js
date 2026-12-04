const { contextBridge, ipcRenderer } = require("electron");
const invoke = channel => (...args) => ipcRenderer.invoke(channel,...args);

contextBridge.exposeInMainWorld("yummiko",{
  version:"2.1.0",
  db:{
    settings:{get:invoke("db:settings:get"),set:invoke("db:settings:set")},
    commands:{list:invoke("db:commands:list"),add:invoke("db:commands:add"),remove:invoke("db:commands:remove")},
    reminders:{list:invoke("db:reminders:list"),add:invoke("db:reminders:add"),markNotified:invoke("db:reminders:mark"),remove:invoke("db:reminders:remove")},
    chat:{newConversation:invoke("db:chat:new"),addMessage:invoke("db:chat:add"),listConversations:invoke("db:chat:list"),getMessages:invoke("db:chat:get"),deleteConversation:invoke("db:chat:delete")},
    memory:{list:invoke("db:memory:list"),remove:invoke("db:memory:remove")}
  },
  ia:{status:invoke("ia:status"),saveKey:invoke("ia:save-key"),setProvider:invoke("ia:set-provider"),setModel:invoke("ia:set-model"),ask:invoke("ia:ask")},
  spotify:{status:invoke("spotify:status"),setClientId:invoke("spotify:set-client"),connect:invoke("spotify:connect"),disconnect:invoke("spotify:disconnect"),command:invoke("spotify:command"),search:invoke("spotify:search")}
});