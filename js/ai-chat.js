// Spark AI Assistant: Hosted Server Proxy, Free-Tier Providers (Gemini, Meta Llama/Groq, OpenRouter, Ollama) + Direct AI Web Links
import { SFX } from './sfx.js';
import { analyzeWordDNA, findWordFamily } from './morphology.js';

const PROVIDERS = {
  local: { name: 'Built-in Offline Tutor (WordNet)', needsKey: false, defaultModel: 'wordnet-52k' },
  server: { name: 'Hosted Cloud Proxy (/api/chat)', needsKey: false, defaultModel: 'server-auto' },
  gemini: { name: 'Google Gemini (Free Tier + News)', needsKey: true, defaultModel: 'gemini-helium' },
  groq: { name: 'Meta Llama via Groq (Free Tier)', needsKey: true, defaultModel: 'llama-3.3-70b-versatile' },
  openrouter: { name: 'OpenRouter (:free models)', needsKey: true, defaultModel: 'meta-llama/llama-3.3-70b-instruct:free' },
  ollama: { name: 'Local Ollama (Free & Offline)', needsKey: false, defaultModel: 'llama3.2' }
};

export function initAIChat(appApi) {
  const panel = document.getElementById('aiDrawer');
  const fab = document.getElementById('aiFab');
  const closeBtn = document.getElementById('aiCloseBtn');
  const settingsBtn = document.getElementById('aiSettingsToggle');
  const settingsBox = document.getElementById('aiSettingsBox');
  const providerSel = document.getElementById('aiProviderSelect');
  const keyInput = document.getElementById('aiApiKeyInput');
  const modelInput = document.getElementById('aiModelInput');
  const webCheck = document.getElementById('aiWebSearchCheck');
  const saveCfgBtn = document.getElementById('aiSaveCfgBtn');
  const msgsBox = document.getElementById('aiMessages');
  const input = document.getElementById('aiChatInput');
  const sendBtn = document.getElementById('aiSendBtn');
  const micBtn = document.getElementById('aiMicBtn');

  const cfg = JSON.parse(localStorage.getItem('lexispark_ai_cfg') || '{"provider":"local","key":"","model":"gemini-helium","webSearch":true}');
  providerSel.value = PROVIDERS[cfg.provider] ? cfg.provider : 'local';
  keyInput.value = cfg.key || '';
  modelInput.value = cfg.model || PROVIDERS[providerSel.value].defaultModel;
  if (webCheck) webCheck.checked = cfg.webSearch !== false;
  const history = [];

  function syncSettingsUI() {
    const p = PROVIDERS[providerSel.value];
    keyInput.parentElement.classList.toggle('hidden', !p.needsKey);
    if (webCheck) webCheck.parentElement.classList.toggle('hidden', providerSel.value !== 'gemini' && providerSel.value !== 'server');
    if (!modelInput.value || Object.values(PROVIDERS).some((x) => x.defaultModel === modelInput.value)) {
      modelInput.value = p.defaultModel;
    }
    document.getElementById('aiProviderBadge').textContent = p.name.split(' (')[0];
  }
  syncSettingsUI();

  providerSel.onchange = () => {
    modelInput.value = PROVIDERS[providerSel.value].defaultModel;
    syncSettingsUI();
  };

  saveCfgBtn.onclick = () => {
    SFX.click();
    cfg.provider = providerSel.value;
    cfg.key = keyInput.value.trim();
    cfg.model = modelInput.value.trim() || PROVIDERS[cfg.provider].defaultModel;
    cfg.webSearch = webCheck ? webCheck.checked : true;
    localStorage.setItem('lexispark_ai_cfg', JSON.stringify(cfg));
    syncSettingsUI();
    settingsBox.classList.add('hidden');
    appendMsg('ai', `Switched to **${PROVIDERS[cfg.provider].name}** (\`${cfg.model}\`). Ask me anything — English speaking, grammar, coding, or live news!`);
  };

  fab.onclick = () => { SFX.click(); panel.classList.toggle('hidden'); };
  closeBtn.onclick = () => { SFX.click(); panel.classList.add('hidden'); };
  settingsBtn.onclick = () => { SFX.click(); settingsBox.classList.toggle('hidden'); };

  // Direct 1-click links to Gemini / ChatGPT / Meta AI (copies active question/word so you can paste immediately)
  document.querySelectorAll('.ai-direct-link').forEach((link) => {
    link.onclick = () => {
      SFX.click();
      const ctx = appApi.getContext();
      const typed = input.value.trim();
      const clipText = typed || `Explain the English word "${ctx.word}" (${ctx.summary}) in simple words with daily speaking examples.`;
      navigator.clipboard?.writeText(clipText).catch(() => {});
    };
  });

  document.querySelectorAll('.ai-ask-context').forEach((btn) => {
    btn.onclick = () => {
      SFX.click();
      panel.classList.remove('hidden');
      const ctx = appApi.getContext();
      sendUserMessage(btn.dataset.prompt.replace('{word}', ctx.word).replace('{tab}', ctx.tab));
    };
  });

  document.querySelectorAll('.ai-quick-prompt').forEach((btn) => {
    btn.onclick = () => {
      const ctx = appApi.getContext();
      sendUserMessage(btn.dataset.prompt.replace('{word}', ctx.word));
    };
  });

  sendBtn.onclick = () => sendUserMessage(input.value);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendUserMessage(input.value); });

  micBtn.onclick = () => {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) return;
    const rec = new Rec();
    rec.lang = 'en-US';
    micBtn.classList.add('mic-listening');
    rec.onresult = (e) => {
      micBtn.classList.remove('mic-listening');
      sendUserMessage(e.results[0][0].transcript);
    };
    rec.onerror = () => micBtn.classList.remove('mic-listening');
    rec.onend = () => micBtn.classList.remove('mic-listening');
    rec.start();
  };

  function appendMsg(role, text, actions = [], sources = []) {
    const div = document.createElement('div');
    div.className = 'animate-in';
    div.style.cssText = role === 'user'
      ? 'align-self:flex-end;max-width:85%;padding:9px 12px;border-radius:12px 12px 2px 12px;background:var(--primary);color:#fff;font-size:13px;line-height:1.45;'
      : 'align-self:flex-start;max-width:92%;padding:10px 12px;border-radius:12px 12px 12px 2px;background:var(--card-2);border:1px solid var(--border);font-size:13px;line-height:1.5;';

    const formatted = text
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`(.+?)`/g, '<code style="background:rgba(99,102,241,0.18);padding:1px 4px;border-radius:4px;">$1</code>')
      .replace(/\n/g, '<br>');

    div.innerHTML = `<div>${formatted}</div>`;
    if (sources.length) {
      const srcRow = document.createElement('div');
      srcRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;font-size:11px;';
      srcRow.innerHTML = sources.slice(0, 3).map((s) =>
        `<a href="${s.uri}" target="_blank" rel="noopener" class="pill" style="font-size:10px;text-decoration:none;color:var(--sky);">🔗 ${s.title || 'Source'}</a>`
      ).join('');
      div.appendChild(srcRow);
    }

    if (role === 'ai') {
      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;align-items:center;';
      const speakBtn = document.createElement('button');
      speakBtn.className = 'pill';
      speakBtn.style.fontSize = '11px';
      speakBtn.textContent = '🔊 Read';
      speakBtn.onclick = () => appApi.speak(text.replace(/[*`[\]]/g, ''), 'en-US');
      bar.appendChild(speakBtn);

      for (const act of actions) {
        const b = document.createElement('button');
        b.className = 'pill';
        b.style.cssText = 'font-size:11px;border-color:var(--primary);color:var(--primary);';
        b.textContent = act.label;
        b.onclick = act.run;
        bar.appendChild(b);
      }
      div.appendChild(bar);
    }
    msgsBox.appendChild(div);
    msgsBox.scrollTop = msgsBox.scrollHeight;
  }

  async function sendUserMessage(raw) {
    const text = (raw || '').trim();
    if (!text) return;
    input.value = '';
    SFX.click();
    appendMsg('user', text);

    const navActions = detectNavIntent(text, appApi);
    const ctx = appApi.getContext();

    if (cfg.provider === 'local' || (!navigator.onLine && cfg.provider !== 'ollama')) {
      const localReply = buildLocalTutorReply(text, ctx, appApi);
      setTimeout(() => {
        SFX.click();
        appendMsg('ai', localReply.text, [...navActions, ...localReply.actions]);
      }, 180);
      return;
    }

    if (PROVIDERS[cfg.provider].needsKey && !cfg.key) {
      settingsBox.classList.remove('hidden');
      appendMsg('ai', `Paste your free-tier API key in **⚙️ AI Settings** above for **${PROVIDERS[cfg.provider].name}** (or use the direct **Gemini / ChatGPT / Meta AI** links at the bottom of the drawer!).`);
      return;
    }

    const typingEl = document.createElement('div');
    typingEl.style.cssText = 'font-size:12px;color:var(--muted);padding:6px;';
    typingEl.textContent = '✨ Thinking...';
    msgsBox.appendChild(typingEl);
    msgsBox.scrollTop = msgsBox.scrollHeight;

    try {
      const res = await callLLM(cfg, text, ctx, history);
      typingEl.remove();
      history.push({ role: 'user', text }, { role: 'assistant', text: res.text });
      if (history.length > 12) history.splice(0, 2);

      const extraActions = extractWordTags(res.text, appApi);
      SFX.click();
      appendMsg('ai', res.text.replace(/\[(OPEN|ARENA|IDIOMS):[^\]]+\]/g, '').trim(), [...navActions, ...extraActions], res.sources || []);
    } catch (err) {
      typingEl.remove();
      SFX.error();
      appendMsg('ai', `Could not reach ${PROVIDERS[cfg.provider].name} (${err.message}). Using offline tutor instead:\n\n` + buildLocalTutorReply(text, ctx, appApi).text, navActions);
    }
  }
}

function detectNavIntent(text, appApi) {
  const low = text.toLowerCase();
  const actions = [];
  const openMatch = low.match(/\b(?:open|lookup|search|show|go to)\s+([a-z]{2,20})\b/);
  if (openMatch) {
    const w = openMatch[1];
    if (w === 'idioms' || w === 'phrases') actions.push({ label: '💬 Open Idioms', run: () => appApi.goTab('idioms') });
    else if (w === 'arena' || w === 'games') actions.push({ label: '🎮 Open Arena', run: () => appApi.goTab('arena') });
    else if (w === 'reader') actions.push({ label: '📖 Open Reader', run: () => appApi.goTab('reader') });
    else if (w === 'vault' || w === 'history') actions.push({ label: '📊 Open Vault', run: () => appApi.goTab('vault') });
    else if (appApi.hasWord(w)) actions.push({ label: `🔍 Open "${w}"`, run: () => { appApi.goTab('pulse'); appApi.openWord(w); } });
  }
  return actions;
}

function extractWordTags(reply, appApi) {
  const actions = [];
  const re = /\[(OPEN|ARENA|IDIOMS):([^\]]+)\]/g;
  let m;
  while ((m = re.exec(reply)) !== null) {
    const kind = m[1], val = m[2].trim().toLowerCase();
    if (kind === 'OPEN') actions.push({ label: `🔍 Lookup "${val}"`, run: () => { appApi.goTab('pulse'); appApi.openWord(val); } });
    if (kind === 'ARENA') actions.push({ label: `🎮 Play "${val}"`, run: () => { appApi.goTab('arena'); appApi.playWord(val); } });
    if (kind === 'IDIOMS') actions.push({ label: `💬 Idioms "${val}"`, run: () => { appApi.goTab('idioms'); } });
  }
  return actions.slice(0, 3);
}

function buildLocalTutorReply(text, ctx, appApi) {
  const w = ctx.word;
  const entry = appApi.getEntry(w);
  const dna = analyzeWordDNA(w, appApi.getLexicon());
  const fam = findWordFamily(w, appApi.getVocab());
  const actions = [];

  if (/family|root|dna|prefix|suffix/i.test(text)) {
    const parts = [dna.prefix ? `Prefix \`${dna.prefix.part}\` (${dna.prefix.meaning})` : null, `Root \`${dna.core.part}\` (${dna.core.meaning})`, dna.suffix ? `Suffix \`${dna.suffix.part}\` (${dna.suffix.meaning})` : null].filter(Boolean).join(' + ');
    return {
      text: `**Word DNA for "${w}":** ${parts}.\n${fam.members.length ? `**Word Family:** ${fam.members.slice(0, 6).join(', ')}` : ''}`,
      actions: [{ label: `🧬 DNA Game for "${w}"`, run: () => { appApi.goTab('arena'); appApi.playWord(w); } }]
    };
  }

  if (entry) {
    const topMeanings = (entry.m || []).slice(0, 2).map((m, i) => `${i + 1}. (${m[0]}) ${m[1]}`).join('\n');
    const syns = (entry.s || []).slice(0, 4).join(', ') || 'none listed';
    actions.push({ label: `🎮 Practice "${w}"`, run: () => { appApi.goTab('arena'); appApi.playWord(w); } });
    return {
      text: `Here is a quick breakdown for **${w}** (Offline WordNet Tutor):\n${topMeanings}\n**Closest words:** ${syns}\n\n💡 *Tip: Tap **⚙️** to connect a free Gemini / Groq key, or tap **Gemini / ChatGPT / Meta AI** below to open them directly with your question copied!*`,
      actions
    };
  }
  return { text: `I'm in **Offline WordNet Tutor** mode. Ask about any word like **${w}**, or configure a free AI provider in **⚙️ AI Settings**!`, actions };
}

async function callLLM(cfg, userText, ctx, history) {
  if (cfg.provider === 'server') {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: userText, history, context: ctx, webSearch: cfg.webSearch !== false })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return { text: data.text, sources: data.sources || [] };
  }

  const sysPrompt = `You are Spark AI, a versatile, helpful AI assistant built inside the LEXISPARK app.
You can answer ANY question the user asks — English speaking practice, grammar correction, vocabulary, coding, science, general advice, or current news — clearly and concisely.
Current app context: tab="${ctx.tab}", active word="${ctx.word}" (${ctx.summary}).
When recommending a specific vocabulary word to open or practice in LexiSpark, optionally include [OPEN:word] or [ARENA:word] at the end.`;

  if (cfg.provider === 'gemini') {
    const contents = [
      ...history.map((h) => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.text }] })),
      { role: 'user', parts: [{ text: userText }] }
    ];
    const body = { systemInstruction: { parts: [{ text: sysPrompt }] }, contents };
    if (cfg.webSearch !== false) body.tools = [{ google_search: {} }];
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.key },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const cand = data?.candidates?.[0];
    const text = cand?.content?.parts?.map((p) => p.text).filter(Boolean).join('') || 'No response received.';
    const sources = (cand?.groundingMetadata?.groundingChunks || []).map((c) => c.web).filter((w) => w && w.uri);
    return { text, sources };
  }

  const endpoints = {
    groq: 'https://api.groq.com/openai/v1/chat/completions',
    openrouter: 'https://openrouter.ai/api/v1/chat/completions',
    ollama: 'http://localhost:11434/v1/chat/completions'
  };
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.key && cfg.provider !== 'ollama') headers['Authorization'] = `Bearer ${cfg.key}`;

  const res = await fetch(endpoints[cfg.provider], {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: cfg.model,
      messages: [
        { role: 'system', content: sysPrompt },
        ...history.map((h) => ({ role: h.role, content: h.text })),
        { role: 'user', content: userText }
      ]
    })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return { text: data?.choices?.[0]?.message?.content || 'No response received.', sources: [] };
}
