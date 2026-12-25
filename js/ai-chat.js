// Spark AI Assistant: Hosted Server Proxy, Free-Tier Providers (Gemini, Meta Llama/Groq, OpenRouter, Ollama) + Direct AI Web Links
import { SFX } from './sfx.js';
import { analyzeWordDNA, findWordFamily, resolveClickableWord } from './morphology.js';

const PROVIDERS = {
  local: { name: 'Built-in Offline Tutor (60k+)', needsKey: false, defaultModel: 'wiktionary-60k', keyUrl: '' },
  server: { name: 'Hosted Cloud Proxy (/api/chat)', needsKey: false, defaultModel: 'server-auto', keyUrl: '' },
  gemini: { name: 'Google Gemini (Free Tier + News)', needsKey: true, defaultModel: 'gemini-helium', keyUrl: 'https://aistudio.google.com/apikey' },
  groq: { name: 'Groq Cloud (Free Tier)', needsKey: true, defaultModel: 'openai/gpt-oss-120b', keyUrl: 'https://console.groq.com/keys' },
  openrouter: { name: 'OpenRouter (:free models)', needsKey: true, defaultModel: 'meta-llama/llama-3.3-70b-instruct:free', keyUrl: 'https://openrouter.ai/keys' },
  ollama: { name: 'Local Ollama (Free & Offline)', needsKey: false, defaultModel: 'llama3.2', keyUrl: '' }
};

