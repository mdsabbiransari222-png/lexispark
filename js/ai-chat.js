// Spark AI Assistant: Hosted Server Proxy, Free-Tier Providers (Gemini, Meta Llama/Groq, OpenRouter, Ollama) + Direct AI Web Links
import { SFX } from './sfx.js';
import { analyzeWordDNA, findWordFamily, resolveClickableWord } from './morphology.js';

const PROVIDERS = {
  local: { name: 'Built-in Offline Tutor (60k+)', needsKey: false, needsBaseUrl: false, defaultModel: 'wiktionary-60k', defaultBaseUrl: '', keyUrl: '' },
  freeai: { name: 'FreeAI (OpenAI-Compatible Agent)', needsKey: true, needsBaseUrl: true, defaultModel: 'auto/coding:free', defaultBaseUrl: 'https://www.freeai.com/api/v1', keyUrl: 'https://www.freeai.com/settings/api' },
  custom: { name: 'Custom Free API Agent (OpenAI-Compatible)', needsKey: true, needsBaseUrl: true, defaultModel: 'auto', defaultBaseUrl: '', keyUrl: '' },
  server: { name: 'Hosted Cloud Proxy (/api/chat)', needsKey: false, needsBaseUrl: false, defaultModel: 'server-auto', defaultBaseUrl: '', keyUrl: '' },
  gemini: { name: 'Google Gemini (Free Tier + News)', needsKey: true, needsBaseUrl: false, defaultModel: 'gemini-helium', defaultBaseUrl: '', keyUrl: 'https://aistudio.google.com/apikey' },
  groq: { name: 'Groq Cloud (Free Tier)', needsKey: true, needsBaseUrl: false, defaultModel: 'openai/gpt-oss-120b', defaultBaseUrl: '', keyUrl: 'https://console.groq.com/keys' },
  openrouter: { name: 'OpenRouter (:free models)', needsKey: true, needsBaseUrl: false, defaultModel: 'meta-llama/llama-3.3-70b-instruct:free', defaultBaseUrl: '', keyUrl: 'https://openrouter.ai/keys' },
  ollama: { name: 'Local Ollama (Free & Offline)', needsKey: false, needsBaseUrl: false, defaultModel: 'llama3.2', defaultBaseUrl: '', keyUrl: '' }
};

function sanitizeModelForProvider(provider, model) {
  const m = (model || '').trim();
  const def = PROVIDERS[provider]?.defaultModel || '';
  if (!m) return def;
  const low = m.toLowerCase();
  if (provider === 'groq' && (low.includes('gemini') || low.includes('wordnet') || low.includes('wiktionary') || low === 'server-auto')) return def;
  if (provider === 'gemini' && (low.includes('llama') || low.includes('wordnet') || low.includes('wiktionary') || low === 'server-auto')) return def;
  if (provider === 'openrouter' && (low.includes('wordnet') || low.includes('wiktionary') || low === 'server-auto')) return def;
  if (provider === 'freeai' && (low.includes('wordnet') || low.includes('wiktionary') || low === 'server-auto')) return def;
  return m;
}

