import { SFX } from './sfx.js';
import { db } from './db.js';
import {
  analyzeWordDNA, getVerbForms, findWordFamily, getAnimatedCoreVisualSVG,
  getIdiomVisualSVG, getCollocations, getDifficultyTier
} from './morphology.js';
import { initAIChat } from './ai-chat.js';

let lexiconMap = {};
let vocabKeys = [];
let phrasesList = [];
let currentWord = 'get';
let currentTab = 'pulse';
let currentEntry = null;
let gameScore = 0;
let currentGameMode = 'dna-split';
let audioUrls = { us: null, uk: null };
let blitzTimer = null;
let deferredInstallPrompt = null;

const $ = (id) => document.getElementById(id);

// --- INIT ---
async function init() {
  registerSW();
  initPWAInstall();
  initThemeAndSFX();
  initNetworkMonitor();
  bindEvents();
  await checkReviewReminder();
  await loadPhrases();
  await loadLexicon50k();
  initStreakAndWOTD();
  analyzeReaderText();
  await lookupWord('get', false);
  await refreshVaultStats();
  initAIChat({
    getContext: () => ({
      tab: currentTab,
      word: currentWord,
      summary: currentEntry?.m?.[0]?.[1] || ''
    }),
    getEntry: (w) => lexiconMap[w],
    getLexicon: () => lexiconMap,
    getVocab: () => vocabKeys,
    hasWord: (w) => Boolean(lexiconMap[w]),
    openWord: (w) => lookupWord(w, true),
    playWord: (w) => loadArenaWord(w),
    goTab: (t) => switchTab(t),
    speak: (t, l) => speakWord(t, l)
  });
}

function initPWAInstall() {
  const btn = $('installBtn');
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    btn.classList.remove('hidden');
  });

  if (isIOS && !isStandalone) {
    btn.classList.remove('hidden');
    btn.textContent = '📲 Add to Phone';
  }

  btn.onclick = async () => {
    SFX.click();
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const res = await deferredInstallPrompt.userChoice;
      if (res.outcome === 'accepted') btn.classList.add('hidden');
      deferredInstallPrompt = null;
    } else if (isIOS) {
      alert('To install LEXISPARK on iPhone/iPad:\n1. Tap the Share button (↑) in Safari.\n2. Scroll and tap "Add to Home Screen".');
    } else {
      alert('Look for the Install icon in your browser address bar, or open the browser menu → "Install LEXISPARK".');
    }
  };
}

function registerSW() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function initThemeAndSFX() {
  const savedTheme = localStorage.getItem('lexispark_theme') || 'dark';
  if (savedTheme === 'light') document.documentElement.classList.add('light');
  $('themeBtn').textContent = savedTheme === 'light' ? '☀️ Light' : '🌙 Dark';

  const savedSfx = localStorage.getItem('lexispark_sfx');
  SFX.enabled = savedSfx !== 'false';
  $('sfxBtn').textContent = SFX.enabled ? '🔊 SFX On' : '🔇 Muted';
}

function initNetworkMonitor() {
  const update = () => {
    const on = navigator.onLine;
    $('netDot').style.background = on ? 'var(--success)' : 'var(--warning)';
    $('netText').textContent = on ? 'Online' : 'Offline';
  };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}

async function checkReviewReminder() {
  const meta = await db.get('meta', 'lastActive');
  const now = Date.now();
  if (meta && now - meta.ts >= 14 * 3600 * 1000 && now - meta.ts <= 24 * 3600 * 1000) {
    $('reviewBanner').classList.remove('hidden');
  }
  await db.put('meta', { k: 'lastActive', ts: now });
}

async function loadPhrases() {
  try {
    const res = await fetch('./data/phrases.json');
    phrasesList = await res.json();
    renderIdioms('');
  } catch {}
}

async function loadLexicon50k() {
  try {
    const res = await fetch('./data/lexicon-50k.json');
    lexiconMap = await res.json();
    vocabKeys = Object.keys(lexiconMap);
    $('packStatusPill').textContent = `${vocabKeys.length.toLocaleString()} Offline`;

    // Seed IndexedDB in background if not already seeded
    const existingCount = await db.count('words');
    if (existingCount < 1000) {
      seedIndexedDB(vocabKeys);
    } else {
      const savedOnline = await db.getAll('words');
      for (const item of savedOnline) {
        if (!lexiconMap[item.w]) {
          lexiconMap[item.w] = item.d;
          vocabKeys.push(item.w);
        }
      }
    }
  } catch (e) {
    $('packStatusPill').textContent = 'Offline Cache';
  }
}

async function seedIndexedDB(keys) {
  const chunkSize = 2000;
  for (let i = 0; i < keys.length; i += chunkSize) {
    const slice = keys.slice(i, i + chunkSize).map((w) => ({ w, d: lexiconMap[w] }));
    await db.bulkPutWords(slice);
    await new Promise((r) => setTimeout(r, 15));
  }
  refreshVaultStats();
}

// --- EVENTS ---
function bindEvents() {
  $('themeBtn').onclick = () => {
    SFX.click();
    const isLight = document.documentElement.classList.toggle('light');
    localStorage.setItem('lexispark_theme', isLight ? 'light' : 'dark');
    $('themeBtn').textContent = isLight ? '☀️ Light' : '🌙 Dark';
  };

  $('sfxBtn').onclick = () => {
    SFX.enabled = !SFX.enabled;
    localStorage.setItem('lexispark_sfx', String(SFX.enabled));
    $('sfxBtn').textContent = SFX.enabled ? '🔊 SFX On' : '🔇 Muted';
    if (SFX.enabled) SFX.click();
  };

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.onclick = () => switchTab(btn.dataset.tab);
  });

  $('searchGoBtn').onclick = () => handleSearchInput($('searchInput').value);
  $('searchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSearchInput($('searchInput').value);
  });
  $('searchInput').addEventListener('input', (e) => updateSuggestions(e.target.value));
  $('micBtn').onclick = startVoiceTyping;

  document.querySelectorAll('.quick-chip').forEach((chip) => {
    chip.onclick = () => {
      $('searchInput').value = chip.dataset.word;
      handleSearchInput(chip.dataset.word);
    };
  });

  $('speakUsBtn').onclick = () => speakWord(currentWord, 'en-US');
  $('speakUkBtn').onclick = () => speakWord(currentWord, 'en-GB');
  $('verbToggleBtn').onclick = () => {
    SFX.click();
    const d = $('verbFormsDrawer');
    const hidden = d.classList.toggle('hidden');
    $('verbChevron').textContent = hidden ? '▾' : '▴';
  };

  $('practiceWordBtn').onclick = () => {
    switchTab('arena');
    loadArenaWord(currentWord);
  };

  $('saveNoteBtn').onclick = saveBookNote;
  $('idiomSearchInput').addEventListener('input', (e) => renderIdioms(e.target.value));
  document.querySelectorAll('.idiom-chip').forEach((c) => {
    c.onclick = () => {
      SFX.click();
      $('idiomSearchInput').value = c.dataset.filter;
      renderIdioms(c.dataset.filter);
    };
  });

  document.querySelectorAll('.gmode-btn').forEach((b) => {
    b.onclick = () => selectGameMode(b.dataset.mode);
  });

  $('arenaLoadBtn').onclick = () => {
    const w = $('arenaCustomInput').value.trim().toLowerCase();
    if (w) loadArenaWord(w);
  };
  $('arenaCustomInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const w = $('arenaCustomInput').value.trim().toLowerCase();
      if (w) loadArenaWord(w);
    }
  });

  $('sim15hBtn').onclick = () => {
    SFX.click();
    $('reviewBanner').classList.remove('hidden');
  };
  $('bannerDismissBtn').onclick = () => $('reviewBanner').classList.add('hidden');
  $('bannerPlayBtn').onclick = () => {
    $('reviewBanner').classList.add('hidden');
    switchTab('arena');
  };
  $('clearHistoryBtn').onclick = async () => {
    SFX.click();
    await db.clear('history');
    await refreshVaultStats();
  };
  $('exportCsvBtn').onclick = exportCardsCSV;
  $('readerAnalyzeBtn').onclick = () => { SFX.click(); analyzeReaderText(); };
  $('readerSpeakBtn').onclick = () => speakWord($('readerInput').value, 'en-US');
  $('readerSampleBtn').onclick = () => {
    SFX.click();
    $('readerInput').value = 'An authoritative mentor does not give up easily. Even when ideas seem incomprehensible, patience helps you break the ice and learn unforgettable lessons.';
    analyzeReaderText();
  };
}

