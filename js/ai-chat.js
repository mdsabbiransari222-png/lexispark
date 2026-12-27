// Luma AI — Gemini-Style Accessible Workspace with Recent Chats, Connection Diagnostics,
// Browser-Ready Providers (Groq, Gemini, OpenRouter, Ollama), Server Proxy (FreeAI / Custom),
// and Standalone Offline Tutor (60k+ Wiktionary & WordNet).
import { SFX } from './sfx.js';
import { analyzeWordDNA, findWordFamily, resolveClickableWord } from './morphology.js';

const PROVIDERS = {
  local: { name: 'Built-in Offline Tutor', needsKey: false, needsBaseUrl: false, defaultModel: 'wiktionary-60k', defaultBaseUrl: '', keyUrl: '', browserCors: true },
  groq: { name: 'Groq Cloud', needsKey: true, needsBaseUrl: false, defaultModel: 'openai/gpt-oss-120b', defaultBaseUrl: 'https://api.groq.com/openai/v1', keyUrl: 'https://console.groq.com/keys', browserCors: true },
  gemini: { name: 'Google Gemini', needsKey: true, needsBaseUrl: false, defaultModel: 'gemini-helium', defaultBaseUrl: '', keyUrl: 'https://aistudio.google.com/apikey', browserCors: true },
  openrouter: { name: 'OpenRouter', needsKey: true, needsBaseUrl: false, defaultModel: 'meta-llama/llama-3.3-70b-instruct:free', defaultBaseUrl: 'https://openrouter.ai/api/v1', keyUrl: 'https://openrouter.ai/keys', browserCors: true },
  ollama: { name: 'Local Ollama', needsKey: false, needsBaseUrl: false, defaultModel: 'llama3.2', defaultBaseUrl: 'http://localhost:11434/v1', keyUrl: '', browserCors: true },
  freeai: { name: 'FreeAI (Proxy Only)', needsKey: true, needsBaseUrl: true, defaultModel: 'auto/coding:free', defaultBaseUrl: 'https://www.freeai.com/api/v1', keyUrl: 'https://www.freeai.com/settings/api', browserCors: false },
  custom: { name: 'Custom Agent', needsKey: true, needsBaseUrl: true, defaultModel: 'auto', defaultBaseUrl: '', keyUrl: '', browserCors: true },
  server: { name: 'Cloud Proxy (/api/chat)', needsKey: false, needsBaseUrl: false, defaultModel: 'server-auto', defaultBaseUrl: '', keyUrl: '', browserCors: true }
};

const CFG_KEY = 'lexispark_ai_cfg';
const CHATS_KEY = 'lexispark_luma_chats_v1';

function sanitizeModelForProvider(provider, model) {
  const m = (model || '').trim();
  const def = PROVIDERS[provider]?.defaultModel || '';
  if (!m) return def;
  const low = m.toLowerCase();
  if (provider === 'groq' && (low.includes('gemini') || low.includes('wordnet') || low.includes('wiktionary') || low === 'server-auto' || low === 'auto/coding:free')) return def;
  if (provider === 'gemini' && (low.includes('llama') || low.includes('gpt-oss') || low.includes('wordnet') || low.includes('wiktionary') || low === 'server-auto' || low === 'auto/coding:free')) return def;
  if (provider === 'openrouter' && (low.includes('wordnet') || low.includes('wiktionary') || low === 'server-auto' || low === 'auto/coding:free')) return def;
  if (provider === 'freeai' && (low.includes('wordnet') || low.includes('wiktionary') || low === 'server-auto')) return def;
  return m;
}

function makeChatId() {
  return `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function createWelcomeText() {
  return `👋 Hi! I'm **Luma AI**, your full-screen English & knowledge assistant.\n• Ask **anything** in the expandable box below — long sentences stay completely visible.\n• **Recent Chats** on the left save every conversation automatically.\n• Works offline right now for grammar checks, word comparisons, sentence building, quizzes & speaking practice.\n• For live AI models directly in the browser on GitHub Pages, open **⚙️ Settings** and paste a free **Groq**, **Google Gemini**, or **OpenRouter** key *(FreeAI blocks browser CORS, so it needs a server proxy like Vercel \`/api/chat\`)*.`;
}

function loadChats() {
  try {
    const raw = JSON.parse(localStorage.getItem(CHATS_KEY) || '[]');
    if (Array.isArray(raw) && raw.length) return raw;
  } catch {}
  return [{
    id: makeChatId(),
    title: 'Welcome to Luma AI',
    updatedAt: Date.now(),
    messages: [{ role: 'ai', text: createWelcomeText(), sources: [], ts: Date.now() }]
  }];
}

function saveChats(chats) {
  try {
    localStorage.setItem(CHATS_KEY, JSON.stringify(chats.slice(0, 40)));
  } catch {}
}

function formatMarkdown(raw) {
  const safe = (raw || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // Preserve fenced code blocks first
  const blocks = [];
  let html = safe.replace(/```(?:\w+)?\n?([\s\S]*?)```/g, (_, code) => {
    const idx = blocks.push(`<pre><code>${code.trim()}</code></pre>`) - 1;
    return `%%CODEBLOCK_${idx}%%`;
  });
  html = html
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br>');
  return html.replace(/%%CODEBLOCK_(\d+)%%/g, (_, i) => blocks[Number(i)] || '');
}

function autoResizeTextarea(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
}

function diagnoseApiError(provider, err) {
  const msg = err?.message || String(err || 'Unknown error');
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    if (provider === 'freeai') {
      return `Blocked by browser CORS: **freeai.com** does not send \`Access-Control-Allow-Origin\` headers to GitHub Pages. To use FreeAI, host LexiSpark on **Vercel** with \`FREEAI_API_KEY\` set in env vars, OR switch to **Groq / Google Gemini / OpenRouter** (all verified browser-ready!).`;
    }
    if (provider === 'ollama') {
      return `Could not reach local Ollama (\`http://localhost:11434\`). Make sure Ollama is running locally with \`OLLAMA_ORIGINS=*\`.`;
    }
    if (provider === 'custom') {
      return `Browser blocked or could not reach that Base URL (CORS or network error). Check the URL and verify the API sends \`Access-Control-Allow-Origin\` headers.`;
    }
    return `Network or CORS error reaching **${PROVIDERS[provider]?.name || provider}**. Check your internet connection, ad-blocker, or try **Groq / Gemini / OpenRouter**.`;
  }
  if (/401|403|invalid.*key|unauthenticated|api key/i.test(msg)) {
    return `Authentication failed (**${msg}**). Double-check that your API key is copied completely with no extra spaces, and is active for **${PROVIDERS[provider]?.name || provider}**.`;
  }
  if (/404/i.test(msg)) {
    if (provider === 'server') {
      return `\`/api/chat\` returned **404** because GitHub Pages is static hosting (no Node server). Switch to **Groq**, **Google Gemini**, or **OpenRouter** for direct browser AI, or deploy to Vercel.`;
    }
    return `Endpoint or model not found (**${msg}**). Check the Model ID or Base URL in Settings.`;
  }
  if (/429|rate limit|quota/i.test(msg)) {
    return `Rate limit / quota hit (**${msg}**). Wait a moment and retry, or switch to another free provider.`;
  }
  return msg;
}