function sanitizeModelForProvider(provider, model) {
  const m = (model || '').trim();
  const def = PROVIDERS[provider]?.defaultModel || '';
  if (!m) return def;
  const low = m.toLowerCase();
  if (provider === 'groq' && (low.includes('gemini') || low.includes('wordnet') || low.includes('wiktionary') || low === 'server-auto')) return def;
  if (provider === 'gemini' && (low.includes('llama') || low.includes('wordnet') || low.includes('wiktionary') || low === 'server-auto')) return def;
  if (provider === 'openrouter' && (low.includes('wordnet') || low.includes('wiktionary') || low === 'server-auto')) return def;
  return m;
}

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
  cfg.provider = providerSel.value;
  cfg.model = sanitizeModelForProvider(cfg.provider, cfg.model);
  keyInput.value = cfg.key || '';
  modelInput.value = cfg.model;
  if (webCheck) webCheck.checked = cfg.webSearch !== false;
  const history = [];

  function syncSettingsUI() {
    const p = PROVIDERS[providerSel.value];
    keyInput.parentElement.classList.toggle('hidden', !p.needsKey);
    const keyLink = document.getElementById('aiFreeKeyLink');
    if (keyLink && p.keyUrl) {
      keyLink.href = p.keyUrl;
      keyLink.textContent = providerSel.value === 'groq' ? '🔑 Groq Key' : providerSel.value === 'openrouter' ? '🔑 OpenRouter' : '🔑 Gemini Key';
    }
    if (webCheck) webCheck.parentElement.classList.toggle('hidden', providerSel.value !== 'gemini' && providerSel.value !== 'server');
    modelInput.value = sanitizeModelForProvider(providerSel.value, modelInput.value);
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
    cfg.model = sanitizeModelForProvider(cfg.provider, modelInput.value);
    cfg.webSearch = webCheck ? webCheck.checked : true;
    modelInput.value = cfg.model;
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
      const t0 = performance.now();
      const res = await callLLM(cfg, text, ctx, history);
      const secs = ((performance.now() - t0) / 1000).toFixed(1);
      typingEl.remove();
      history.push({ role: 'user', text }, { role: 'assistant', text: res.text });
      if (history.length > 12) history.splice(0, 2);

      const extraActions = extractWordTags(res.text, appApi);
      SFX.click();
      const suffix = res.modelUsed ? `\n⚡ \`${res.modelUsed} · ${secs}s\`` : `\n⚡ \`${secs}s\``;
      appendMsg('ai', res.text.replace(/\[(OPEN|ARENA|IDIOMS):[^\]]+\]/g, '').trim() + suffix, [...navActions, ...extraActions], res.sources || []);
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
  const lex = appApi.getLexicon() || {};
  const raw = (text || '').trim();
  const clean = raw.toLowerCase().replace(/[?!.,;:"'()]+/g, ' ').replace(/\s+/g, ' ').trim();
  const actions = [];

  // 1. Conversational greetings & quick help (checked before word lookup!)
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|yo|hola)\b/.test(clean) && clean.split(' ').length <= 4) {
    return {
      text: `Hey! I'm **Spark AI** in **Offline Tutor** mode. Type any word or phrasal verb (like \`go\`, \`come\`, \`look up\`, \`prototype\`) and I'll explain it, give examples, or break down its **Word DNA**!`,
      actions: [{ label: `🎮 Open Arena`, run: () => appApi.goTab('arena') }]
    };
  }
  if (/\b(how are you|how's it going|how r u|how do you do)\b/.test(clean)) {
    return {
      text: `I'm doing great, thanks for asking! Ready to help you learn English offline. Try typing any word like \`go\`, \`come\`, \`resilient\`, or ask \`meaning of look up\`!`,
      actions: []
    };
  }
  if (/\b(thank you|thanks|thx)\b/.test(clean)) {
    return { text: `You're welcome! Happy learning — ask me about any word anytime.`, actions: [] };
  }
  if (/^(who are you|what can you do|help)$/.test(clean)) {
    return {
      text: `I'm your **Offline Spark Tutor** powered by **60,791 Wiktionary + WordNet entries**.\n• Type any word (e.g. \`go\`, \`come\`, \`prototype\`) for ranked meanings & examples\n• Ask \`DNA of resilient\` or \`family of author\`\n• Ask \`synonyms of happy\` or \`examples of prompt\`\n• For open chat or live news, tap **⚙️** to add a free Gemini/Groq key, or use the **Gemini / ChatGPT / Meta AI** links below!`,
      actions: []
    };
  }

  // 2. Extract the EXACT word/phrase the user asked about (never silently fall back to ctx.word!)
  let target = null;
  let implicitCtx = /\b(it|this|this word|current word|its)\b/.test(clean) || /^(explain simple|4 examples|dna|word family|synonyms|antonyms|examples|more examples)$/.test(clean);

  const exactResolved = resolveClickableWord(clean, lex);
  if (exactResolved && lex[exactResolved]) {
    target = exactResolved;
  }

  if (!target) {
    const patterns = [
      /(?:meaning|definition|define|explain|describe|dna|root|roots|origin|etymology|synonyms?|antonyms?|opposites?|family|examples?|sentences?|forms?|uses?|usage|about|lookup|open|play|practice)\s+(?:of|for|with|the word|word)?\s*['"]?([a-z][a-z '\-]{0,30})['"]?$/,
      /^what (?:is|does)\s+(?:the word\s+)?['"]?([a-z][a-z '\-]{0,30})['"]?\s+(?:mean|meaning)/,
      /^use\s+['"]?([a-z][a-z '\-]{0,30})['"]?\s+in\s+a\s+sentence/
    ];
    for (const rx of patterns) {
      const m = clean.match(rx);
      if (m && m[1]) {
        const cand = m[1].trim();
        const r = resolveClickableWord(cand, lex);
        if (r && lex[r]) { target = r; break; }
        // Try first word if trailing filler word remained
        const firstTok = cand.split(' ')[0];
        const r1 = resolveClickableWord(firstTok, lex);
        if (r1 && lex[r1]) { target = r1; break; }
        // Remember user asked for this unknown word explicitly
        if (cand.split(' ').length === 1 && cand.length >= 2) {
          return {
            text: `I couldn't find **“${cand}”** in the offline dictionary. Double-check the spelling or tap **Gemini / ChatGPT / Meta AI** below with your question copied!`,
            actions: []
          };
        }
      }
    }
  }

  // Fallback token scan for short queries (ignoring common question stop words)
  if (!target && !implicitCtx) {
    const stop = new Set(['what','is','are','the','mean','means','meaning','tell','me','about','give','please','word','can','you','how','why','who','when','where','does','do','did','of','for','to','in','on','at','with','and','or','a','an','simple','english','check','my','grammar','very','speaking','daily','sentences','examples','explain','this','that','it','some','any','more','make','use']);
    const toks = clean.split(' ').filter((t) => t.length >= 2 && !stop.has(t));
    if (toks.length === 1) {
      const r = resolveClickableWord(toks[0], lex);
      if (r && lex[r]) target = r;
      else {
        return {
          text: `I couldn't find **“${toks[0]}”** in the offline dictionary. Check the spelling or tap **Gemini / ChatGPT / Meta AI** below!`,
          actions: []
        };
      }
    } else if (toks.length >= 2) {
      // Try 2-word phrasal first (e.g. "look up")
      const pair = resolveClickableWord(`${toks[0]} ${toks[1]}`, lex);
      if (pair && lex[pair]) target = pair;
    }
  }

  const w = target || (implicitCtx ? ctx.word : null);
  const entry = w ? (lex[w] || appApi.getEntry(w)) : null;

  if (!w || !entry) {
    return {
      text: `In **Offline Tutor** mode I can look up any of **60,791+ English words & phrasals**. Try typing a word directly (like \`go\`, \`come\`, \`look up\`, \`prototype\`), or tap **Gemini / ChatGPT / Meta AI** below for open conversation!`,
      actions: []
    };
  }

  const dna = analyzeWordDNA(w, lex);
  const fam = findWordFamily(w, appApi.getVocab());
  actions.push({ label: `🔍 Open "${w}"`, run: () => { appApi.goTab('pulse'); appApi.openWord(w); } });
  actions.push({ label: `🎮 Play "${w}"`, run: () => { appApi.goTab('arena'); appApi.playWord(w); } });

  if (/family|root|dna|prefix|suffix|origin|etymology/.test(clean)) {
    const parts = [
      dna.prefix ? `Prefix \`${dna.prefix.part}\` (${dna.prefix.meaning})` : null,
      `Root \`${dna.core.part}\` (${dna.core.meaning})`,
      dna.suffix ? `Suffix \`${dna.suffix.part}\` (${dna.suffix.meaning})` : null
    ].filter(Boolean).join(' + ');
    const etymLine = entry.e ? `\n**Origin:** ${entry.e}` : '';
    const famLine = fam.members.length ? `\n**Word Family:** ${fam.members.slice(0, 6).join(', ')}` : '';
    return {
      text: `**Word DNA for “${w}”:** ${parts}.${etymLine}${famLine}`,
      actions
    };
  }

  if (/synonym|closest|similar/.test(clean)) {
    const syns = (entry.s || []).join(', ') || 'none listed offline';
    return { text: `**Synonyms for “${w}”:** ${syns}`, actions };
  }
  if (/antonym|opposite/.test(clean)) {
    const ants = (entry.a || []).join(', ') || 'no single strict antonym listed offline';
    return { text: `**Antonyms for “${w}”:** ${ants}`, actions };
  }

  if (/example|sentence/.test(clean)) {
    const exs = [];
    for (const m of (entry.m || [])) {
      for (const ex of (m[2] || [])) {
        if (!exs.includes(ex)) exs.push(`• “${ex}”`);
        if (exs.length >= 4) break;
      }
      if (exs.length >= 4) break;
    }
    return {
      text: exs.length
        ? `**Verified examples for “${w}”:**\n${exs.join('\n')}`
        : `No verified example sentence is stored for **“${w}”** yet. Tap **Gemini / ChatGPT / Meta AI** below for custom sentences!`,
      actions
    };
  }

  const topMeanings = (entry.m || []).slice(0, 3).map((m, i) => {
    const tag = m[3]?.length ? ` [${m[3].join(', ')}]` : '';
    const ex = m[2]?.[0] ? `\n   “${m[2][0]}”` : '';
    return `${i + 1}. **(${m[0]}${tag})** ${m[1]}${ex}`;
  }).join('\n');
  const syns = (entry.s || []).slice(0, 4).join(', ') || 'none listed';
  const ants = (entry.a || []).slice(0, 3).join(', ');
  return {
    text: `**${w}** (${(entry.p || []).join(' · ')})\n${topMeanings}\n**Closest:** ${syns}${ants ? ` · **Opposite:** ${ants}` : ''}`,
    actions
  };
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

  const sysPrompt = `You are Spark AI inside LEXISPARK. Answer ANY question (English speaking, grammar, vocabulary, coding, general advice, news) clearly and concisely (keep replies focused and under 140 words unless asked for detail). Context: tab="${ctx.tab}", word="${ctx.word}" (${ctx.summary}). Optionally append [OPEN:word] or [ARENA:word] when helpful.`;

  if (cfg.provider === 'gemini') {
    const contents = [
      ...history.map((h) => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.text }] })),
      { role: 'user', parts: [{ text: userText }] }
    ];
    // Smart-gate Google Search grounding so normal chat/vocab replies stay blazing fast!
    const needsLiveWeb = cfg.webSearch !== false && /\b(news|today|latest|current|weather|score|price|2025|2026|now|recent|live|who won|stock|headline|yesterday|tomorrow)\b/i.test(userText);
    const tryModels = [...new Set([sanitizeModelForProvider('gemini', cfg.model), 'gemini-helium', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'])];
    let lastErr = 'Unknown error';
    for (const modelId of tryModels) {
      for (const useSearch of (needsLiveWeb ? [true, false] : [false])) {
        const body = {
          systemInstruction: { parts: [{ text: sysPrompt }] },
          contents,
          generationConfig: { maxOutputTokens: 420 }
        };
        if (useSearch) body.tools = [{ google_search: {} }];
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.key },
          body: JSON.stringify(body)
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          const cand = data?.candidates?.[0];
          const text = cand?.content?.parts?.map((p) => p.text).filter(Boolean).join('') || 'No response received.';
          const sources = (cand?.groundingMetadata?.groundingChunks || []).map((c) => c.web).filter((w) => w && w.uri);
          return { text, sources, modelUsed: useSearch ? `${modelId}+web` : modelId };
        }
        lastErr = data?.error?.message || `HTTP ${res.status}`;
        if (res.status === 401 || res.status === 403 || /api key/i.test(lastErr)) throw new Error(lastErr);
      }
    }
    throw new Error(lastErr);
  }

  const endpoints = {
    groq: 'https://api.groq.com/openai/v1/chat/completions',
    openrouter: 'https://openrouter.ai/api/v1/chat/completions',
    ollama: 'http://localhost:11434/v1/chat/completions'
  };
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.key && cfg.provider !== 'ollama') headers['Authorization'] = `Bearer ${cfg.key}`;
  if (cfg.provider === 'openrouter') {
    headers['HTTP-Referer'] = location.origin;
    headers['X-Title'] = 'LexiSpark';
  }

  const messages = [
    { role: 'system', content: sysPrompt },
    ...history.map((h) => ({ role: h.role, content: h.text })),
    { role: 'user', content: userText }
  ];

  const primaryModel = sanitizeModelForProvider(cfg.provider, cfg.model);
  let fallbacks = cfg.provider === 'groq'
    ? [...new Set([primaryModel, 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'])]
    : [primaryModel];

  let lastErr = 'Unknown error';
  for (const modelId of fallbacks) {
    const res = await fetch(endpoints[cfg.provider], {
      method: 'POST',
      headers,
      body: JSON.stringify({ model: modelId, messages })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      return { text: data?.choices?.[0]?.message?.content || 'No response received.', sources: [], modelUsed: modelId };
    }
    lastErr = data?.error?.message || `HTTP ${res.status}`;
    if (res.status === 401 || res.status === 403) throw new Error(lastErr);
  }
  // Auto-discover active Groq chat model if preset list returns 404
  if (cfg.provider === 'groq') {
    try {
      const mRes = await fetch('https://api.groq.com/openai/v1/models', { headers });
      const mData = await mRes.json().catch(() => ({}));
      const liveChat = (mData?.data || []).map((m) => m.id).filter((id) =>
        id && !/whisper|guard|orpheus|tts|embed|audio/i.test(id)
      );
      if (liveChat.length) {
        const res = await fetch(endpoints.groq, {
          method: 'POST',
          headers,
          body: JSON.stringify({ model: liveChat[0], messages })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          return { text: data?.choices?.[0]?.message?.content || 'No response received.', sources: [], modelUsed: liveChat[0] };
        }
        lastErr = data?.error?.message || `HTTP ${res.status}`;
      }
    } catch {}
  }
  throw new Error(lastErr);
}