function switchTab(tab) {
  SFX.click();
  currentTab = tab;
  if (blitzTimer) { clearInterval(blitzTimer); blitzTimer = null; }
  ['pulse', 'idioms', 'reader', 'arena', 'vault'].forEach((t) => {
    $('tab-' + t).classList.toggle('hidden', t !== tab);
  });
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.className = b.dataset.tab === tab ? 'btn btn-primary tab-btn' : 'btn tab-btn';
  });
  if (tab === 'vault') refreshVaultStats();
  if (tab === 'arena') {
    $('arenaWordLabel').textContent = currentWord;
    selectGameMode(currentGameMode);
  }
}

// --- VOICE TYPING & FUZZY SUGGESTIONS ---
function startVoiceTyping() {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) {
    $('suggestLabel').textContent = '🎤 Voice not supported in this browser — try typing!';
    $('suggestBar').classList.remove('hidden');
    return;
  }
  const rec = new Rec();
  rec.lang = 'en-US';
  rec.interimResults = false;
  $('micBtn').classList.add('mic-listening');
  rec.onresult = (e) => {
    $('micBtn').classList.remove('mic-listening');
    const spoken = e.results[0][0].transcript.trim();
    $('searchInput').value = spoken;
    updateSuggestions(spoken, true);
    handleSearchInput(spoken);
  };
  rec.onerror = () => $('micBtn').classList.remove('mic-listening');
  rec.onend = () => $('micBtn').classList.remove('mic-listening');
  rec.start();
}

function editDist(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

function updateSuggestions(raw, isVoice = false) {
  const q = (raw || '').trim().toLowerCase();
  if (!q || q.includes(' ') || lexiconMap[q]) {
    $('suggestBar').classList.add('hidden');
    return;
  }
  const prefixMatches = [];
  const fuzzyMatches = [];
  const limit = Math.min(vocabKeys.length, 15000);
  for (let i = 0; i < limit; i++) {
    const w = vocabKeys[i];
    if (w.startsWith(q)) prefixMatches.push(w);
    else if (q.length >= 3 && Math.abs(w.length - q.length) <= 2) {
      const d = editDist(q, w);
      if (d <= 2) fuzzyMatches.push({ w, d });
    }
    if (prefixMatches.length >= 5) break;
  }
  fuzzyMatches.sort((a, b) => a.d - b.d);
  const picks = [...new Set([...prefixMatches, ...fuzzyMatches.map((x) => x.w)])].slice(0, 5);
  if (!picks.length) {
    $('suggestBar').classList.add('hidden');
    return;
  }
  $('suggestLabel').textContent = isVoice ? '🎤 Voice possibilities:' : 'Did you mean:';
  $('suggestChips').innerHTML = picks.map((w) => `<button class="pill" data-pick="${w}">${w}</button>`).join('');
  $('suggestChips').querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      $('searchInput').value = b.dataset.pick;
      handleSearchInput(b.dataset.pick);
    };
  });
  $('suggestBar').classList.remove('hidden');
}

// --- SEARCH & ONLINE AUTO-SAVE ---
async function handleSearchInput(raw) {
  const q = (raw || '').trim().toLowerCase();
  if (!q) return;
  SFX.click();
  $('suggestBar').classList.add('hidden');

  // Check if input matches a phrase/idiom
  const phraseMatch = phrasesList.find((p) => q === p.phrase || q.includes(p.phrase));
  if (phraseMatch && q.includes(' ')) {
    switchTab('idioms');
    $('idiomSearchInput').value = phraseMatch.phrase;
    renderIdioms(phraseMatch.phrase);
    return;
  }

  // Sentence extraction: pick longest known word in sentence
  let target = q;
  if (q.includes(' ')) {
    const tokens = q.replace(/[^a-z\s]/g, '').split(/\s+/).filter((t) => lexiconMap[t]);
    tokens.sort((a, b) => b.length - a.length);
    if (tokens.length) {
      target = tokens[0];
      $('sentenceNoticeText').innerHTML = `✨ Caught <strong>“${target}”</strong> from your sentence.`;
      $('sentenceNotice').classList.remove('hidden');
    }
  } else {
    $('sentenceNotice').classList.add('hidden');
  }

  await lookupWord(target, true);
}

async function lookupWord(word, recordHistory = true) {
  const w = word.toLowerCase();
  currentWord = w;
  $('searchInput').value = w;

  let entry = lexiconMap[w] || (await db.get('words', w))?.d || null;
  let sourceLabel = 'Princeton WordNet 3.1 (50k Offline)';
  audioUrls = { us: null, uk: null };

  // Online Auto-Save if missing or to enrich audio/IPA
  if (navigator.onLine) {
    try {
      const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w)}`);
      if (res.ok) {
        const data = await res.json();
        const first = data[0];
        if (first?.phonetics) {
          for (const ph of first.phonetics) {
            if (ph.audio?.includes('-us')) audioUrls.us = ph.audio;
            if (ph.audio?.includes('-uk')) audioUrls.uk = ph.audio;
          }
        }
        if (!entry && first?.meanings) {
          const pos = [], meanings = [], syns = new Set(), ants = new Set();
          for (const m of first.meanings) {
            if (!pos.includes(m.partOfSpeech)) pos.push(m.partOfSpeech);
            for (const d of m.definitions.slice(0, 3)) {
              meanings.push([m.partOfSpeech, d.definition, d.example ? [d.example] : []]);
              (d.synonyms || []).forEach((s) => syns.add(s));
              (d.antonyms || []).forEach((a) => ants.add(a));
            }
          }
          entry = { p: pos, m: meanings.slice(0, 6), s: [...syns].slice(0, 6), a: [...ants].slice(0, 5) };
          lexiconMap[w] = entry;
          await db.put('words', { w, d: entry });
          sourceLabel = 'Wiktionary API (Auto-Saved Offline)';
        }
      }
    } catch {}
  }

  if (!entry) {
    $('wordTitle').textContent = w;
    $('quickSnapGrid').innerHTML = `<div class="subcard" style="padding:10px;font-size:13px;">Word not found in 52k offline pack. Connect online to auto-fetch & save it!</div>`;
    $('rankedSensesList').innerHTML = '';
    return;
  }

  currentEntry = entry;
  if (recordHistory) {
    const prev = (await db.get('history', w)) || { w, count: 0, ts: Date.now(), mastered: false };
    prev.count += 1;
    prev.ts = Date.now();
    await db.put('history', prev);
  }

  const hist = await db.get('history', w);
  $('searchCountPill').textContent = `Searched ${hist?.count || 1}×`;
  $('entrySourceText').textContent = navigator.onLine ? 'Online · Saved Offline' : '50k Offline Mode';
  $('sourceLabel').textContent = sourceLabel;
  $('wordTitle').textContent = w;
  $('bookMarkWord').textContent = w;
  $('wordPosTag').textContent = (entry.p || ['word']).join(' · ');
  const rankIdx = vocabKeys.indexOf(w);
  const tier = getDifficultyTier(rankIdx);
  $('wordTierTag').textContent = tier.label;
  $('wordTierTag').style.color = tier.color;
  $('wordTierTag').style.borderColor = tier.color;
  $('usIpa').textContent = `/${w}/`;
  $('ukIpa').textContent = `/${w}/`;

  renderHeroVisual(w, entry);
  renderVerbSection(w, entry.p || []);
  renderQuickSnap(entry);
  renderWordDNA(w);
  renderMindWeb(w, entry);
  renderWordSpectrum(entry);
  renderCollocations(w, entry);
  renderShadowing(w, entry);
  renderRankedSenses(entry);
  renderWordFamily(w);
  await renderSavedNotes(w);
  await refreshVaultStats();
  if (navigator.onLine && !['apple', 'dog', 'cat'].includes(w) && !w.startsWith('author') && entry.p?.[0] === 'noun') {
    fetchWikiThumbnail(w);
  }
}

async function fetchWikiThumbnail(w) {
  try {
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(w)}`);
    if (!res.ok) return;
    const data = await res.json();
    const imgUrl = data?.thumbnail?.source;
    if (imgUrl && currentWord === w) {
      $('heroVisualBox').innerHTML = getAnimatedCoreVisualSVG(w, currentEntry, imgUrl);
    }
  } catch {}
}

