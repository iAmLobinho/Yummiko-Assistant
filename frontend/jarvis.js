// Modo de escuta contínua. O reconhecimento de voz do navegador pode parar
// sozinho; por isso, reiniciamos com pequeno intervalo enquanto estiver ativo.
(() => {
  const toggle = document.getElementById("jarvisToggle");
  const input = document.getElementById("input");
  const toast = message => {
    const el = document.getElementById("toast");
    el.textContent = message; el.classList.add("show");
    clearTimeout(el._timer); el._timer = setTimeout(()=>el.classList.remove("show"),2600);
  };
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!toggle) return;
  if (!Recognition) {
    toggle.addEventListener("click",()=>toast("Modo Jarvis não suportado. Use Chrome ou Edge."));
    return;
  }
  let active = false, recognition = null, restarting = false;
  const wakeWord = () => "yummiko";
  function createRecognition() {
    const r = new Recognition();
    r.lang = "pt-BR"; r.continuous = false; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = event => {
      const phrase = event.results[0][0].transcript.trim();
      const normalized = phrase.toLocaleLowerCase("pt-BR");
      const wake = wakeWord();
      const index = normalized.indexOf(wake);
      if (index >= 0) {
        const command = phrase.slice(index + wake.length).replace(/^[\s,.:;!?-]+/,"").trim();
        if (command) {
          input.value = command;
          document.getElementById("send").click();
        } else {
          toast("Estou ouvindo. Pode falar seu comando.");
          // Captura a próxima frase como comando após a palavra de ativação.
          setTimeout(() => {
            if (!active) return;
            const once = createRecognition();
            once.onresult = ev => {
              input.value = ev.results[0][0].transcript.trim();
              document.getElementById("send").click();
            };
            once.onend = () => { if (active) scheduleRestart(); };
            try { once.start(); } catch {}
          },250);
        }
      }
    };
    r.onerror = event => {
      if (event.error === "not-allowed") { active=false; toggle.classList.remove("active"); toast("Permita o acesso ao microfone."); }
    };
    r.onend = () => { if (active) scheduleRestart(); };
    return r;
  }
  function scheduleRestart() {
    if (restarting || !active) return;
    restarting = true;
    setTimeout(() => {
      restarting = false;
      if (!active) return;
      recognition = createRecognition();
      try { recognition.start(); } catch {}
    },700);
  }
  toggle.addEventListener("click",()=>{
    active = !active; toggle.classList.toggle("active",active);
    if (active) {
      recognition = createRecognition();
      try { recognition.start(); toast("Modo Jarvis ativado. Diga Yummiko e seu comando."); }
      catch { active=false; toggle.classList.remove("active"); toast("Não consegui iniciar o microfone."); }
    } else {
      try { recognition?.stop(); } catch {}
      toast("Modo Jarvis desativado.");
    }
  });
})();