export function initAIChat(appApi) {
  const panel = document.getElementById('aiDrawer');
  const fab = document.getElementById('aiFab');
  const closeBtn = document.getElementById('aiCloseBtn');
  const settingsBtn = document.getElementById('aiSettingsToggle');
  const settingsBox = document.getElementById('aiSettingsBox');
  const providerSel = document.getElementById('aiProviderSelect');
  const baseUrlInput = document.getElementById('aiBaseUrlInput');
  const keyInput = document.getElementById('aiApiKeyInput');
  const modelInput = document.getElementById('aiModelInput');
  const webCheck = document.getElementById('aiWebSearchCheck');
  const saveCfgBtn = document.getElementById('aiSaveCfgBtn');
  const msgsBox = document.getElementById('aiMessages');
  const input = document.getElementById('aiChatInput');
  const sendBtn = document.getElementById('aiSendBtn');
  const micBtn = document.getElementById('aiMicBtn');

  const cfg = JSON.parse(localStorage.getItem('lexispark_ai_cfg') || '{"provider":"local","key":"","baseUrl":"https://www.freeai.com/api/v1","model":"gemini-helium","webSearch":true}');
  providerSel.value = PROVIDERS[cfg.provider] ? cfg.provider : 'local';
  cfg.provider = providerSel.value;
  cfg.model = sanitizeModelForProvider(cfg.provider, cfg.model);
  cfg.baseUrl = (cfg.baseUrl || PROVIDERS[cfg.provider].defaultBaseUrl || '').trim();
  keyInput.value = cfg.key || '';
  modelInput.value = cfg.model;
  if (baseUrlInput) baseUrlInput.value = cfg.baseUrl;
  if (webCheck) webCheck.checked = cfg.webSearch !== false;
  const history = [];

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
            ? '🔑 OpenRouter'
            : providerSel.value === 'freeai'
              ? '🔑 FreeAI Key'
              : '🔑 Gemini Key';
      } else {
        keyLink.classList.add('hidden');
      }
    }
    if (webCheck) webCheck.parentElement.classList.toggle('hidden', providerSel.value !== 'gemini' && providerSel.value !== 'server');
    modelInput.value = sanitizeModelForProvider(providerSel.value, modelInput.value);
    document.getElementById('aiProviderBadge').textContent = p.name.split(' (')[0];
  }
  syncSettingsUI();

  providerSel.onchange = () => {
    const p = PROVIDERS[providerSel.value];
    modelInput.value = p.defaultModel;
    if (baseUrlInput && p.defaultBaseUrl) baseUrlInput.value = p.defaultBaseUrl;
    syncSettingsUI();
  };

  saveCfgBtn.onclick = () => {
    SFX.click();
    cfg.provider = providerSel.value;
    cfg.key = keyInput.value.trim();
    cfg.baseUrl = baseUrlInput ? (baseUrlInput.value.trim() || PROVIDERS[cfg.provider].defaultBaseUrl || '') : '';
    cfg.model = sanitizeModelForProvider(cfg.provider, modelInput.value);
    cfg.webSearch = webCheck ? webCheck.checked : true;
    modelInput.value = cfg.model;
    if (baseUrlInput) baseUrlInput.value = cfg.baseUrl;
    localStorage.setItem('lexispark_ai_cfg', JSON.stringify(cfg));
    syncSettingsUI();
    settingsBox.classList.add('hidden');
    appendMsg('ai', `Switched to **${PROVIDERS[cfg.provider].name}** (\`${cfg.model}\`). Ask me anything — English speaking, grammar, complex comparisons, sentence building, or live agents!`);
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
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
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

function runGrammarCheck(sentence) {
  const s = (sentence || '').trim();
  if (!s) return null;
  const fixes = [];
  let corrected = s;

  const rules = [
    { rx: /\b(i|you|we|they|he|she)\s+(?:am|is|are|was|were)\s+(?:very\s+)?(exciting|boring|interesting|tiring|confusing|amazing|surprising|frightening|annoying|disappointing)\s+(to|about|with|at|in|by)\b/gi,
      fn: (m, subj, adj, prep) => {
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

  for (const r of rules) {
    corrected = corrected.replace(r.rx, r.fn);
  }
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

  // 1. Conversational greetings & quick help
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|yo|hola)\b/.test(clean) && clean.split(' ').length <= 4) {
    return {
      text: `Hey! I'm **Spark AI** (works individually offline with 60k+ words!). Ask me:\n• \`Explain "resilient" simply\`\n• \`Difference between affect and effect\`\n• \`Check my grammar: I am very exciting to learn\`\n• \`Make a sentence with prototype\`\n• \`Speak practice with look up\` or \`Quiz me on candid\`\n\nYou can also attach free API agents (like **FreeAI** at \`https://www.freeai.com/api/v1\` or any OpenAI-compatible agent) inside **⚙️ AI Settings**.`,
      actions: [{ label: `🎮 Open Arena`, run: () => appApi.goTab('arena') }]
    };
  }
  if (/\b(how are you|how's it going|how r u|how do you do)\b/.test(clean)) {
    return {
      text: `I'm doing great and ready to practice English with you offline! Try asking a comparison (\`compare big and huge\`), a grammar check (\`check my grammar: ...\`), or any word meaning.`,
      actions: []
    };
  }
  if (/\b(thank you|thanks|thx)\b/.test(clean)) {
    return { text: `You're welcome! Keep practicing — ask me about any word, sentence, or grammar rule anytime.`, actions: [] };
  }
  if (/^(who are you|what can you do|help)$/.test(clean)) {
    return {
      text: `I'm your standalone **Spark AI Coach** powered offline by **60,791+ Wiktionary & WordNet entries**.\n• **Compare words:** \`difference between say and tell\`\n• **Grammar check:** \`check my grammar: I am very exciting to learn\`\n• **Build sentences:** \`make a sentence with resilient\`\n• **Speaking roleplay:** \`speak practice with get over\`\n• **Quick quiz:** \`quiz me on prototype\`\n• **Attach free API agents:** Tap **⚙️** to connect **FreeAI** (\`https://www.freeai.com/api/v1\`), **Gemini**, **Groq**, **OpenRouter**, **Ollama**, or any custom OpenAI-compatible agent!`,
      actions: []
    };
  }

  // 2. Grammar checker (handles "Check my grammar: ..." quick chip & user sentences)
  const gramMatch = raw.match(/(?:check(?:\s+my)?\s+grammar|correct(?:\s+this(?:\s+sentence)?)?|fix(?:\s+this(?:\s+sentence)?)?|is\s+this\s+correct)\s*[:\-–]?\s*(.+)/i);
  if (gramMatch && gramMatch[1]?.trim()) {
    const res = runGrammarCheck(gramMatch[1].trim());
    if (res) {
      if (!res.fixes.length) {
        return {
          text: `**Grammar Check:** Your sentence looks clean!\n✅ “${res.original}”\n*(Tip: Attach **FreeAI** or another free API agent in ⚙️ for deep tone & style rewrites.)*`,
          actions: []
        };
      }
      return {
        text: `**Grammar Check:**\n• Original: *${res.original}*\n• Improved: **${res.corrected}**\n\n**Why:**\n${res.fixes.map((f) => `• ${f}`).join('\n')}`,
        actions: []
      };
    }
  }

  // 3. Compare / Difference between TWO words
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

  // 4. Extract target word/phrase (handles quoted words like Explain 'prototype' in super simple English!)
  let target = null;
  const quoted = raw.match(/['"“”]([a-z][a-z '\-]{0,30})['"“”]/i);
  if (quoted && quoted[1]) {
    const rq = resolveClickableWord(quoted[1].trim(), lex);
    if (rq && lex[rq]) target = rq;
  }

  const implicitCtx = /\b(it|this|this word|current word|its)\b/.test(clean) ||
    /^(explain simple|4 examples|dna|word family|synonyms|antonyms|examples|more examples|speak practice)$/.test(clean);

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
        const firstTok = cand.split(' ')[0];
        const r1 = resolveClickableWord(firstTok, lex);
        if (r1 && lex[r1]) { target = r1; break; }
        if (cand.split(' ').length === 1 && cand.length >= 2) {
          return {
            text: `I couldn't find **“${cand}”** offline yet. Check spelling, configure **Merriam-Webster keys** in Vault, or attach a free API agent in **⚙️ AI Settings**!`,
            actions: []
          };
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
      text: `I couldn't match a specific dictionary word there. Try:\n• \`Explain "prototype" simply\`\n• \`Difference between accept and except\`\n• \`Check my grammar: She have two books\`\n• \`Make a sentence with resilient\`\n\nFor open-ended complex reasoning, tap **⚙️** to attach **FreeAI** (\`https://www.freeai.com/api/v1\`) or any free API agent!`,
      actions: []
    };
  }

  const dna = analyzeWordDNA(w, lex);
  const fam = findWordFamily(w, appApi.getVocab());
  const actions = [
    { label: `🔍 Open "${w}"`, run: () => { appApi.goTab('pulse'); appApi.openWord(w); } },
    { label: `🎮 Play "${w}"`, run: () => { appApi.goTab('arena'); appApi.playWord(w); } }
  ];

  // Quick Prompt: Speak practice / mini-dialogue
  if (/speak|speaking|dialogue|conversation|roleplay/.test(clean)) {
    const meaning = (entry.m?.[0]?.[1] || 'this concept').replace(/\s*\([^)]*\)/g, '').trim();
    const ipa = entry.i?.[0] || `/${w}/`;
    return {
      text: `**Speaking Practice — “${w}”** (${ipa})\n**A:** Have you noticed how important **${w}** is lately?\n**B:** Definitely! It means *${meaning}*.\n**A:** Could you use **${w}** in your own sentence right now?\n**B:** Sure — I tried using **${w}** in a meeting this morning!\n\n*Tap **🔊 Read** below and shadow each line aloud twice.*`,
      actions
    };
  }

  // Quick Prompt: Explain simple
  if (/simple|easy|beginner|kid|eli5/.test(clean)) {
    return { text: formatSimpleWordCard(w, entry, dna), actions };
  }

  // Mini Quiz
  if (/\b(quiz|test me|challenge)\b/.test(clean)) {
    const def = (entry.m?.[0]?.[1] || 'core word').replace(/\s*\([^)]*\)/g, '').trim();
    const syn = entry.s?.[0];
    return {
      text: `**Quick Quiz — “${w}”**\nFill in the blank: *“${(entry.m?.[0]?.[2]?.[0] || `Using ${w} well makes your English sharper.`).replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\w*`, 'ig'), '_____')}”*\n**Clue:** ${def}${syn ? ` (similar to *${syn}*)` : ''}\n\nOpen Arena to play 19 interactive games with **${w}**!`,
      actions
    };
  }

  // Word forms / tense / plural
  if (/\b(tense|past|plural|conjugat|forms?|inflect)\b/.test(clean)) {
    const forms = (entry.f || []).map((f) => `• **${f[0]}** (${f[1]})`).join('\n');
    return {
      text: forms
        ? `**Word Forms for “${w}”:**\n${forms}`
        : `No irregular forms listed for **“${w}”** offline (${(entry.p || []).join(' · ')}).`,
      actions
    };
  }

  if (/family|root|dna|prefix|suffix|origin|etymology/.test(clean)) {
    const parts = [
      dna.prefix ? `Prefix \`${dna.prefix.part}\` (${dna.prefix.meaning})` : null,
      `Root \`${dna.core.part}\` (${dna.core.meaning})`,
      dna.suffix ? `Suffix \`${dna.suffix.part}\` (${dna.suffix.meaning})` : null
    ].filter(Boolean).join(' + ');
    const etymLine = entry.e ? `\n**Origin:** ${entry.e}` : '';
    const famLine = fam.members.length ? `\n**Word Family:** ${fam.members.slice(0, 6).join(', ')}` : '';
    return { text: `**Word DNA for “${w}”:** ${parts}.${etymLine}${famLine}`, actions };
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

  const baseUrls = {
    freeai: (cfg.baseUrl || 'https://www.freeai.com/api/v1').replace(/\/+$/, ''),
    custom: (cfg.baseUrl || '').replace(/\/+$/, ''),
    groq: 'https://api.groq.com/openai/v1',
    openrouter: 'https://openrouter.ai/api/v1',
    ollama: 'http://localhost:11434/v1'
  };
  const baseUrl = baseUrls[cfg.provider];
  if (!baseUrl) {
    throw new Error('Enter a valid OpenAI-compatible Base URL in ⚙️ AI Settings (e.g. https://www.freeai.com/api/v1).');
  }
  const chatUrl = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
  const modelsUrl = `${baseUrl.replace(/\/chat\/completions$/, '')}/models`;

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
  // Auto-discover active chat model if preset list returns 404/error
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