function renderHeroVisual(w, entry) {
  $('heroVisualBox').innerHTML = getAnimatedCoreVisualSVG(w, entry);
}

function renderWordFamily(w) {
  const { root, members } = findWordFamily(w, vocabKeys);
  const card = $('wordFamilyCard');
  if (!members.length) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
      <span style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted);">🌳 Word Family (Root: <span style="color:var(--primary);">${root}</span>)</span>
      <span style="font-size:11px;color:var(--muted);">${members.length} related words in 52k pack</span>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:6px;">
      ${members.map((fw) => `<button class="pill fam-jump" data-jump="${fw}" style="border-color:rgba(99,102,241,0.4);">${fw}</button>`).join('')}
    </div>`;
  card.querySelectorAll('.fam-jump').forEach((b) => {
    b.onclick = () => lookupWord(b.dataset.jump, true);
  });
}

function renderVerbSection(w, posList) {
  const vData = getVerbForms(w, posList);
  const btn = $('verbToggleBtn');
  const drawer = $('verbFormsDrawer');
  if (!vData) {
    btn.classList.add('hidden');
    drawer.classList.add('hidden');
    return;
  }
  btn.classList.remove('hidden');
  $('verbTypeLabel').textContent = vData.type;
  $('verbRuleNote').textContent = vData.note;
  $('verbFormsGrid').innerHTML = vData.forms.map((f) => `
    <div class="card" style="padding:10px;display:flex;flex-direction:column;justify-content:space-between;gap:6px;">
      <div>
        <div style="font-size:11px;color:var(--muted);">${f.label}</div>
        <div style="font-weight:700;font-size:13px;margin-top:2px;">${f.value}</div>
      </div>
      <div style="display:flex;gap:4px;">
        <button class="pill vf-play" data-say="${f.speak}" data-lang="${f.lang}" style="font-size:11px;color:var(--primary);">🔊 Play</button>
        ${f.ukSpeak ? `<button class="pill vf-play" data-say="${f.ukSpeak}" data-lang="en-GB" style="font-size:11px;color:var(--warning);">🔊 UK</button>` : ''}
      </div>
    </div>`).join('');
  $('verbFormsGrid').querySelectorAll('.vf-play').forEach((b) => {
    b.onclick = () => speakWord(b.dataset.say, b.dataset.lang);
  });
}

function renderQuickSnap(entry) {
  const phrases = (entry.m || []).slice(0, 3).map((m) => m[1].split(';')[0].slice(0, 56));
  $('quickSnapGrid').innerHTML = phrases.map((p, i) => `
    <div class="card" style="padding:10px;font-size:13px;font-weight:600;display:flex;gap:8px;align-items:flex-start;">
      <span style="color:var(--primary);font-weight:800;">${i + 1}.</span>
      <span>${p}</span>
    </div>`).join('');
}

function renderWordDNA(w) {
  const dna = analyzeWordDNA(w, lexiconMap);
  const blocks = [];
  if (dna.prefix) {
    blocks.push(`<div class="subcard" style="padding:12px;border-color:rgba(56,189,248,0.45);background:rgba(56,189,248,0.08);">
      <div style="font-size:11px;font-weight:800;color:var(--sky);text-transform:uppercase;">Prefix</div>
      <div style="font-size:18px;font-weight:800;margin:2px 0;">${dna.prefix.part}</div>
      <div style="font-size:12px;color:var(--muted);">${dna.prefix.meaning}</div>
    </div>`);
  }
  blocks.push(`<div class="subcard" style="padding:12px;border-color:rgba(99,102,241,0.5);background:rgba(99,102,241,0.12);">
    <div style="font-size:11px;font-weight:800;color:#818cf8;text-transform:uppercase;">Core / Root</div>
    <div style="font-size:18px;font-weight:800;margin:2px 0;">${dna.core.part}</div>
    <div style="font-size:12px;color:var(--muted);">${dna.core.meaning}</div>
  </div>`);
  if (dna.suffix) {
    blocks.push(`<div class="subcard" style="padding:12px;border-color:rgba(245,158,11,0.45);background:rgba(245,158,11,0.08);">
      <div style="font-size:11px;font-weight:800;color:var(--warning);text-transform:uppercase;">Suffix</div>
      <div style="font-size:18px;font-weight:800;margin:2px 0;">${dna.suffix.part}</div>
      <div style="font-size:12px;color:var(--muted);">${dna.suffix.meaning}</div>
    </div>`);
  }
  $('wordDnaCard').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <span style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted);">🧬 Word DNA</span>
      <span style="font-size:11px;color:var(--primary);">${blocks.length === 1 ? 'Pure Root' : 'Prefix / Root / Suffix'}</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">${blocks.join('')}</div>`;
}

function renderMindWeb(w, entry) {
  const syns = (entry.s || []).slice(0, 3);
  const ants = (entry.a || []).slice(0, 2);
  $('mindWebBox').innerHTML = `
    <svg viewBox="0 0 640 190" style="width:100%;min-width:460px;height:175px;">
      ${syns.map((_, i) => `<line x1="320" y1="95" x2="105" y2="${34 + i * 60}" stroke="#10b981" stroke-width="2" stroke-opacity="0.5"/>`).join('')}
      ${ants.map((_, i) => `<line x1="320" y1="95" x2="535" y2="${48 + i * 75}" stroke="#f43f5e" stroke-width="2" stroke-dasharray="4 3" stroke-opacity="0.6"/>`).join('')}
      <rect x="250" y="69" width="140" height="52" rx="14" fill="#6366f1"/>
      <text x="320" y="96" text-anchor="middle" fill="#fff" font-size="16" font-weight="800">${w}</text>
      <text x="320" y="113" text-anchor="middle" fill="#e0e7ff" font-size="11">${(entry.p || []).join(' · ')}</text>
      ${syns.map((s, i) => `<g class="map-node" data-jump="${s}"><rect x="25" y="${17 + i * 60}" width="135" height="34" rx="10" fill="#10b981" fill-opacity="0.18" stroke="#10b981" stroke-width="1.5"/><text x="92" y="${38 + i * 60}" text-anchor="middle" fill="currentColor" font-size="12" font-weight="700">≈ ${s}</text></g>`).join('')}
      ${ants.map((a, i) => `<g class="map-node" data-jump="${a}"><rect x="480" y="${31 + i * 75}" width="135" height="34" rx="10" fill="#f43f5e" fill-opacity="0.18" stroke="#f43f5e" stroke-width="1.5"/><text x="547" y="${52 + i * 75}" text-anchor="middle" fill="currentColor" font-size="12" font-weight="700">≠ ${a}</text></g>`).join('')}
    </svg>`;
  $('mindWebBox').querySelectorAll('.map-node').forEach((n) => {
    n.onclick = () => lookupWord(n.dataset.jump, true);
  });
}

