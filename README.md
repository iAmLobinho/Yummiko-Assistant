# 💜 Yummiko — Assistente Virtual v2

A Yummiko é uma assistente virtual desenvolvida com HTML5, CSS3 e JavaScript, criada para facilitar tarefas do dia a dia por meio de comandos de voz ou texto.

O projeto busca oferecer uma experiência simples, prática e intuitiva, sem necessidade de avatar ou personagem visual.

# 🖥️ Imagens do projeto
<table align="center">
  <tr>
    <td align="center"><img src="https://i.imgur.com/gVVUg9O.png" alt="Menu lateral" height="480"></td>
    <td align="center"><img src="https://i.imgur.com/QWGlQbp.png" alt="Tela inicial" height="480"></td>
  </tr>
  <tr>
    <td align="center"><b>Menu de ferramentas</b></td>
    <td align="center"><b>Tela inicial</b></td>
  </tr>
</table>


# ✨ Funcionalidades

- 🎙️ Reconhecimento de voz: permite interagir com a assistente por comandos falados.
- 🔊 Respostas por voz: transforma as respostas em áudio utilizando síntese de fala do navegador.
- 🌤️ Clima: consulta temperatura, sensação térmica, umidade e previsão do tempo.
- 📅 Agenda e lembretes: permite cadastrar e organizar compromissos.
- 🧮 Calculadora: realiza operações matemáticas por texto ou voz.
- 🔎 Pesquisa na web: facilita pesquisas na internet.
- 💬 Integração com WhatsApp: prepara mensagens para envio pelo WhatsApp.
- ⚙️ Comandos personalizados: permite cadastrar comandos próprios.
- 🎨 Interface responsiva: adaptada para computadores e dispositivos móveis.

# 📱 Compatibilidade

A Yummiko foi desenvolvida para funcionar em navegadores modernos de computadores e celulares., algumas funcionalidades dependem do suporte do navegador:
- O reconhecimento de voz pode variar conforme o navegador e o dispositivo.
- A síntese de voz utiliza as vozes disponíveis no sistema.
- A consulta do clima e a pesquisa na web precisam de conexão com a internet.
- Os lembretes são armazenados localmente e dependem da execução da página para serem verificados.

# 📂 Estrutura do projeto principal
Yummiko-Assistant/
( arquivos backup não inclusvo )
```
Yummiko/
│
├── electron.js
├── preload.js
├── database.js
├── ia.js
├── spotify.js
├── package.json
│
└── frontend/
    ├── index.html
    ├── style.css
    └── script.js
```
# 🔒 Privacidade

As configurações, os comandos personalizados e os lembretes são armazenados localmente no navegador por meio do LocalStorage.

As consultas meteorológicas utilizam um serviço externo. O uso do reconhecimento de voz também depende das permissões e dos recursos oferecidos pelo navegador.

🔮 Melhorias futuras

- Banco de dados com SQL.
- Integração com inteligência artificial.
- Memória de conversas.
- Mais opções de comandos de voz.
- Melhorias na agenda e nas notificações.
- Novas ferramentas de produtividade.
- Sistema de login.
- Integração com outros serviços.

# 🤝 Contribuições

Sugestões, ideias e contribuições são bem-vindas!
Se quiser contribuir:
1. Faça um fork do projeto.
2. Crie uma branch para sua melhoria.
3. Faça suas alterações.
4. Envie um Pull Request explicando o que foi desenvolvido.

### Lembre-se!
- Isso tudo está sendo feito de forma independente, erros, atrasos e alguns hiatos vão ser bastante comuns!

# 💜 Yummiko — Assistente Virtual v3 em fase de testes/beta
- 🖥️ **Aplicativo desktop:** estrutura baseada em Electron.js.
- 💾 **Banco de dados SQLite:** armazenamento local de configurações, comandos personalizados, lembretes, conversas e memórias.
- 🤖 **Integração com IA:** estrutura de integração com provedores OpenAI e Anthropic.
- 🎵 **Spotify:** estrutura de integração com a Spotify Web API.
- 🎙️ **Recursos de voz:** suporte à síntese de voz e reconhecimento de fala.
- 🌤️ **Clima:** estrutura para consulta de informações meteorológicas.
- 💬 **Chat:** organização do sistema de conversas da Yummiko.
- 🧠 **Memória:** armazenamento e gerenciamento de informações salvas.
- ⏰ **Lembretes:** suporte para criação, consulta e gerenciamento de lembretes.
- ⚙️ **Comunicação segura:** integração entre o processo principal do Electron e a interface por meio do preload.