export function initAIChat(appApi) {
  const panel = document.getElementById('aiDrawer');
  const fab = document.getElementById('aiFab');
  const closeBtn = document.getElementById('aiCloseBtn');
  const settingsBtn = document.getElementById('aiSettingsToggle');
  const settingsCloseBtn = document.getElementById('aiSettingsCloseBtn');
  const settingsBox = document.getElementById('aiSettingsBox');
  const providerSel = document.getElementById('aiProviderSelect');
  const baseUrlInput = document.getElementById('aiBaseUrlInput');
  const keyInput = document.getElementById('aiApiKeyInput');
  const modelInput = document.getElementById('aiModelInput');
  const webCheck = document.getElementById('aiWebSearchCheck');
  const testBtn = document.getElementById('aiTestBtn');
  const testStatus = document.getElementById('aiTestStatus');
  const saveCfgBtn = document.getElementById('aiSaveCfgBtn');
  const msgsBox = document.getElementById('aiMessages');
  const input = document.getElementById('aiChatInput');
  const sendBtn = document.getElementById('aiSendBtn');
  const micBtn = document.getElementById('aiMicBtn');

  // Recent Chats sidebar elements
  const sidebar = document.getElementById('lumaSidebar');
  const sidebarBackdrop = document.getElementById('lumaSidebarBackdrop');
  const menuBtn = document.getElementById('lumaMenuBtn');
  const sidebarCloseBtn = document.getElementById('lumaSidebarCloseBtn');
  const newChatBtn = document.getElementById('lumaNewChatBtn');
  const clearAllChatsBtn = document.getElementById('lumaClearAllChatsBtn');
  const chatListEl = document.getElementById('lumaChatList');
  const activeTitleEl = document.getElementById('lumaActiveChatTitle');

  let cfg = { provider: 'local', key: '', baseUrl: '', model: 'wiktionary-60k', webSearch: true };
  try {
    cfg = { ...cfg, ...JSON.parse(localStorage.getItem(CFG_KEY) || '{}') };
  } catch {}
  if (!PROVIDERS[cfg.provider]) cfg.provider = 'local';
  cfg.model = sanitizeModelForProvider(cfg.provider, cfg.model);
  cfg.baseUrl = (cfg.baseUrl || PROVIDERS[cfg.provider].defaultBaseUrl || '').trim();

  providerSel.value = cfg.provider;
  keyInput.value = cfg.key || '';
  modelInput.value = cfg.model;
  if (baseUrlInput) baseUrlInput.value = cfg.baseUrl;
  if (webCheck) webCheck.checked = cfg.webSearch !== false;

  let chats = loadChats();
  let activeChatId = chats[0]?.id;

  const getActiveChat = () => {
    let c = chats.find((x) => x.id === activeChatId);
    if (!c) {
      c = chats[0];
      if (!c) {
        c = { id: makeChatId(), title: 'New Chat', updatedAt: Date.now(), messages: [{ role: 'ai', text: createWelcomeText(), sources: [], ts: Date.now() }] };
        chats.unshift(c);
      }
      activeChatId = c.id;
    }
    return c;
  };

  function readLiveCfgFromInputs(persist = false) {
    cfg.provider = PROVIDERS[providerSel.value] ? providerSel.value : 'local';
    cfg.key = (keyInput.value || '').trim();
    cfg.baseUrl = baseUrlInput ? ((baseUrlInput.value || '').trim() || PROVIDERS[cfg.provider].defaultBaseUrl || '') : '';
    cfg.model = sanitizeModelForProvider(cfg.provider, modelInput.value);
    cfg.webSearch = webCheck ? webCheck.checked : true;
    modelInput.value = cfg.model;
    if (baseUrlInput && cfg.baseUrl) baseUrlInput.value = cfg.baseUrl;
    if (persist) localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
    return cfg;
  }

  function syncSettingsUI() {
    const p = PROVIDERS[providerSel.value];
    keyInput.parentElement.classList.toggle('hidden', !p.needsKey);
    if (baseUrlInput) baseUrlInput.parentElement.classList.toggle('hidden', !p.needsBaseUrl);
    const keyLink = document.getElementById('aiFreeKeyLink');
    if (keyLink) {
      if (p.keyUrl) {
        keyLink.href = p.keyUrl;
        keyLink.classList.remove('hidden');
        keyLink.textContent = providerSel.value === 'groq'
          ? '🔑 Groq Key'
          : providerSel.value === 'openrouter'
            ? '🔑 OpenRouter Key'
            : providerSel.value === 'freeai'
              ? '🔑 FreeAI Key'
              : '🔑 Gemini Key';
      } else {
        keyLink.classList.add('hidden');
      }
    }
    if (webCheck) webCheck.parentElement.classList.toggle('hidden', providerSel.value !== 'gemini' && providerSel.value !== 'server');
    const badge = document.getElementById('aiProviderBadge');
    if (badge) {
      badge.textContent = p.name;
      badge.style.color = p.browserCors ? 'var(--success)' : 'var(--warning)';
      badge.style.background = p.browserCors ? 'rgba(16,185,129,0.16)' : 'rgba(245,158,11,0.16)';
    }
    if (testStatus && providerSel.value === 'freeai') {
      testStatus.innerHTML = `<span class="luma-status-warn">⚠ FreeAI blocks direct browser CORS on GitHub Pages. Use Groq, Gemini, or OpenRouter here — or deploy to Vercel with FREEAI_API_KEY.</span>`;
    } else if (testStatus && providerSel.value === 'server') {
      testStatus.innerHTML = `<span class="luma-status-warn">⚠ /api/chat requires Vercel/Node server hosting (returns 404 on GitHub Pages).</span>`;
    } else if (testStatus && !testStatus.dataset.sticky) {
      testStatus.textContent = '';
    }
  }
  syncSettingsUI();

  providerSel.onchange = () => {
    const p = PROVIDERS[providerSel.value];
    modelInput.value = p.defaultModel;
    if (baseUrlInput) baseUrlInput.value = p.defaultBaseUrl || '';
    if (testStatus) { testStatus.dataset.sticky = ''; testStatus.textContent = ''; }
    syncSettingsUI();
  };

  if (saveCfgBtn) {
    saveCfgBtn.onclick = () => {
      SFX.click();
      readLiveCfgFromInputs(true);
      syncSettingsUI();
      if (testStatus) {
        testStatus.dataset.sticky = '1';
        testStatus.innerHTML = `<span class="luma-status-ok">✓ Saved ${PROVIDERS[cfg.provider].name} (${cfg.model}) locally in browser.</span>`;
      }
    };
  }

  if (testBtn) {
    testBtn.onclick = async () => {
      SFX.click();
      readLiveCfgFromInputs(true);
      syncSettingsUI();
      if (cfg.provider === 'local') {
        testStatus.dataset.sticky = '1';
        testStatus.innerHTML = `<span class="luma-status-ok">✓ Built-in Offline Tutor is always ready (60k+ words).</span>`;
        return;
      }
      if (PROVIDERS[cfg.provider].needsKey && !cfg.key) {
        testStatus.dataset.sticky = '1';
        testStatus.innerHTML = `<span class="luma-status-err">✕ Paste your API key first.</span>`;
        return;
      }
      testBtn.disabled = true;
      testStatus.dataset.sticky = '1';
      testStatus.innerHTML = `⏳ Testing connection to <strong>${PROVIDERS[cfg.provider].name}</strong>...`;
      const t0 = performance.now();
      try {
        const res = await callLLM(cfg, 'Reply with just: OK', appApi.getContext(), []);
        const secs = ((performance.now() - t0) / 1000).toFixed(2);
        testStatus.innerHTML = `<span class="luma-status-ok">✓ Connected!</span> Model: <code>${res.modelUsed || cfg.model}</code> · ${secs}s — ready to chat!`;
        SFX.success();
      } catch (err) {
        const diag = diagnoseApiError(cfg.provider, err);
        testStatus.innerHTML = `<span class="luma-status-err">✕ Failed:</span> ${formatMarkdown(diag)}`;
        SFX.error();
      } finally {
        testBtn.disabled = false;
      }
    };
  }

  // Open / close Luma Workspace & Sidebar
  function isMobile() { return window.innerWidth <= 780; }
  function openSidebar() {
    sidebar?.classList.add('open');
    sidebarBackdrop?.classList.add('open');
    if (sidebarCloseBtn) sidebarCloseBtn.style.display = isMobile() ? 'inline-flex' : 'none';
  }
  function closeSidebar() {
    sidebar?.classList.remove('open');
    sidebarBackdrop?.classList.remove('open');
  }
  function openLuma() {
    panel.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    renderChatList();
    renderActiveChat();
    setTimeout(() => autoResizeTextarea(input), 30);
  }
  function closeLuma() {
    panel.classList.add('hidden');
    closeSidebar();
    document.body.style.overflow = '';
  }
  function toggleLuma() {
    if (panel.classList.contains('hidden')) openLuma();
    else closeLuma();
  }

  fab.onclick = () => { SFX.click(); openLuma(); };
  closeBtn.onclick = () => { SFX.click(); closeLuma(); };
  settingsBtn.onclick = () => { SFX.click(); settingsBox.classList.toggle('hidden'); };
  if (settingsCloseBtn) settingsCloseBtn.onclick = () => { SFX.click(); settingsBox.classList.add('hidden'); };
  if (menuBtn) menuBtn.onclick = () => {
    SFX.click();
    if (isMobile()) {
      if (sidebar.classList.contains('open')) closeSidebar();
      else openSidebar();
    } else {
      sidebar.classList.toggle('hidden');
    }
  };
  if (sidebarCloseBtn) sidebarCloseBtn.onclick = closeSidebar;
  if (sidebarBackdrop) sidebarBackdrop.onclick = closeSidebar;

  function renderChatList() {
    if (!chatListEl) return;
    chatListEl.innerHTML = '';
    for (const c of chats) {
      const row = document.createElement('div');
      row.className = `luma-chat-item${c.id === activeChatId ? ' active' : ''}`;
      const title = document.createElement('span');
      title.className = 'luma-chat-title';
      title.textContent = c.title || 'New Chat';
      const del = document.createElement('button');
      del.className = 'luma-chat-del';
      del.title = 'Delete chat';
      del.textContent = '✕';
      del.onclick = (e) => {
        e.stopPropagation();
        SFX.click();
        chats = chats.filter((x) => x.id !== c.id);
        if (!chats.length) {
          chats = [{ id: makeChatId(), title: 'New Chat', updatedAt: Date.now(), messages: [{ role: 'ai', text: createWelcomeText(), sources: [], ts: Date.now() }] }];
        }
        if (activeChatId === c.id) activeChatId = chats[0].id;
        saveChats(chats);
        renderChatList();
        renderActiveChat();
      };
      row.onclick = () => {
        SFX.click();
        activeChatId = c.id;
        renderChatList();
        renderActiveChat();
        if (isMobile()) closeSidebar();
      };
      row.appendChild(title);
      row.appendChild(del);
      chatListEl.appendChild(row);
    }
  }

  function startNewChat() {
    SFX.click();
    const fresh = {
      id: makeChatId(),
      title: 'New Chat',
      updatedAt: Date.now(),
      messages: [{ role: 'ai', text: createWelcomeText(), sources: [], ts: Date.now() }]
    };
    chats.unshift(fresh);
    activeChatId = fresh.id;
    saveChats(chats);
    renderChatList();
    renderActiveChat();
    if (isMobile()) closeSidebar();
    input?.focus();
  }

  if (newChatBtn) newChatBtn.onclick = startNewChat;
  if (clearAllChatsBtn) {
    clearAllChatsBtn.onclick = () => {
      SFX.click();
      chats = [{
        id: makeChatId(),
        title: 'Welcome to Luma AI',
        updatedAt: Date.now(),
        messages: [{ role: 'ai', text: createWelcomeText(), sources: [], ts: Date.now() }]
      }];
      activeChatId = chats[0].id;
      saveChats(chats);
      renderChatList();
      renderActiveChat();
    };
  }

  function renderMessageNode(msg, extraActions = []) {
    const wrap = document.createElement('div');
    wrap.className = 'luma-msg-inner animate-in';

    const bubble = document.createElement('div');
    bubble.className = msg.role === 'user' ? 'luma-bubble-user' : 'luma-bubble-ai';
    bubble.innerHTML = msg.role === 'user'
      ? (msg.text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      : formatMarkdown(msg.text);
    wrap.appendChild(bubble);

    if (Array.isArray(msg.sources) && msg.sources.length) {
      const srcRow = document.createElement('div');
      srcRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;';
      srcRow.innerHTML = msg.sources.slice(0, 4).map((s) =>
        `<a href="${s.uri}" target="_blank" rel="noopener" class="pill" style="font-size:11px;text-decoration:none;color:var(--sky);">🔗 ${s.title || 'Source'}</a>`
      ).join('');
      bubble.appendChild(srcRow);
    }

    if (msg.role === 'ai') {
      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding-left:2px;';

      const speakBtn = document.createElement('button');
      speakBtn.className = 'pill';
      speakBtn.style.fontSize = '11px';
      speakBtn.textContent = '🔊 Read';
      speakBtn.onclick = () => appApi.speak((msg.text || '').replace(/[*`[\]]/g, ''), 'en-US');
      bar.appendChild(speakBtn);

      const copyBtn = document.createElement('button');
      copyBtn.className = 'pill';
      copyBtn.style.fontSize = '11px';
      copyBtn.textContent = '📋 Copy';
      copyBtn.onclick = () => {
        navigator.clipboard?.writeText(msg.text || '').catch(() => {});
        copyBtn.textContent = '✓ Copied';
        setTimeout(() => { copyBtn.textContent = '📋 Copy'; }, 1400);
      };
      bar.appendChild(copyBtn);

      const allActions = [...extraActions, ...extractWordTags(msg.text || '', appApi)];
      for (const act of allActions) {
        const b = document.createElement('button');
        b.className = 'pill';
        b.style.cssText = 'font-size:11px;border-color:var(--primary);color:var(--primary);';
        b.textContent = act.label;
        b.onclick = () => { closeLuma(); act.run(); };
        bar.appendChild(b);
      }
      wrap.appendChild(bar);
    }
    return wrap;
  }

  function renderActiveChat() {
    const chat = getActiveChat();
    if (activeTitleEl) activeTitleEl.textContent = chat.title || 'New Chat';
    msgsBox.innerHTML = '';
    for (const m of chat.messages) {
      msgsBox.appendChild(renderMessageNode(m));
    }
    msgsBox.scrollTop = msgsBox.scrollHeight;
  }

  function pushMessage(role, text, extraActions = [], sources = []) {
    const chat = getActiveChat();
    const msg = { role, text, sources, ts: Date.now() };
    chat.messages.push(msg);
    chat.updatedAt = Date.now();
    if (role === 'user' && (chat.title === 'New Chat' || chat.title === 'Welcome to Luma AI')) {
      chat.title = text.replace(/\s+/g, ' ').trim().slice(0, 42) + (text.length > 42 ? '…' : '');
      if (activeTitleEl) activeTitleEl.textContent = chat.title;
      // Move active chat to top of Recent Chats
      chats = [chat, ...chats.filter((x) => x.id !== chat.id)];
    }
    saveChats(chats);
    renderChatList();
    msgsBox.appendChild(renderMessageNode(msg, extraActions));
    msgsBox.scrollTop = msgsBox.scrollHeight;
  }

  // Direct external AI links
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
      openLuma();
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

  input.addEventListener('input', () => autoResizeTextarea(input));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendUserMessage(input.value);
    }
  });
  sendBtn.onclick = () => sendUserMessage(input.value);

  micBtn.onclick = () => {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) return;
    const rec = new Rec();
    rec.lang = 'en-US';
    micBtn.classList.add('mic-listening');
    rec.onresult = (e) => {
      micBtn.classList.remove('mic-listening');
      input.value = e.results[0][0].transcript;
      autoResizeTextarea(input);
      sendUserMessage(input.value);
    };
    rec.onerror = () => micBtn.classList.remove('mic-listening');
    rec.onend = () => micBtn.classList.remove('mic-listening');
    rec.start();
  };

  async function sendUserMessage(raw) {
    const text = (raw || '').trim();
    if (!text) return;
    input.value = '';
    autoResizeTextarea(input);
    SFX.click();

    // Auto-sync live input values so pasted keys are never ignored if user skipped clicking Save
    readLiveCfgFromInputs(true);
    syncSettingsUI();

    pushMessage('user', text);

    const navActions = detectNavIntent(text, appApi);
    const ctx = appApi.getContext();
    const chat = getActiveChat();
    const apiHistory = chat.messages
      .slice(-13, -1)
      .filter((m) => m.role === 'user' || m.role === 'ai')
      .map((m) => ({ role: m.role === 'ai' ? 'assistant' : 'user', text: m.text }));

    if (cfg.provider === 'local' || (!navigator.onLine && cfg.provider !== 'ollama')) {
      const localReply = buildLocalTutorReply(text, ctx, appApi);
      setTimeout(() => {
        SFX.click();
        pushMessage('ai', localReply.text, [...navActions, ...localReply.actions]);
      }, 120);
      return;
    }

    if (PROVIDERS[cfg.provider].needsKey && !cfg.key) {
      settingsBox.classList.remove('hidden');
      pushMessage('ai', `Paste your API key in **⚙️ Settings** above for **${PROVIDERS[cfg.provider].name}** (or switch to **Built-in Offline Tutor** to chat without a key).`);
      return;
    }

    const typingWrap = document.createElement('div');
    typingWrap.className = 'luma-msg-inner';
    typingWrap.innerHTML = `<div class="luma-bubble-ai" style="color:var(--muted);">✦ Thinking with <strong>${PROVIDERS[cfg.provider].name}</strong>...</div>`;
    msgsBox.appendChild(typingWrap);
    msgsBox.scrollTop = msgsBox.scrollHeight;

    try {
      const t0 = performance.now();
      const res = await callLLM(cfg, text, ctx, apiHistory);
      const secs = ((performance.now() - t0) / 1000).toFixed(1);
      typingWrap.remove();
      SFX.click();
      const suffix = res.modelUsed ? `\n\n⚡ \`${res.modelUsed} · ${secs}s\`` : `\n\n⚡ \`${secs}s\``;
      pushMessage('ai', res.text.replace(/\[(OPEN|ARENA|IDIOMS):[^\]]+\]/g, '').trim() + suffix, navActions, res.sources || []);
    } catch (err) {
      typingWrap.remove();
      SFX.error();
      const diag = diagnoseApiError(cfg.provider, err);
      const fallback = buildLocalTutorReply(text, ctx, appApi);
      pushMessage('ai', `⚠️ **Could not reach ${PROVIDERS[cfg.provider].name}**\n${diag}\n\n---\n**Offline Tutor Reply:**\n${fallback.text}`, [...navActions, ...fallback.actions]);
    }
  }

  // Close with Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.classList.contains('hidden')) closeLuma();
  });

  renderChatList();
  renderActiveChat();

  return {
    open: openLuma,
    close: closeLuma,
    toggle: toggleLuma,
    isOpen: () => !panel.classList.contains('hidden')
  };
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

function runGrammarCheck(sentence) {
  const s = (sentence || '').trim();
  if (!s) return null;
  const fixes = [];
  let corrected = s;

  const rules = [
    { rx: /\b(i|you|we|they|he|she)\s+(?:am|is|are|was|were)\s+(?:very\s+)?(exciting|boring|interesting|tiring|confusing|amazing|surprising|frightening|annoying|disappointing)\s+(to|about|with|at|in|by)\b/gi,
      fn: (m, subj, adj) => {
        const map = { exciting: 'excited', boring: 'bored', interesting: 'interested', tiring: 'tired', confusing: 'confused', amazing: 'amazed', surprising: 'surprised', frightening: 'frightened', annoying: 'annoyed', disappointing: 'disappointed' };
        const fixed = map[adj.toLowerCase()] || adj;
        fixes.push(`Use **${fixed}** (not *${adj}*) for a person's feeling.`);
        return m.replace(new RegExp(adj, 'i'), fixed);
      }
    },
    { rx: /\bmore\s+(better|worse|bigger|smaller|faster|slower|easier|harder|taller|shorter|happier|stronger)\b/gi,
      fn: (m, comp) => { fixes.push(`Drop **more** before *${comp}* (double comparative).`); return comp; } },
    { rx: /\bdid\s+(went|saw|ate|came|took|made|did|got|knew|gave|bought|thought|spoke|wrote|ran)\b/gi,
      fn: (m, v) => {
        const base = { went: 'go', saw: 'see', ate: 'eat', came: 'come', took: 'take', made: 'make', did: 'do', got: 'get', knew: 'know', gave: 'give', bought: 'buy', thought: 'think', spoke: 'speak', wrote: 'write', ran: 'run' }[v.toLowerCase()];
        fixes.push(`After **did**, use the base verb **${base}** (not *${v}*).`);
        return `did ${base}`;
      }
    },
    { rx: /\b(informations|advices|furnitures|equipments|luggages|knowledges|homeworks|feedbacks)\b/gi,
      fn: (m, w) => { const sg = w.slice(0, -1); fixes.push(`**${sg}** is uncountable — drop the final *-s*.`); return sg; } },
    { rx: /\bdepend\s+of\b/gi, fn: () => { fixes.push('Use **depend on** (not *depend of*).'); return 'depend on'; } },
    { rx: /\bmarried\s+with\b/gi, fn: () => { fixes.push('Use **married to** (not *married with*).'); return 'married to'; } },
    { rx: /\bdiscuss\s+about\b/gi, fn: () => { fixes.push('Use **discuss** without *about*.'); return 'discuss'; } },
    { rx: /\breturn\s+back\b/gi, fn: () => { fixes.push('**return** already means "go back" — remove *back*.'); return 'return'; } },
    { rx: /\b(he|she|it)\s+don'?t\b/gi, fn: (m, p) => { fixes.push(`With **${p}**, use **doesn't** (not *don't*).`); return `${p} doesn't`; } },
    { rx: /\b(he|she|it)\s+have\b/gi, fn: (m, p) => { fixes.push(`With **${p}**, use **has** (not *have*).`); return `${p} has`; } },
    { rx: /\b(a)\s+([aeiou][a-z]+)\b/gi, fn: (m, art, next) => {
      if (/^(uni|use|eur|one)/i.test(next)) return m;
      fixes.push(`Use **an** before vowel sound *${next}*.`);
      return `an ${next}`;
    }},
    { rx: /\bi\b/g, fn: (m) => { if (m === 'i') { fixes.push('Always capitalize **I**.'); return 'I'; } return m; } },
    { rx: /\blook\s+forward\s+to\s+(hear|meet|see|work|speak|learn|visit)\b/gi,
      fn: (m, v) => { fixes.push(`After **look forward to**, use the *-ing* form (**${v}ing**).`); return `look forward to ${v}ing`; } },
    { rx: /\bsince\s+(\d+|two|three|four|five|many|several)\s+(day|days|week|weeks|month|months|year|years|hour|hours)\b/gi,
      fn: (m, n, u) => { fixes.push(`Use **for** with a duration (*for ${n} ${u}*), and **since** with a starting point.`); return `for ${n} ${u}`; } }
  ];

  for (const r of rules) corrected = corrected.replace(r.rx, r.fn);
  if (/^[a-z]/.test(corrected)) {
    corrected = corrected[0].toUpperCase() + corrected.slice(1);
    fixes.push('Start the sentence with a capital letter.');
  }
  if (!/[.!?]$/.test(corrected)) {
    corrected += '.';
    fixes.push('End with punctuation (`.`, `?`, or `!`).');
  }
  return { original: s, corrected, fixes: [...new Set(fixes)] };
}

function formatSimpleWordCard(w, entry, dna) {
  const top = (entry.m || []).slice(0, 3);
  const simpleMeanings = top.map((m, i) => `${i + 1}. **(${m[0]})** ${m[1].replace(/\s*\([^)]*\)/g, '').trim()}`).join('\n');
  const syns = (entry.s || []).slice(0, 4).join(', ');
  const ex = top.find((m) => m[2]?.[0])?.[2]?.[0] || `I learned how to use "${w}" clearly in a sentence today.`;
  const dnaHint = dna.prefix || dna.suffix
    ? `\n**Easy Breakup:** ${[dna.prefix?.part, dna.core?.part, dna.suffix?.part].filter(Boolean).join(' + ')}`
    : '';
  return `**Simple Explanation — “${w}”** (${(entry.p || ['word']).join(' · ')})\n${simpleMeanings || 'Common English word.'}${dnaHint}${syns ? `\n**Think of:** ${syns}` : ''}\n**Daily line:** “${ex}”`;
}

function buildLocalTutorReply(text, ctx, appApi) {
  const lex = appApi.getLexicon() || {};
  const raw = (text || '').trim();
  const clean = raw.toLowerCase().replace(/[?!.,;:"'()]+/g, ' ').replace(/\s+/g, ' ').trim();

  if (/^(hi|hello|hey|good morning|good afternoon|good evening|yo|hola)\b/.test(clean) && clean.split(' ').length <= 4) {
    return {
      text: `Hey! I'm **Luma AI** (works offline with 60k+ words!). Try:\n• \`Explain "resilient" simply\`\n• \`Difference between affect and effect\`\n• \`Check my grammar: I am very exciting to learn\`\n• \`Make a sentence with prototype\`\n• \`Speaking practice with look up\` or \`Quiz me on candid\`\n\nFor open AI chat on GitHub Pages, tap **⚙️ Settings** and add a free **Groq**, **Gemini**, or **OpenRouter** key.`,
      actions: [{ label: '🕹️ Open PlayVerse', run: () => appApi.openPlayVerse?.() }]
    };
  }
  if (/\b(how are you|how's it going|how r u|how do you do)\b/.test(clean)) {
    return { text: `I'm doing great and ready to help! Ask me to compare words, check grammar, build sentences, or explain any word simply.`, actions: [] };
  }
  if (/\b(thank you|thanks|thx)\b/.test(clean)) {
    return { text: `You're welcome! Ask me anything else whenever you're ready.`, actions: [] };
  }
  if (/^(who are you|what can you do|help)$/.test(clean)) {
    return {
      text: `I'm **Luma AI**, your standalone assistant inside **LEXISPARK**.\n• **Compare words:** \`difference between say and tell\`\n• **Grammar check:** \`check my grammar: I am very exciting to learn\`\n• **Build sentences:** \`make a sentence with resilient\`\n• **Speaking roleplay:** \`speaking practice with get over\`\n• **Quick quiz:** \`quiz me on prototype\`\n• **Live AI Providers:** Tap **⚙️ Settings** to connect **Groq**, **Google Gemini**, or **OpenRouter** (all work directly in the browser!).`,
      actions: []
    };
  }

  const gramMatch = raw.match(/(?:check(?:\s+my)?\s+grammar|correct(?:\s+this(?:\s+sentence)?)?|fix(?:\s+this(?:\s+sentence)?)?|is\s+this\s+correct)\s*[:\-–]?\s*(.+)/i);
  if (gramMatch && gramMatch[1]?.trim()) {
    const res = runGrammarCheck(gramMatch[1].trim());
    if (res) {
      if (!res.fixes.length) {
        return { text: `**Grammar Check:** Your sentence looks clean!\n✅ “${res.original}”`, actions: [] };
      }
      return {
        text: `**Grammar Check:**\n• Original: *${res.original}*\n• Improved: **${res.corrected}**\n\n**Why:**\n${res.fixes.map((f) => `• ${f}`).join('\n')}`,
        actions: []
      };
    }
  }

  const cmpMatch = clean.match(/(?:difference between|compare|distinguish|contrast)\s+([a-z]{2,24})\s+(?:and|vs|versus|with|to)\s+([a-z]{2,24})/) ||
    clean.match(/^([a-z]{2,24})\s+(?:vs|versus)\s+([a-z]{2,24})$/);
  if (cmpMatch) {
    const w1 = resolveClickableWord(cmpMatch[1], lex) || cmpMatch[1];
    const w2 = resolveClickableWord(cmpMatch[2], lex) || cmpMatch[2];
    const e1 = lex[w1] || appApi.getEntry(w1);
    const e2 = lex[w2] || appApi.getEntry(w2);
    if (e1 && e2) {
      const m1 = e1.m?.[0]?.[1] || 'core word';
      const m2 = e2.m?.[0]?.[1] || 'core word';
      const ex1 = e1.m?.find((m) => m[2]?.[0])?.[2]?.[0];
      const ex2 = e2.m?.find((m) => m[2]?.[0])?.[2]?.[0];
      return {
        text: `**“${w1}” vs “${w2}”**\n\n1. **${w1}** (${(e1.p || []).join(', ')})\n   ${m1}${ex1 ? `\n   *“${ex1}”*` : ''}${e1.s?.length ? `\n   Closest: ${e1.s.slice(0, 3).join(', ')}` : ''}\n\n2. **${w2}** (${(e2.p || []).join(', ')})\n   ${m2}${ex2 ? `\n   *“${ex2}”*` : ''}${e2.s?.length ? `\n   Closest: ${e2.s.slice(0, 3).join(', ')}` : ''}`,
        actions: [
          { label: `🔍 Open "${w1}"`, run: () => { appApi.goTab('pulse'); appApi.openWord(w1); } },
          { label: `🔍 Open "${w2}"`, run: () => { appApi.goTab('pulse'); appApi.openWord(w2); } }
        ]
      };
    }
  }

  let target = null;
  const quoted = raw.match(/['"“”]([a-z][a-z '\-]{0,30})['"“”]/i);
  if (quoted && quoted[1]) {
    const rq = resolveClickableWord(quoted[1].trim(), lex);
    if (rq && lex[rq]) target = rq;
  }
  const implicitCtx = /\b(it|this|this word|current word|its)\b/.test(clean) ||
    /^(explain simple|4 examples|dna|word family|synonyms|antonyms|examples|more examples|speak practice|speaking practice)$/.test(clean);

  if (!target) {
    const exactResolved = resolveClickableWord(clean, lex);
    if (exactResolved && lex[exactResolved]) target = exactResolved;
  }
  if (!target) {
    const patterns = [
      /(?:meaning|definition|define|explain|describe|dna|root|roots|origin|etymology|synonyms?|antonyms?|opposites?|family|examples?|sentences?|forms?|uses?|usage|about|lookup|open|play|practice|quiz\s+me\s+on|test\s+me\s+on|past\s+tense\s+of|plural\s+of)\s+(?:of|for|with|using|the word|word|a)?\s*['"]?([a-z][a-z '\-]{0,30})['"]?$/,
      /^what (?:is|does)\s+(?:the word\s+)?['"]?([a-z][a-z '\-]{0,30})['"]?\s+(?:mean|meaning)/,
      /(?:make|write|create|give)\s+(?:me\s+)?(?:a\s+)?(?:simple\s+)?sentences?\s+(?:with|using|for)\s+['"]?([a-z][a-z '\-]{0,30})['"]?/
    ];
    for (const rx of patterns) {
      const m = clean.match(rx);
      if (m && m[1]) {
        const cand = m[1].trim();
        const r = resolveClickableWord(cand, lex);
        if (r && lex[r]) { target = r; break; }
        const r1 = resolveClickableWord(cand.split(' ')[0], lex);
        if (r1 && lex[r1]) { target = r1; break; }
        if (cand.split(' ').length === 1 && cand.length >= 2) {
          return { text: `I couldn't find **“${cand}”** offline. Check spelling or connect **Groq / Gemini / OpenRouter** in **⚙️ Settings** for open-ended answers!`, actions: [] };
        }
      }
    }
  }
  if (!target && !implicitCtx) {
    const stop = new Set(['what','is','are','the','mean','means','meaning','tell','me','about','give','please','word','can','you','how','why','who','when','where','does','do','did','of','for','to','in','on','at','with','and','or','a','an','simple','super','english','check','my','grammar','very','speaking','speak','practice','lets','let','daily','sentences','sentence','real','life','examples','example','explain','this','that','it','some','any','more','make','use','using','write']);
    const toks = clean.split(' ').filter((t) => t.length >= 2 && !stop.has(t));
    if (toks.length === 1) {
      const r = resolveClickableWord(toks[0], lex);
      if (r && lex[r]) target = r;
    } else if (toks.length >= 2) {
      const pair = resolveClickableWord(`${toks[0]} ${toks[1]}`, lex);
      if (pair && lex[pair]) target = pair;
    }
  }

  const w = target || (implicitCtx || /explain|speak|sentence|example|quiz|tense|plural|form/.test(clean) ? ctx.word : null);
  const entry = w ? (lex[w] || appApi.getEntry(w)) : null;

  if (!w || !entry) {
    return {
      text: `I'm in **Offline Tutor** mode right now. For open-ended questions on any topic, tap **⚙️ Settings** and attach a free **Groq**, **Google Gemini**, or **OpenRouter** key!\n\nOffline, try:\n• \`Explain "prototype" simply\`\n• \`Difference between accept and except\`\n• \`Check my grammar: She have two books\``,
      actions: []
    };
  }

  const dna = analyzeWordDNA(w, lex);
  const fam = findWordFamily(w, appApi.getVocab());
  const actions = [
    { label: `🔍 Open "${w}"`, run: () => { appApi.goTab('pulse'); appApi.openWord(w); } },
    { label: `🎮 Play "${w}"`, run: () => { appApi.goTab('arena'); appApi.playWord(w); } }
  ];

  if (/speak|speaking|dialogue|conversation|roleplay/.test(clean)) {
    const meaning = (entry.m?.[0]?.[1] || 'this concept').replace(/\s*\([^)]*\)/g, '').trim();
    const ipa = entry.i?.[0] || `/${w}/`;
    return {
      text: `**Speaking Practice — “${w}”** (${ipa})\n**A:** Have you noticed how important **${w}** is lately?\n**B:** Definitely! It means *${meaning}*.\n**A:** Could you use **${w}** in your own sentence right now?\n**B:** Sure — I tried using **${w}** in a meeting this morning!\n\n*Tap **🔊 Read** below and shadow each line aloud twice.*`,
      actions
    };
  }
  if (/simple|easy|beginner|kid|eli5/.test(clean)) {
    return { text: formatSimpleWordCard(w, entry, dna), actions };
  }
  if (/\b(quiz|test me|challenge)\b/.test(clean)) {
    const def = (entry.m?.[0]?.[1] || 'core word').replace(/\s*\([^)]*\)/g, '').trim();
    const syn = entry.s?.[0];
    return {
      text: `**Quick Quiz — “${w}”**\nFill in the blank: *“${(entry.m?.[0]?.[2]?.[0] || `Using ${w} well makes your English sharper.`).replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\w*`, 'ig'), '_____')}”*\n**Clue:** ${def}${syn ? ` (similar to *${syn}*)` : ''}`,
      actions
    };
  }
  if (/\b(tense|past|plural|conjugat|forms?|inflect)\b/.test(clean)) {
    const forms = (entry.f || []).map((f) => `• **${f[0]}** (${f[1]})`).join('\n');
    return { text: forms ? `**Word Forms for “${w}”:**\n${forms}` : `No irregular forms listed for **“${w}”** offline (${(entry.p || []).join(' · ')}).`, actions };
  }
  if (/family|root|dna|prefix|suffix|origin|etymology/.test(clean)) {
    const parts = [
      dna.prefix ? `Prefix \`${dna.prefix.part}\` (${dna.prefix.meaning})` : null,
      `Root \`${dna.core.part}\` (${dna.core.meaning})`,
      dna.suffix ? `Suffix \`${dna.suffix.part}\` (${dna.suffix.meaning})` : null
    ].filter(Boolean).join(' + ');
    return {
      text: `**Word DNA for “${w}”:** ${parts}.${entry.e ? `\n**Origin:** ${entry.e}` : ''}${fam.members.length ? `\n**Word Family:** ${fam.members.slice(0, 6).join(', ')}` : ''}`,
      actions
    };
  }
  if (/synonym|closest|similar/.test(clean)) {
    return { text: `**Synonyms for “${w}”:** ${(entry.s || []).join(', ') || 'none listed offline'}`, actions };
  }
  if (/antonym|opposite/.test(clean)) {
    return { text: `**Antonyms for “${w}”:** ${(entry.a || []).join(', ') || 'no single strict antonym listed offline'}`, actions };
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
    if (!exs.length) {
      const def = (entry.m?.[0]?.[1] || 'core vocabulary').replace(/\s*\([^)]*\)/g, '').trim();
      exs.push(
        `• “In everyday English, **${w}** is used when you mean: *${def}*.”`,
        `• “She wrote a clear note using the word **${w}** correctly.”`,
        `• “Try saying one real-life sentence with **${w}** out loud!”`
      );
    }
    return { text: `**Sentences for “${w}”:**\n${exs.join('\n')}`, actions };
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
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return { text: data.text, sources: data.sources || [], modelUsed: data.provider || 'server-proxy' };
  }

  const sysPrompt = `You are Luma AI inside LEXISPARK. Answer ANY question clearly and helpfully (English speaking, grammar, vocabulary, coding, general advice, or explanations). Active app context: tab="${ctx.tab}", word="${ctx.word}" (${ctx.summary}). Optionally append [OPEN:word] or [ARENA:word] when helpful.`;

  if (cfg.provider === 'gemini') {
    const contents = [
      ...history.map((h) => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.text }] })),
      { role: 'user', parts: [{ text: userText }] }
    ];
    const needsLiveWeb = cfg.webSearch !== false && /\b(news|today|latest|current|weather|score|price|2025|2026|now|recent|live|who won|stock|headline|yesterday|tomorrow)\b/i.test(userText);
    const tryModels = [...new Set([sanitizeModelForProvider('gemini', cfg.model), 'gemini-helium', 'gemini-2.5-flash', 'gemini-3.5-flash-lite'])];
    let lastErr = 'Unknown error';
    for (const modelId of tryModels) {
      for (const useSearch of (needsLiveWeb ? [true, false] : [false])) {
        const body = {
          systemInstruction: { parts: [{ text: sysPrompt }] },
          contents,
          // Keep generous output budget so thinking tokens never truncate/empty visible text
          generationConfig: { maxOutputTokens: 2048 }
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

  const baseUrls = {
    freeai: (cfg.baseUrl || 'https://www.freeai.com/api/v1').replace(/\/+$/, ''),
    custom: (cfg.baseUrl || '').replace(/\/+$/, ''),
    groq: 'https://api.groq.com/openai/v1',
    openrouter: 'https://openrouter.ai/api/v1',
    ollama: 'http://localhost:11434/v1'
  };
  const baseUrl = baseUrls[cfg.provider];
  if (!baseUrl) {
    throw new Error('Enter a valid OpenAI-compatible Base URL in ⚙️ Settings.');
  }
  const chatUrl = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
  const modelsUrl = `${baseUrl.replace(/\/chat\/completions$/, '')}/models`;

  const headers = { 'Content-Type': 'application/json' };
  if (cfg.key && cfg.provider !== 'ollama') headers['Authorization'] = `Bearer ${cfg.key}`;
  if (cfg.provider === 'openrouter') {
    headers['HTTP-Referer'] = location.origin;
    headers['X-Title'] = 'LexiSpark Luma AI';
  }

  const messages = [
    { role: 'system', content: sysPrompt },
    ...history.map((h) => ({ role: h.role, content: h.text })),
    { role: 'user', content: userText }
  ];

  const primaryModel = sanitizeModelForProvider(cfg.provider, cfg.model);
  const fallbacks = cfg.provider === 'groq'
    ? [...new Set([primaryModel, 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'])]
    : cfg.provider === 'freeai'
      ? [...new Set([primaryModel, 'auto/coding:free'])]
      : [primaryModel];

  let lastErr = 'Unknown error';
  for (const modelId of fallbacks) {
    const res = await fetch(chatUrl, {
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
  if (cfg.provider === 'groq' || cfg.provider === 'freeai' || cfg.provider === 'custom') {
    try {
      const mRes = await fetch(modelsUrl, { headers });
      const mData = await mRes.json().catch(() => ({}));
      const liveChat = (mData?.data || []).map((m) => m.id).filter((id) =>
        id && !/whisper|guard|orpheus|tts|embed|audio/i.test(id)
      );
      if (liveChat.length) {
        const res = await fetch(chatUrl, {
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