function renderWordSpectrum(entry) {
  const syns = entry.s || [], ants = entry.a || [];
  $('wordSpectrumCard').innerHTML = `
    <span style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted);">🎨 Word Spectrum</span>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
      <div class="subcard" style="padding:12px;border-color:rgba(16,185,129,0.35);background:rgba(16,185,129,0.06);">
        <div style="font-size:12px;font-weight:700;color:var(--success);margin-bottom:8px;">● Closest (Synonyms)</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${syns.length ? syns.map((s) => `<button class="pill spec-jump" data-jump="${s}" style="border-color:rgba(16,185,129,0.4);color:var(--success);">${s}</button>`).join('') : '<span style="font-size:12px;color:var(--muted);">None listed</span>'}
        </div>
      </div>
      <div class="subcard" style="padding:12px;border-color:rgba(244,63,94,0.35);background:rgba(244,63,94,0.06);">
        <div style="font-size:12px;font-weight:700;color:var(--error);margin-bottom:8px;">● Opposite (Antonyms)</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${ants.length ? ants.map((a) => `<button class="pill spec-jump" data-jump="${a}" style="border-color:rgba(244,63,94,0.4);color:var(--error);">≠ ${a}</button>`).join('') : '<span style="font-size:12px;color:var(--muted);">None listed</span>'}
        </div>
      </div>
    </div>`;
  $('wordSpectrumCard').querySelectorAll('.spec-jump').forEach((b) => {
    b.onclick = () => lookupWord(b.dataset.jump, true);
  });
}

function linkifyText(txt) {
  return txt.replace(/\b([a-zA-Z]{4,})\b/g, (m) =>
    lexiconMap[m.toLowerCase()] ? `<span class="tap-word" data-tap="${m.toLowerCase()}">${m}</span>` : m
  );
}

function renderRankedSenses(entry) {
  const meanings = entry.m || [];
  const counts = {};
  meanings.forEach((m) => { counts[m[0]] = (counts[m[0]] || 0) + 1; });

  $('posFilterBar').innerHTML = `<button class="pill pos-pill" data-pos="all" style="background:var(--primary);color:#fff;">All (${meanings.length})</button>` +
    Object.entries(counts).map(([p, c]) => `<button class="pill pos-pill" data-pos="${p}">${p} (${c})</button>`).join('');

  $('posFilterBar').querySelectorAll('.pos-pill').forEach((b) => {
    b.onclick = () => {
      SFX.click();
      const target = b.dataset.pos;
      document.querySelectorAll('.sense-card').forEach((c) => c.classList.toggle('hidden', target !== 'all' && c.dataset.pos !== target));
    };
  });

  $('rankedSensesList').innerHTML = meanings.map((m, idx) => `
    <div class="card sense-card" data-pos="${m[0]}" style="padding:14px;display:flex;flex-direction:column;gap:8px;">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span style="width:24px;height:24px;border-radius:50%;background:var(--primary);color:#fff;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;">${idx + 1}</span>
        <span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px;background:rgba(99,102,241,0.16);color:#818cf8;text-transform:uppercase;">${m[0]}</span>
      </div>
      <div style="font-size:14px;line-height:1.5;padding-left:32px;">${linkifyText(m[1])}</div>
      ${m[2]?.length ? `<div style="padding-left:32px;display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--muted);">
        ${m[2].map((ex) => `<div style="padding-left:10px;border-left:2px solid rgba(99,102,241,0.45);">“${linkifyText(ex)}”</div>`).join('')}
      </div>` : ''}
    </div>`).join('');

  $('rankedSensesList').querySelectorAll('.tap-word').forEach((el) => {
    el.onclick = () => lookupWord(el.dataset.tap, true);
  });
}

// --- SPEECH & BOOK MARKS ---
function speakWord(text, lang = 'en-US') {
  SFX.click();
  const status = $('audioStatus');
  status.textContent = `🔊 ${text} (${lang === 'en-US' ? 'US' : 'UK'})`;
  status.classList.remove('hidden');

  const url = lang === 'en-US' ? audioUrls.us : audioUrls.uk;
  if (url && navigator.onLine && text === currentWord) {
    const a = new Audio(url);
    a.play().catch(() => fallbackSpeak(text, lang));
    a.onended = () => status.classList.add('hidden');
    return;
  }
  fallbackSpeak(text, lang);
}

function fallbackSpeak(text, lang) {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const voices = window.speechSynthesis.getVoices();
    const v = voices.find((x) => x.lang?.toLowerCase().startsWith(lang.toLowerCase()));
    if (v) u.voice = v;
    u.onend = () => $('audioStatus').classList.add('hidden');
    window.speechSynthesis.speak(u);
  }
  setTimeout(() => $('audioStatus').classList.add('hidden'), 1500);
}

async function renderSavedNotes(w) {
  const rec = await db.get('notes', w);
  const items = rec?.items || [];
  $('savedNotesList').innerHTML = items.length
    ? items.map((n, i) => `
      <div class="subcard" style="padding:10px;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
        <div><div>${n.text}</div>${n.source ? `<div style="color:var(--primary);font-size:11px;margin-top:4px;">— ${n.source}</div>` : ''}</div>
        <button class="pill del-note" data-idx="${i}" style="font-size:11px;">✕</button>
      </div>`).join('')
    : `<div style="color:var(--muted);font-style:italic;">No book notes saved for “${w}” yet.</div>`;
  $('savedNotesList').querySelectorAll('.del-note').forEach((b) => {
    b.onclick = async () => {
      items.splice(Number(b.dataset.idx), 1);
      await db.put('notes', { w, items });
      renderSavedNotes(w);
    };
  });
}

async function saveBookNote() {
  const text = $('noteTextInput').value.trim();
  const source = $('noteSourceInput').value.trim();
  if (!text) return;
  SFX.success();
  const rec = (await db.get('notes', currentWord)) || { w: currentWord, items: [] };
  rec.items.unshift({ text, source: source || 'Personal Note' });
  await db.put('notes', rec);
  $('noteTextInput').value = '';
  $('noteSourceInput').value = '';
  renderSavedNotes(currentWord);
}

function initStreakAndWOTD() {
  const today = new Date().toISOString().slice(0, 10);
  const saved = JSON.parse(localStorage.getItem('lexispark_streak') || '{"last":"","count":0}');
  if (saved.last !== today) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    saved.count = saved.last === yesterday ? saved.count + 1 : 1;
    saved.last = today;
    localStorage.setItem('lexispark_streak', JSON.stringify(saved));
  }
  $('streakPill').textContent = `🔥 ${saved.count}-Day Streak`;

  const wotdPool = ['gratitude', 'resilient', 'authoritative', 'empathy', 'curiosity', 'unforgettable', 'momentum'];
  const dayNum = Math.floor(Date.now() / 86400000);
  const pick = wotdPool.find((x, i) => i === dayNum % wotdPool.length && lexiconMap[x]) || 'gratitude';
  $('wotdBtn').textContent = pick;
  $('wotdMeaning').textContent = lexiconMap[pick]?.m?.[0]?.[1]?.slice(0, 68) || '';
  $('wotdBtn').onclick = () => lookupWord(pick, true);
}

function renderCollocations(w, entry) {
  const list = getCollocations(w, entry);
  $('collocationsCard').innerHTML = `
    <span style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted);">🤝 Collocations &amp; Prepositions</span>
    <div style="display:flex;flex-wrap:wrap;gap:6px;">
      ${list.length ? list.map((c) => `<span class="pill" style="border-color:rgba(99,102,241,0.35);">${c}</span>`).join('') : '<span style="font-size:12px;color:var(--muted);">Common pairing examples appear here.</span>'}
    </div>`;
}

function renderShadowing(w, entry) {
  const sentence = entry?.m?.[0]?.[2]?.[0] || `I use the word ${w} every day.`;
  $('shadowingCard').innerHTML = `
    <span style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted);">🗣️ Speaking Shadowing</span>
    <div style="font-size:13px;font-weight:600;">“${sentence}”</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button id="shadowListenBtn" class="pill">🔊 Listen</button>
      <button id="shadowSpeakBtn" class="pill" style="border-color:var(--primary);color:var(--primary);">🎤 Repeat Sentence</button>
    </div>
    <div id="shadowResult" class="hidden" style="font-size:12px;"></div>`;
  $('shadowListenBtn').onclick = () => speakWord(sentence, 'en-US');
  $('shadowSpeakBtn').onclick = () => {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) {
      $('shadowResult').classList.remove('hidden');
      $('shadowResult').textContent = 'Voice recognition unavailable in this browser.';
      return;
    }
    const rec = new Rec();
    rec.lang = 'en-US';
    $('shadowSpeakBtn').classList.add('mic-listening');
    rec.onresult = (e) => {
      $('shadowSpeakBtn').classList.remove('mic-listening');
      const spoken = e.results[0][0].transcript.toLowerCase();
      const targetWords = sentence.toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/).filter(Boolean);
      const spokenSet = new Set(spoken.replace(/[^a-z\s]/g, '').split(/\s+/));
      const matched = targetWords.filter((tw) => spokenSet.has(tw)).length;
      const pct = Math.round((matched / Math.max(1, targetWords.length)) * 100);
      const highlighted = targetWords.map((tw) =>
        `<span style="color:${spokenSet.has(tw) ? 'var(--success)' : 'var(--warning)'};font-weight:700;">${tw}</span>`
      ).join(' ');
      $('shadowResult').classList.remove('hidden');
      $('shadowResult').innerHTML = `Score: <strong>${pct}%</strong> · ${highlighted}`;
      if (pct >= 70) SFX.success();
    };
    rec.onerror = () => $('shadowSpeakBtn').classList.remove('mic-listening');
    rec.onend = () => $('shadowSpeakBtn').classList.remove('mic-listening');
    rec.start();
  };
}

function analyzeReaderText() {
  const txt = ($('readerInput').value || '').trim();
  if (!txt) return;
  const html = txt.replace(/\b([a-zA-Z]{3,})\b/g, (m) => {
    const low = m.toLowerCase();
    return lexiconMap[low] ? `<span class="tap-word reader-tok" data-w="${low}">${m}</span>` : m;
  });
  $('readerOutput').innerHTML = html;
  $('readerOutput').querySelectorAll('.reader-tok').forEach((el) => {
    el.onclick = () => {
      SFX.click();
      const w = el.dataset.w;
      const entry = lexiconMap[w];
      const dna = analyzeWordDNA(w, lexiconMap);
      const popup = $('readerPopup');
      popup.classList.remove('hidden');
      popup.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div style="font-weight:800;font-size:16px;">${w} <span style="font-size:12px;color:var(--primary);">(${(entry.p || []).join(' · ')})</span></div>
          <div style="display:flex;gap:6px;">
            <button class="pill r-say">🔊</button>
            <button class="pill r-save" style="border-color:var(--success);color:var(--success);">📖 Save to Book Marks</button>
            <button class="pill r-open" style="border-color:var(--primary);color:var(--primary);">🔍 Full Entry</button>
          </div>
        </div>
        <div style="font-size:13px;">${entry.m?.[0]?.[1] || ''}</div>
        ${(dna.prefix || dna.suffix) ? `<div style="font-size:12px;color:var(--muted);">🧬 DNA: ${dna.prefix ? dna.prefix.part + ' + ' : ''}${dna.core.part}${dna.suffix ? ' + ' + dna.suffix.part : ''}</div>` : ''}`;
      popup.querySelector('.r-say').onclick = () => speakWord(w, 'en-US');
      popup.querySelector('.r-open').onclick = () => { switchTab('pulse'); lookupWord(w, true); };
      popup.querySelector('.r-save').onclick = async () => {
        SFX.success();
        const rec = (await db.get('notes', w)) || { w, items: [] };
        rec.items.unshift({ text: txt.slice(0, 180), source: 'Story Reader' });
        await db.put('notes', rec);
        popup.querySelector('.r-save').textContent = '✓ Saved!';
      };
    };
  });
}

async function exportCardsCSV() {
  SFX.click();
  const hist = await db.getAll('history');
  const notes = await db.getAll('notes');
  const noteMap = new Map(notes.map((n) => [n.w, n.items.map((i) => i.text).join(' | ')]));
  const rows = [['Word', 'Searches', 'Mastered', 'Definition', 'SavedNotes']];
  for (const h of hist) {
    const def = (lexiconMap[h.w]?.m?.[0]?.[1] || '').replace(/"/g, '""');
    const note = (noteMap.get(h.w) || '').replace(/"/g, '""');
    rows.push([h.w, h.count, h.mastered ? 'Yes' : 'No', `"${def}"`, `"${note}"`]);
  }
  const blob = new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'lexispark-cards.csv';
  a.click();
}

// --- IDIOMS ---
function renderIdioms(filter) {
  const q = (filter || '').trim().toLowerCase();
  const list = phrasesList.filter((p) => !q || p.phrase.toLowerCase().includes(q) || p.type.toLowerCase().includes(q) || p.meanings.some((m) => m.meaning.toLowerCase().includes(q)));
  $('idiomsList').innerHTML = list.map((p) => `
    <div class="card" style="padding:16px;display:flex;flex-direction:column;gap:10px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <div style="font-weight:800;font-size:16px;">${p.phrase}</div>
        <span style="font-size:11px;padding:2px 8px;border-radius:6px;background:rgba(99,102,241,0.16);color:#818cf8;font-weight:700;">${p.type} · ${p.source}</span>
      </div>
      <div class="subcard" style="padding:8px;max-width:340px;">${getIdiomVisualSVG(p.phrase)}</div>
      ${p.meanings.map((m) => `
        <div class="subcard" style="padding:12px;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;gap:8px;align-items:flex-start;">
            <span style="width:20px;height:20px;border-radius:50%;background:var(--primary);color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${m.rank}</span>
            <div style="font-weight:600;font-size:14px;">${m.meaning}</div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;padding-left:28px;font-size:12px;">
            <div class="subcard" style="padding:10px;border-color:rgba(16,185,129,0.35);background:rgba(16,185,129,0.06);">
              <div style="font-weight:700;color:var(--success);margin-bottom:4px;">Easy</div>
              ${m.easy.map((e) => `<div>${linkifyText(e)}</div>`).join('')}
            </div>
            <div class="subcard" style="padding:10px;border-color:rgba(245,158,11,0.35);background:rgba(245,158,11,0.06);">
              <div style="font-weight:700;color:var(--warning);margin-bottom:4px;">Complex</div>
              ${m.complex.map((c) => `<div>${linkifyText(c)}</div>`).join('')}
            </div>
          </div>
        </div>`).join('')}
    </div>`).join('');

  $('idiomsList').querySelectorAll('.tap-word').forEach((el) => {
    el.onclick = () => { switchTab('pulse'); lookupWord(el.dataset.tap, true); };
  });
}

// --- ARENA (8 DYNAMIC VISUAL & DNA GAMES) ---
async function loadArenaWord(rawW) {
  const w = (rawW || '').trim().toLowerCase();
  if (!w) return;
  SFX.click();
  const msg = $('arenaLoadMsg');
  let entry = lexiconMap[w] || (await db.get('words', w))?.d || null;

  if (!entry && navigator.onLine) {
    try {
      const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w)}`);
      if (res.ok) {
        const data = await res.json();
        const first = data[0];
        if (first?.meanings) {
          const pos = [], meanings = [];
          for (const m of first.meanings) {
            if (!pos.includes(m.partOfSpeech)) pos.push(m.partOfSpeech);
            for (const d of m.definitions.slice(0, 3)) meanings.push([m.partOfSpeech, d.definition, d.example ? [d.example] : []]);
          }
          entry = { p: pos, c: 'general', m: meanings.slice(0, 6), s: [], a: [] };
          lexiconMap[w] = entry;
          await db.put('words', { w, d: entry });
        }
      }
    } catch {}
  }

  if (!entry) {
    SFX.error();
    msg.textContent = `“${w}” was not found in the offline 52k lexicon. Check spelling or try another word.`;
    msg.classList.remove('hidden');
    return;
  }

  msg.classList.add('hidden');
  currentWord = w;
  currentEntry = entry;
  $('arenaWordLabel').textContent = w;
  $('arenaCustomInput').value = w;
  selectGameMode(currentGameMode);
}

function selectGameMode(mode) {
  currentGameMode = mode;
  SFX.click();
  if (blitzTimer) { clearInterval(blitzTimer); blitzTimer = null; }
  document.querySelectorAll('.gmode-btn').forEach((b) => {
    b.className = b.dataset.mode === mode ? 'btn btn-primary gmode-btn' : 'btn gmode-btn';
  });

  const body = $('arenaBody');
  const w = currentWord;
  const dna = analyzeWordDNA(w, lexiconMap);
  const def = currentEntry?.m?.[0]?.[1] || 'receive or obtain';
  const pos = currentEntry?.p?.[0] || 'word';

  if (mode === 'root-detective') {
    const challenges = [
      { root: 'sil / sal (Latin salire)', meaning: 'leap, jump, or spring back', answer: 'resilient', distractors: ['audible', 'portable'] },
      { root: 'spect (Latin spectare)', meaning: 'look at, watch, or examine', answer: 'inspect', distractors: ['predict', 'transport'] },
      { root: 'port (Latin portare)', meaning: 'carry across from place to place', answer: 'transport', distractors: ['invisible', 'construct'] },
      { root: 'comprehend', meaning: 'grasp together / fully understand', answer: 'incomprehensible', distractors: ['authoritative', 'unforgettable'] }
    ];
    const pick = challenges[Math.floor(Math.random() * challenges.length)];
    const opts = [{ t: pick.answer, ok: true }, ...pick.distractors.map((d) => ({ t: d, ok: false }))].sort(() => Math.random() - 0.5);
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🧠 Root Detective — Solve by Core Root</div>
      <div style="font-size:14px;font-weight:600;">Root Clue: <span style="color:var(--sky);font-weight:800;">${pick.root}</span> means <strong>“${pick.meaning}”</strong>.</div>
      <div style="font-size:13px;color:var(--muted);">Which word is built from this root?</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}">${o.t}</button>`).join('')}
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
  } else if (mode === 'antonym') {
    const pool = vocabKeys.slice(0, 2000).filter((x) => lexiconMap[x]?.a?.length > 0);
    const target = lexiconMap[w]?.a?.length ? w : (pool[Math.floor(Math.random() * pool.length)] || 'incomprehensible');
    const rightAnt = lexiconMap[target]?.a?.[0] || 'comprehensible';
    const wrongSyn = lexiconMap[target]?.s?.[0] || 'similar';
    const opts = [{ t: rightAnt, ok: true }, { t: wrongSyn, ok: false }].sort(() => Math.random() - 0.5);
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--error);text-transform:uppercase;">🎯 Antonym Clash — Find the Opposite</div>
      <div style="font-size:14px;font-weight:600;">Which word is the <strong>OPPOSITE (Antonym)</strong> of <span style="color:var(--primary);font-weight:800;">“${target}”</span>?</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}">${o.t}</button>`).join('')}
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
  } else if (mode === 'chain') {
    let chain = [w];
    let used = new Set([w]);
    const renderChain = (msg = '', ok = null) => {
      const last = chain[chain.length - 1];
      const needChar = last.slice(-1).toUpperCase();
      body.innerHTML = `
        <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">⛓️ Word Chain (52k Lexicon Validated)</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
          ${chain.map((cw) => `<span class="pill" style="border-color:var(--primary);">${cw}</span>`).join('<span>→</span>')}
        </div>
        <div style="font-size:14px;font-weight:600;">Type any real English word starting with <span style="color:var(--warning);font-size:18px;font-weight:800;">“${needChar}”</span>:</div>
        <div style="display:flex;gap:8px;">
          <input id="chainInput" type="text" placeholder="Starts with ${needChar}..." style="flex:1;padding:9px 12px;border-radius:10px;border:1px solid var(--border);background:var(--card-2);color:var(--fg);font-size:13px;" />
          <button id="chainBtn" class="btn btn-primary">Link +10</button>
        </div>
        ${msg ? `<div style="font-size:13px;font-weight:700;color:${ok ? 'var(--success)' : 'var(--error)'};">${msg}</div>` : ''}`;
      const submitChain = () => {
        const val = $('chainInput').value.trim().toLowerCase();
        if (!val) return;
        if (!val.startsWith(last.slice(-1))) { SFX.error(); renderChain(`✗ Must start with "${needChar}"!`, false); return; }
        if (used.has(val)) { SFX.error(); renderChain(`✗ "${val}" already used!`, false); return; }
        if (!lexiconMap[val]) { SFX.error(); renderChain(`✗ "${val}" not found in 52k lexicon.`, false); return; }
        used.add(val);
        chain.push(val);
        gameScore += 10;
        $('arenaScorePill').textContent = `✨ Score: ${gameScore}`;
        SFX.success();
        renderChain(`✓ Linked "${val}"! +10 XP (${lexiconMap[val].m[0][1].slice(0, 50)})`, true);
      };
      $('chainBtn').onclick = submitChain;
      $('chainInput').onkeydown = (e) => { if (e.key === 'Enter') submitChain(); };
      $('chainInput').focus();
    };
    renderChain();
    return;
  } else if (mode === 'hangman') {
    const pool = vocabKeys.slice(0, 1500).filter((x) => x.length >= 5 && x.length <= 9);
    const secret = w.length >= 5 && w.length <= 9 ? w : (pool[Math.floor(Math.random() * pool.length)] || 'author');
    const clue = lexiconMap[secret]?.m?.[0]?.[1] || 'Common English word';
    const guessed = new Set();
    let lives = 6;
    const renderHang = () => {
      const masked = secret.split('').map((ch) => (guessed.has(ch) ? ch : '_')).join(' ');
      const won = !masked.includes('_');
      const lost = lives <= 0 && !won;
      const letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🔤 Mystery Word</span>
          <span style="font-size:12px;font-weight:700;color:${lives > 2 ? 'var(--success)' : 'var(--error)'};">❤️ Lives: ${lives}/6</span>
        </div>
        <div style="font-size:13px;color:var(--muted);">Clue (${lexiconMap[secret]?.p?.[0] || 'word'}): <strong>${clue}</strong></div>
        <div style="font-size:26px;font-weight:800;letter-spacing:0.2em;text-align:center;padding:10px 0;">${lost ? secret : masked}</div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;justify-content:center;">
          ${letters.map((l) => `<button class="pill h-let" data-l="${l}" ${guessed.has(l) || won || lost ? 'disabled' : ''} style="opacity:${guessed.has(l) ? 0.35 : 1};text-transform:uppercase;">${l}</button>`).join('')}
        </div>
        ${won ? `<div style="color:var(--success);font-weight:800;text-align:center;">🎉 Solved "${secret}"! +20 XP <button id="hangNext" class="btn btn-primary" style="margin-left:8px;">Next Word</button></div>` : ''}
        ${lost ? `<div style="color:var(--error);font-weight:800;text-align:center;">Out of lives! Word was "${secret}". <button id="hangNext" class="btn btn-primary" style="margin-left:8px;">Try Another</button></div>` : ''}`;
      body.querySelectorAll('.h-let').forEach((b) => {
        b.onclick = () => {
          const l = b.dataset.l;
          guessed.add(l);
          if (secret.includes(l)) {
            SFX.click();
            if (secret.split('').every((c) => guessed.has(c))) {
              SFX.fanfare();
              gameScore += 20;
              $('arenaScorePill').textContent = `✨ Score: ${gameScore}`;
            }
          } else {
            lives -= 1;
            SFX.error();
          }
          renderHang();
        };
      });
      if ($('hangNext')) $('hangNext').onclick = () => { currentWord = pool[Math.floor(Math.random() * pool.length)]; selectGameMode('hangman'); };
    };
    renderHang();
    return;
  } else if (mode === 'scramble') {
    const pool = vocabKeys.slice(0, 1200).filter((x) => x.length >= 4 && x.length <= 8);
    const secret = w.length >= 4 && w.length <= 8 ? w : (pool[Math.floor(Math.random() * pool.length)] || 'apple');
    const shuffled = secret.split('').sort(() => Math.random() - 0.5).join(' ');
    const clue = lexiconMap[secret]?.m?.[0]?.[1] || '';
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🔀 Word Scramble</div>
      <div style="font-size:13px;color:var(--muted);">Hint (${lexiconMap[secret]?.p?.[0] || ''}): <strong>${clue}</strong></div>
      <div style="font-size:24px;font-weight:800;letter-spacing:0.25em;text-align:center;color:var(--sky);padding:8px 0;">${shuffled.toUpperCase()}</div>
      <div style="display:flex;gap:8px;">
        <input id="scramInput" type="text" placeholder="Type unscrambled word..." style="flex:1;padding:9px 12px;border-radius:10px;border:1px solid var(--border);background:var(--card-2);color:var(--fg);font-size:13px;" />
        <button id="scramBtn" class="btn btn-primary">Check</button>
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
    const checkScram = () => {
      const val = $('scramInput').value.trim().toLowerCase();
      const fb = $('gameFb');
      fb.classList.remove('hidden');
      if (val === secret) {
        SFX.fanfare();
        gameScore += 15;
        $('arenaScorePill').textContent = `✨ Score: ${gameScore}`;
        fb.style.color = 'var(--success)';
        fb.innerHTML = `✓ Correct! "${secret}" (+15 XP) <button id="scramNext" class="btn btn-primary" style="margin-left:8px;">Next</button>`;
        $('scramNext').onclick = () => { currentWord = pool[Math.floor(Math.random() * pool.length)]; selectGameMode('scramble'); };
      } else {
        SFX.error();
        fb.style.color = 'var(--error)';
        fb.textContent = '✗ Not quite — try rearranging those letters!';
      }
    };
    $('scramBtn').onclick = checkScram;
    $('scramInput').onkeydown = (e) => { if (e.key === 'Enter') checkScram(); };
    return;
  } else if (mode === 'blitz') {
    let timeLeft = 30;
    let streak = 0;
    if (blitzTimer) clearInterval(blitzTimer);
    const pool = vocabKeys.slice(0, 1500).filter((x) => lexiconMap[x]?.s?.length > 0);
    const nextQ = () => {
      if (timeLeft <= 0) return;
      const target = pool[Math.floor(Math.random() * pool.length)] || 'get';
      const rightSyn = lexiconMap[target].s[0];
      const decoy = pool[Math.floor(Math.random() * pool.length)] || 'apple';
      const opts = [ { t: rightSyn, ok: true }, { t: decoy === rightSyn ? 'stone' : decoy, ok: false } ].sort(() => Math.random() - 0.5);
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">⚡ Rapid Blitz (30s)</span>
          <span id="blitzTime" style="font-weight:800;color:var(--warning);">⏱ ${timeLeft}s · 🔥 Streak ${streak}</span>
        </div>
        <div style="font-size:15px;font-weight:700;">Quick! Which word is closest in meaning to <span style="color:var(--sky);">“${target}”</span>?</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          ${opts.map((o) => `<button class="btn blitz-opt" data-ok="${o.ok ? '1' : '0'}">${o.t}</button>`).join('')}
        </div>`;
      body.querySelectorAll('.blitz-opt').forEach((b) => {
        b.onclick = () => {
          if (b.dataset.ok === '1') {
            streak += 1;
            gameScore += 5 * streak;
            $('arenaScorePill').textContent = `✨ Score: ${gameScore}`;
            SFX.success();
          } else {
            streak = 0;
            SFX.error();
          }
          nextQ();
        };
      });
    };
    nextQ();
    blitzTimer = setInterval(() => {
      timeLeft -= 1;
      const el = $('blitzTime');
      if (el) el.textContent = `⏱ ${timeLeft}s · 🔥 Streak ${streak}`;
      if (timeLeft <= 0) {
        clearInterval(blitzTimer);
        blitzTimer = null;
        SFX.fanfare();
        body.innerHTML = `<div style="text-align:center;padding:12px;"><div style="font-size:18px;font-weight:800;color:var(--success);">⚡ Time's Up! Total Score: ${gameScore}</div><button id="blitzAgain" class="btn btn-primary" style="margin-top:10px;">Play Blitz Again</button></div>`;
        $('blitzAgain').onclick = () => selectGameMode('blitz');
      }
    }, 1000);
    return;
  } else if (mode === 'dna-split') {
    const dCheck = analyzeWordDNA(w, lexiconMap);
    const target = dCheck.prefix || dCheck.suffix ? w : 'resilient';
    const td = analyzeWordDNA(target, lexiconMap);
    const sketch = getAnimatedCoreVisualSVG(target, lexiconMap[target] || currentEntry);
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🧬 DNA Deconstructor (Sketch + Root Meaning)</div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:14px;">
        <div class="card card-3d" style="width:220px;padding:8px;border-color:var(--primary);">${sketch}</div>
        <div style="flex:1;min-width:210px;display:flex;flex-direction:column;gap:8px;">
          <div style="font-size:14px;font-weight:600;">Break down <strong>${target}</strong>: what does its Core Root <span style="color:#818cf8;">${td.core.part}</span> mean?</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <button class="btn game-opt" data-ok="1" style="justify-content:flex-start;">${td.core.meaning.slice(0, 80)}</button>
            <button class="btn game-opt" data-ok="0" style="justify-content:flex-start;">“to sleep silently all winter”</button>
          </div>
        </div>
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
  } else if (mode === 'dna-build') {
    const dCheck = analyzeWordDNA(w, lexiconMap);
    const target = dCheck.prefix || dCheck.suffix ? w : 'resilient';
    const td = analyzeWordDNA(target, lexiconMap);
    const pieces = [];
    if (td.prefix) pieces.push({ label: `${td.prefix.part} (${td.prefix.meaning})`, val: td.prefix.part.replace('-', '') });
    pieces.push({ label: `${td.core.part} (${td.core.meaning.slice(0, 36)})`, val: td.core.part });
    if (td.suffix) pieces.push({ label: `${td.suffix.part} (${td.suffix.meaning})`, val: td.suffix.part.replace('-', '') });
    const targetMeaning = (lexiconMap[target]?.m?.[0]?.[1] || def).slice(0, 80);
    const distractors = [{ label: '-less (“without”)', val: 'less' }];
    const allTiles = [...pieces, distractors[0]].sort(() => Math.random() - 0.5);

    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🧩 DNA Puzzle — Build “${target}”</div>
      <div style="font-size:13px;color:var(--muted);">Meaning: <strong>“${targetMeaning}”</strong></div>
      <div id="dnaSlots" class="subcard" style="padding:10px;min-height:42px;display:flex;gap:6px;align-items:center;font-weight:800;color:var(--primary);">Tap ${pieces.length} matching DNA pieces in order →</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${allTiles.map((t) => `<button class="btn dna-tile" data-piece="${t.val}">${t.label}</button>`).join('')}
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
    let built = [];
    const expected = pieces.map((p) => p.val).join('|');
    body.querySelectorAll('.dna-tile').forEach((t) => {
      t.onclick = () => {
        SFX.click();
        built.push(t.dataset.piece);
        $('dnaSlots').textContent = built.join(' + ');
        if (built.length === pieces.length) {
          const ok = built.join('|') === expected;
          const fb = $('gameFb');
          fb.classList.remove('hidden');
          if (ok) {
            SFX.fanfare();
            gameScore += 15;
            $('arenaScorePill').textContent = `✨ Score: ${gameScore}`;
            $('arenaScorePill').classList.add('celebrate');
            fb.style.color = 'var(--success)';
            fb.textContent = `✓ Snapped! Built "${target}" (+15 XP)`;
          } else {
            SFX.error();
            fb.style.color = 'var(--error)';
            fb.textContent = '✗ Wrong order or wrong tile! Resetting...';
            setTimeout(() => { built = []; $('dnaSlots').textContent = `Tap ${pieces.length} matching DNA pieces in order →`; }, 900);
          }
        }
      };
    });
    return;
  } else if (mode === 'dna-quiz') {
    const dCheck = analyzeWordDNA(w, lexiconMap);
    const target = dCheck.prefix || dCheck.suffix ? w : 'resilient';
    const td = analyzeWordDNA(target, lexiconMap);
    const askPart = td.suffix ? td.suffix : td.prefix;
    const kind = td.suffix ? 'Suffix' : 'Prefix';
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🔬 ${kind} Meaning Quiz — “${target}”</div>
      <div style="font-size:14px;font-weight:600;">In <strong>${target}</strong> (core: ${td.core.part}), what does <span style="color:var(--warning);font-weight:800;">${askPart.part}</span> mean?</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn game-opt" data-ok="1">${askPart.meaning}</button>
        <button class="btn game-opt" data-ok="0">“very small / tiny”</button>
        <button class="btn game-opt" data-ok="0">“happening yesterday”</button>
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
  } else if (mode === 'family') {
    const fam = findWordFamily(w, vocabKeys);
    const list = fam.members.length >= 2 ? fam.members.slice(0, 4) : ['authority', 'authoritative', 'authoritarian'];
    const rootAns = fam.members.length >= 2 ? fam.root : 'author';
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🌳 Word Family Puzzle</div>
      <div style="font-size:14px;font-weight:600;">These family words share one root: <strong>${list.join(' · ')}</strong></div>
      <div style="font-size:13px;color:var(--muted);">Which core root connects all of them?</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn game-opt" data-ok="1">${rootAns}</button>
        <button class="btn game-opt" data-ok="0">random</button>
        <button class="btn game-opt" data-ok="0">silent</button>
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
  } else if (mode === 'idiom-visual') {
    const item = phrasesList[Math.floor(Math.random() * phrasesList.length)] || { phrase: 'break the ice', meanings: [{ meaning: 'Remove awkward silence among strangers' }] };
    const other = phrasesList.find((x) => x.phrase !== item.phrase) || { phrase: 'piece of cake', meanings: [{ meaning: 'Something very easy to do' }] };
    const opts = [{ m: item.meanings[0].meaning, ok: true }, { m: other.meanings[0].meaning, ok: false }].sort(() => Math.random() - 0.5);
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🎭 Visual Idiom Match — “${item.phrase}”</div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:14px;">
        <div class="card card-3d" style="width:260px;padding:8px;border-color:var(--primary);">${getIdiomVisualSVG(item.phrase)}</div>
        <div style="flex:1;min-width:210px;display:flex;flex-direction:column;gap:8px;">
          <div style="font-size:14px;font-weight:600;">What does <strong>“${item.phrase}”</strong> really mean?</div>
          ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}" style="justify-content:flex-start;">${o.m}</button>`).join('')}
        </div>
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
  } else if (mode === 'dna-swap') {
    const fam = findWordFamily(w, vocabKeys);
    const root = dna.core.part.length >= 4 ? dna.core.part : (fam.root || 'author');
    const alt = fam.members.find((m) => m !== w) || 'authoritative';
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🔄 Prefix / Suffix Swap — Root “${root}”</div>
      <div style="font-size:14px;font-weight:600;">Start from root <strong>${root}</strong>. Which related form is in the same family as <strong>${w}</strong>?</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn game-opt" data-ok="1">${alt}</button>
        <button class="btn game-opt" data-ok="0">un${root}less</button>
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
  } else if (mode === 'visual') {
    const sketch = getAnimatedCoreVisualSVG(w, currentEntry);
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🧊 3D Visual Match — “${w}” (${pos})</div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:16px;">
        <div class="card card-3d" style="width:220px;padding:8px;border-color:var(--primary);">${sketch}</div>
        <div style="flex:1;min-width:200px;display:flex;flex-direction:column;gap:8px;">
          <div style="font-size:14px;font-weight:600;">Which definition matches <strong>${w}</strong>?</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <button class="btn game-opt" data-ok="1" style="justify-content:flex-start;">A) ${def.slice(0, 80)}</button>
            <button class="btn game-opt" data-ok="0" style="justify-content:flex-start;">B) Opposite or unrelated to ${w}</button>
          </div>
        </div>
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
  } else if (mode === 'flip') {
    const fam = findWordFamily(w, vocabKeys);
    const pool = [w, ...fam.members.slice(0, 3), 'get', 'apple', 'dog', 'learn'].filter((x, i, a) => lexiconMap[x] && a.indexOf(x) === i).slice(0, 4);
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🃏 3D Memory Flip (Tap cards!)</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;">
        ${pool.map((sw) => `
          <div class="flip-card">
            <div class="flip-inner">
              <div class="flip-front">${sw} <span style="font-size:10px;opacity:0.7;">(${lexiconMap[sw].p?.[0] || ''})</span></div>
              <div class="flip-back" style="font-size:11px;">${lexiconMap[sw].m[0][1].slice(0, 52)}…</div>
            </div>
          </div>`).join('')}
      </div>`;
    body.querySelectorAll('.flip-card').forEach((fc) => {
      fc.onclick = () => { fc.classList.toggle('flipped'); SFX.flip(); };
    });
    return;
  } else {
    const ex = currentEntry?.m?.[0]?.[2]?.[0] || `We learned about ${w} today.`;
    const blanked = ex.replace(new RegExp(`\\b${w}\\w*`, 'i'), '________');
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">📝 Context Cloze — “${w}” (${pos})</div>
      <div style="font-size:14px;font-weight:600;">“${blanked}”</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn game-opt" data-ok="1">${w}</button>
        <button class="btn game-opt" data-ok="0">nothing</button>
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
  }

  body.querySelectorAll('.game-opt').forEach((opt) => {
    opt.onclick = () => {
      const ok = opt.dataset.ok === '1';
      const fb = $('gameFb');
      fb.classList.remove('hidden');
      if (ok) {
        SFX.fanfare();
        gameScore += 10;
        $('arenaScorePill').textContent = `✨ Score: ${gameScore}`;
        $('arenaScorePill').classList.add('celebrate');
        fb.style.color = 'var(--success)';
        fb.textContent = '✓ Brilliant! +10 XP';
        db.get('history', w).then((h) => { if (h) { h.mastered = true; db.put('history', h); } });
      } else {
        SFX.error();
        fb.style.color = 'var(--error)';
        fb.textContent = '✗ Not quite — try again!';
      }
    };
  });
}

// --- VAULT ---
async function refreshVaultStats() {
  const hist = await db.getAll('history');
  const wordsCount = Math.max(vocabKeys.length, await db.count('words'));
  $('vaultWordsCount').textContent = wordsCount.toLocaleString();
  $('vaultMasteredCount').textContent = hist.filter((h) => h.mastered).length;
  $('vaultHistoryCount').textContent = hist.length;
  $('vaultCountBadge').textContent = `(${hist.length})`;

  hist.sort((a, b) => b.count - a.count || b.ts - a.ts);
  $('recentStrip').innerHTML = hist.slice(0, 3).map((h) =>
    `<button class="pill rec-jump" data-w="${h.w}" style="font-size:11px;">${h.w} <span style="color:var(--primary);">${h.count}×</span></button>`
  ).join('');
  $('recentStrip').querySelectorAll('.rec-jump').forEach((b) => {
    b.onclick = () => lookupWord(b.dataset.w, true);
  });

  $('historyList').innerHTML = hist.length
    ? hist.map((h) => `
      <div class="subcard" style="padding:10px 12px;display:flex;justify-content:space-between;align-items:center;">
        <button class="hist-jump" data-w="${h.w}" style="background:none;border:none;color:var(--fg);font-weight:700;cursor:pointer;font-size:14px;">${h.w}</button>
        <div style="display:flex;gap:8px;align-items:center;font-size:12px;">
          ${h.mastered ? '<span style="color:var(--success);">✓ Mastered</span>' : ''}
          <span class="pill" style="font-size:11px;color:var(--primary);">Typed ${h.count}×</span>
        </div>
      </div>`).join('')
    : '<div style="color:var(--muted);">No search history yet.</div>';

  $('historyList').querySelectorAll('.hist-jump').forEach((b) => {
    b.onclick = () => { switchTab('pulse'); lookupWord(b.dataset.w, true); };
  });
}

init();
