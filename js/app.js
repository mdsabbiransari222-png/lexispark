import { SFX } from './sfx.js';
import { db } from './db.js';
import {
  setAffixDictionary, analyzeWordDNA, getVerbForms, findWordFamily, getAnimatedCoreVisualSVG,
  getIdiomVisualSVG, getCollocations, getDifficultyTier, getSimpleSnapPhrases,
  simplifyMeaningText, normalizeQueryTokens, resolveClickableWord, getBundledAiImage, AI_ZONE_IMAGES
} from './morphology.js';
import { initAIChat } from './ai-chat.js?v=18';
import {
  fetchMerriamBundle, mwBundleToLexiconEntry, getMerriamKeys, saveMerriamKeys,
  hasAnyMerriamKey, testAllMerriamKeys, mergeEntryWithOnline
} from './merriam.js?v=18';

let enrichedCount = 0;
let lastFilteredIdioms = [];
let reelPoolMode = 'mixed';
let reelAutoNext = false;
let reelAutoTimer = null;
let reelKeyHandler = null;

let lumaApi = null;
let pendingArcadeGame = '';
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
let reelTimer = null;
let deferredInstallPrompt = null;

const $ = (id) => document.getElementById(id);

function resizeSearchBox() {
  const el = $('searchInput');
  if (!el || el.tagName !== 'TEXTAREA') return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
}

// --- INIT ---
async function init() {
  registerSW();
  initPWAInstall();
  initThemeAndSFX();
  initNetworkMonitor();
  initMerriamSettings();
  initPlayVerse();
  bindEvents();
  await checkReviewReminder();
  await loadAffixes();
  await loadPhrases();
  await loadLexicon50k();
  initStreakAndWOTD();
  analyzeReaderText();
  await lookupWord('get', false);
  await refreshVaultStats();
  lumaApi = initAIChat({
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
    speak: (t, l) => speakWord(t, l),
    openPlayVerse: () => openPlayVerse()
  });
  initSwipeGestures();
  const logoBtn = $('brandLogoBtn');
  if (logoBtn) {
    logoBtn.onclick = () => {
      SFX.click();
      closePlayVerse();
      lumaApi?.toggle();
    };
  }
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
    navigator.serviceWorker.register('./sw.js?v=15').catch(() => {});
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

function syncPhrasesIntoLexicon() {
  if (!phrasesList.length || !Object.keys(lexiconMap).length) return;
  for (const pm of phrasesList) {
    const lp = (pm.phrase || '').toLowerCase().trim();
    if (!lp) continue;
    const existing = lexiconMap[lp];
    if (!existing || pm.meanings.length >= (existing.m?.length || 0)) {
      lexiconMap[lp] = {
        p: [pm.type],
        c: 'communication',
        m: pm.meanings.map((m) => [pm.type, m.meaning, [...(m.easy || []), ...(m.complex || [])]]),
        s: existing?.s || [],
        a: existing?.a || [],
        src: pm.source
      };
    }
  }
}

async function loadAffixes() {
  try {
    const res = await fetch('./data/affixes.json?v=11');
    if (res.ok) setAffixDictionary(await res.json());
  } catch {}
}

async function loadEnrichedCount() {
  try {
    const rec = await db.get('meta', 'enrichedWords');
    enrichedCount = Array.isArray(rec?.list) ? rec.list.length : 0;
  } catch { enrichedCount = 0; }
}

async function recordEnrichedGrowth(word) {
  if (!word) return;
  try {
    const rec = (await db.get('meta', 'enrichedWords')) || { k: 'enrichedWords', list: [] };
    if (!Array.isArray(rec.list)) rec.list = [];
    const low = word.toLowerCase();
    if (!rec.list.includes(low)) {
      rec.list.push(low);
      await db.put('meta', rec);
    }
    enrichedCount = rec.list.length;
    if ($('vaultEnrichedCount')) $('vaultEnrichedCount').textContent = String(enrichedCount);
  } catch {}
}

async function persistCustomPhrase(phraseObj) {
  if (!phraseObj?.phrase) return;
  const lp = phraseObj.phrase.toLowerCase().trim();
  if (!lp) return;
  const existingIdx = phrasesList.findIndex((p) => p.phrase.toLowerCase() === lp);
  if (existingIdx >= 0) {
    // Replace only if incoming has real non-template examples or richer meanings
    const cur = phrasesList[existingIdx];
    const hasTemplate = (p) => (p.meanings || []).some((m) => (m.easy || []).concat(m.complex || []).some((ex) => /Try using “|expresses:|People often use “/.test(ex)));
    if (hasTemplate(cur) || (phraseObj.meanings?.length || 0) >= (cur.meanings?.length || 0)) {
      phrasesList[existingIdx] = { ...cur, ...phraseObj };
    }
  } else {
    phrasesList.unshift(phraseObj);
  }
  try {
    const saved = (await db.get('meta', 'customPhrases')) || { k: 'customPhrases', items: [] };
    const list = Array.isArray(saved.items) ? saved.items : [];
    const idx = list.findIndex((p) => p.phrase.toLowerCase() === lp);
    if (idx >= 0) list[idx] = phraseObj;
    else list.unshift(phraseObj);
    saved.items = list.slice(0, 500);
    await db.put('meta', saved);
  } catch {}
  await recordEnrichedGrowth(lp);
}

async function loadPhrases() {
  try {
    const res = await fetch('./data/phrases.json?v=11');
    phrasesList = await res.json();
  } catch {
    phrasesList = [];
  }
  // Merge permanently saved online/MW idioms from IndexedDB so offline library grows over time!
  try {
    const saved = await db.get('meta', 'customPhrases');
    const customItems = Array.isArray(saved?.items) ? saved.items : [];
    for (const cp of customItems) {
      if (!cp?.phrase) continue;
      const lp = cp.phrase.toLowerCase().trim();
      const idx = phrasesList.findIndex((p) => p.phrase.toLowerCase() === lp);
      if (idx >= 0) phrasesList[idx] = { ...phrasesList[idx], ...cp };
      else phrasesList.unshift(cp);
    }
  } catch {}
  await loadEnrichedCount();
  syncPhrasesIntoLexicon();
  renderIdioms('');
}

async function loadLexicon50k() {
  try {
    const res = await fetch('./data/lexicon-50k.json?v=11');
    lexiconMap = await res.json();
    syncPhrasesIntoLexicon();
    vocabKeys = Object.keys(lexiconMap);
    $('packStatusPill').textContent = `${vocabKeys.length.toLocaleString()} Offline`;

    const existingCount = await db.count('words');
    if (existingCount < vocabKeys.length - 500) {
      seedIndexedDB(vocabKeys);
    } else {
      $('offlinePackBar').style.width = '100%';
      $('offlinePackStatus').textContent = `✓ All ${existingCount.toLocaleString()} entries verified & cached in IndexedDB for Airplane Mode.`;
      // Overlay BOTH new words AND enriched online/MW versions saved in IndexedDB!
      const savedOnline = await db.getAll('words');
      for (const item of savedOnline) {
        if (!item?.w || !item?.d) continue;
        if (!lexiconMap[item.w]) {
          lexiconMap[item.w] = item.d;
          vocabKeys.push(item.w);
        } else if (item.d.enriched || item.d.mw || item.d.wikiImg || item.d.mwAudio) {
          lexiconMap[item.w] = mergeEntryWithOnline(lexiconMap[item.w], item.d).entry;
        }
      }
      $('packStatusPill').textContent = `${vocabKeys.length.toLocaleString()} Offline`;
    }
  } catch (e) {
    const cached = await db.getAll('words');
    for (const item of cached) lexiconMap[item.w] = item.d;
    vocabKeys = Object.keys(lexiconMap);
    $('packStatusPill').textContent = `${vocabKeys.length.toLocaleString()} Offline Cache`;
  }
}

async function seedIndexedDB(keys) {
  const chunkSize = 2500;
  for (let i = 0; i < keys.length; i += chunkSize) {
    const slice = keys.slice(i, i + chunkSize).map((w) => ({ w, d: lexiconMap[w] }));
    await db.bulkPutWords(slice);
    const pct = Math.min(100, Math.round(((i + slice.length) / keys.length) * 100));
    if ($('offlinePackBar')) $('offlinePackBar').style.width = `${pct}%`;
    if ($('offlinePackStatus')) $('offlinePackStatus').textContent = `Caching offline pack to IndexedDB: ${pct}% (${(i + slice.length).toLocaleString()} / ${keys.length.toLocaleString()})`;
    await new Promise((r) => setTimeout(r, 10));
  }
  if ($('offlinePackStatus')) $('offlinePackStatus').textContent = `✓ All ${keys.length.toLocaleString()} Wiktionary + WordNet entries cached offline!`;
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
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSearchInput($('searchInput').value);
    }
  });
  $('searchInput').addEventListener('input', (e) => {
    resizeSearchBox();
    updateSuggestions(e.target.value);
  });
  resizeSearchBox();
  $('micBtn').onclick = startVoiceTyping;

  document.querySelectorAll('.quick-chip').forEach((chip) => {
    chip.onclick = () => {
      $('searchInput').value = chip.dataset.word;
      resizeSearchBox();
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
  $('idiomSearchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') searchIdiomOnline($('idiomSearchInput').value);
  });
  if ($('idiomOnlineBtn')) {
    $('idiomOnlineBtn').onclick = () => searchIdiomOnline($('idiomSearchInput').value);
  }
  if ($('idiomEnrichBtn')) {
    $('idiomEnrichBtn').onclick = () => enrichVisibleIdiomsOnline();
  }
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
  $('verifyOfflineBtn').onclick = async () => {
    SFX.click();
    await seedIndexedDB(vocabKeys);
    SFX.success();
  };
  document.addEventListener('click', (e) => {
    const tok = e.target.closest('.tap-word[data-tap]');
    if (tok) {
      const target = tok.dataset.tap;
      if (target) {
        if (currentTab !== 'pulse') switchTab('pulse');
        lookupWord(target, true);
      }
    }
  });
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
  if (reelTimer) { clearInterval(reelTimer); reelTimer = null; }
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
  const norm = normalizeQueryTokens(q);

  // 1. Direct exact or inflected match in our 60,800+ offline lexicon (includes phrasal verbs like "look up", "look into", "look forward")
  if (lexiconMap[q] || lexiconMap[norm]) {
    const matched = lexiconMap[q] ? q : norm;
    if (matched !== q) {
      $('sentenceNoticeText').innerHTML = `✨ Matched <strong>“${q}”</strong> → <strong>“${matched}”</strong>.`;
      $('sentenceNotice').classList.remove('hidden');
    } else {
      $('sentenceNotice').classList.add('hidden');
    }
    await lookupWord(matched, true);
    return;
  }

  // 2. Match in curated/Wiktionary Phrases & Idioms (including inflected like "looking forward" -> "look forward to")
  const phraseMatch = phrasesList.find((p) => {
    const lp = p.phrase.toLowerCase();
    return lp === q || lp === norm || lp.startsWith(norm) || q.includes(lp) || norm.includes(lp);
  });
  if (phraseMatch && q.includes(' ')) {
    const lp = phraseMatch.phrase.toLowerCase();
    if (!lexiconMap[lp]) {
      lexiconMap[lp] = {
        p: [phraseMatch.type],
        c: 'communication',
        m: phraseMatch.meanings.map((m) => [phraseMatch.type, m.meaning, [...(m.easy || []), ...(m.complex || [])]]),
        s: [], a: [], src: phraseMatch.source
      };
    }
    $('sentenceNoticeText').innerHTML = `💬 Matched phrasal/idiom <strong>“${phraseMatch.phrase}”</strong>.`;
    $('sentenceNotice').classList.remove('hidden');
    await lookupWord(lp, true);
    return;
  }

  // 2.5 Short multi-word idiom / phrasal verb? Try Wiktionary live BEFORE splitting into a single word!
  const wordParts = q.replace(/[^a-z\s'-]/g, '').trim().split(/\s+/).filter(Boolean);
  if (navigator.onLine && wordParts.length >= 2 && wordParts.length <= 5 && !/[.?!]/.test(raw)) {
    $('sentenceNoticeText').innerHTML = `🌐 Checking online Wiktionary for phrase <strong>“${escHtml(q)}”</strong>...`;
    $('sentenceNotice').classList.remove('hidden');
    const livePhrase = await fetchOnlinePhraseOrWord(q);
    if (livePhrase) {
      $('sentenceNoticeText').innerHTML = `✓ Found <strong>“${escHtml(q)}”</strong> online &amp; saved offline for both Pulse &amp; Idioms!`;
      await lookupWord(q, true);
      renderIdioms($('idiomSearchInput')?.value || '');
      return;
    }
  }

  // 3. Sentence extraction: pick longest known word in sentence
  let target = q;
  if (q.includes(' ')) {
    const tokens = q.replace(/[^a-z\s]/g, '').split(/\s+/).map((t) => resolveClickableWord(t, lexiconMap)).filter(Boolean);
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

function stripHtmlText(html) {
  return (html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
}

let mwReqSeq = 0;

function syncMwStatusBadge() {
  const pill = $('mwKeyStatusPill');
  if (!pill) return;
  const k = getMerriamKeys();
  const active = ['sd4', 'thesaurus', 'learners'].filter((id) => Boolean(k[id]));
  if (!active.length) {
    pill.textContent = 'Not Configured';
    pill.style.color = '';
    pill.style.borderColor = '';
    return;
  }
  pill.textContent = `${active.length}/3 Active (${active.join(', ').toUpperCase()})`;
  pill.style.color = 'var(--success)';
  pill.style.borderColor = 'var(--success)';
}

function initMerriamSettings() {
  const sd4In = $('mwSd4KeyInput');
  const thesIn = $('mwThesaurusKeyInput');
  const learnIn = $('mwLearnersKeyInput');
  const saveBtn = $('mwSaveKeysBtn');
  const testBtn = $('mwTestKeysBtn');
  const clearBtn = $('mwClearKeysBtn');
  const msg = $('mwSaveMsg');
  const testOut = $('mwTestStatus');
  if (!sd4In || !saveBtn) return;

  const existing = getMerriamKeys();
  sd4In.value = existing.sd4;
  thesIn.value = existing.thesaurus;
  learnIn.value = existing.learners;
  syncMwStatusBadge();

  saveBtn.onclick = () => {
    SFX.click();
    saveMerriamKeys({ sd4: sd4In.value, thesaurus: thesIn.value, learners: learnIn.value });
    syncMwStatusBadge();
    if (msg) {
      msg.textContent = hasAnyMerriamKey() ? '✓ Saved locally! Lookups will now enrich & cache offline from Merriam-Webster.' : 'Keys cleared.';
      setTimeout(() => { if (msg) msg.textContent = ''; }, 3500);
    }
    if (hasAnyMerriamKey() && currentWord) renderMerriamPanel(currentWord);
  };

  if (testBtn) {
    testBtn.onclick = async () => {
      SFX.click();
      const saved = saveMerriamKeys({ sd4: sd4In.value, thesaurus: thesIn.value, learners: learnIn.value });
      syncMwStatusBadge();
      if (!hasAnyMerriamKey()) {
        if (testOut) testOut.innerHTML = `<span style="color:var(--warning);">Paste at least one Merriam-Webster API key first.</span>`;
        return;
      }
      testBtn.disabled = true;
      if (testOut) testOut.innerHTML = `⏳ Testing Merriam-Webster API key(s)...`;
      try {
        const checks = await testAllMerriamKeys(saved);
        if (testOut) {
          testOut.innerHTML = checks.map((c) =>
            `<div style="color:${c.ok ? 'var(--success)' : 'var(--error)'};font-weight:600;">${escHtml(c.msg)}</div>`
          ).join('');
        }
        if (checks.every((c) => c.ok)) SFX.success();
        else SFX.error();
      } catch (err) {
        if (testOut) testOut.innerHTML = `<span style="color:var(--error);">✕ ${escHtml(err.message || 'Test failed')}</span>`;
        SFX.error();
      } finally {
        testBtn.disabled = false;
      }
    };
  }

  if (clearBtn) {
    clearBtn.onclick = () => {
      SFX.click();
      sd4In.value = '';
      thesIn.value = '';
      learnIn.value = '';
      saveMerriamKeys({ sd4: '', thesaurus: '', learners: '' });
      syncMwStatusBadge();
      const card = $('merriamCard');
      if (card) { card.classList.add('hidden'); card.innerHTML = ''; }
      if (testOut) testOut.innerHTML = '';
      if (msg) {
        msg.textContent = 'Keys cleared.';
        setTimeout(() => { if (msg) msg.textContent = ''; }, 2500);
      }
    };
  }
}

function paintMerriamCard(card, results, errors = [], fromCache = false) {
  const sections = [];
  for (const id of ['sd4', 'learners', 'thesaurus']) {
    const r = results?.[id];
    if (!r) continue;
    if (!audioUrls.us && r.audioUrl) audioUrls.us = r.audioUrl;

    if (!r.found) {
      if (r.suggestions?.length) {
        sections.push(`<div class="subcard" style="padding:10px;">
          <div style="font-weight:700;font-size:12px;color:var(--sky);margin-bottom:4px;">${escHtml(r.label)}</div>
          <div style="font-size:12px;color:var(--muted);">Did you mean: ${r.suggestions.map((s) => `<button class="pill mw-sug-chip" data-word="${escHtml(s)}" style="font-size:11px;margin:2px;">${escHtml(s)}</button>`).join('')}</div>
        </div>`);
      }
      continue;
    }

    const defsHtml = (r.meanings || []).slice(0, 4).map((m, i) => `
      <div style="font-size:12.5px;line-height:1.45;">
        <strong>${i + 1}.</strong> <span style="color:var(--primary);font-size:11px;">(${escHtml(m[0])})</span> ${escHtml(m[1])}
        ${m[2]?.[0] ? `<div style="color:var(--muted);font-style:italic;margin-left:14px;">“${escHtml(m[2][0])}”</div>` : ''}
      </div>
    `).join('');

    const idmHtml = r.idioms?.length
      ? `<div style="font-size:12px;margin-top:6px;padding-top:6px;border-top:1px dashed var(--border);"><strong style="color:var(--warning);">Idioms &amp; Phrases (Saved Offline):</strong>${r.idioms.slice(0, 4).map((idm) => `<div style="margin-top:3px;">• <button class="pill mw-sug-chip" data-word="${escHtml(idm.phrase)}" style="font-size:11px;font-weight:700;">${escHtml(idm.phrase)}</button> <span style="color:var(--muted);">${escHtml(idm.meanings?.[0]?.meaning || '')}</span></div>`).join('')}</div>`
      : '';

    const synHtml = r.syns?.length
      ? `<div style="font-size:12px;margin-top:4px;"><strong style="color:var(--success);">Synonyms:</strong> ${r.syns.slice(0, 10).map((s) => `<button class="pill mw-sug-chip" data-word="${escHtml(s)}" style="font-size:11px;margin:2px;">${escHtml(s)}</button>`).join('')}</div>`
      : '';
    const antHtml = r.ants?.length
      ? `<div style="font-size:12px;margin-top:4px;"><strong style="color:var(--error);">Antonyms:</strong> ${r.ants.slice(0, 8).map((a) => `<button class="pill mw-sug-chip" data-word="${escHtml(a)}" style="font-size:11px;margin:2px;">${escHtml(a)}</button>`).join('')}</div>`
      : '';

    sections.push(`<div class="subcard" style="padding:10px;display:flex;flex-direction:column;gap:5px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <span style="font-weight:800;font-size:12px;color:var(--sky);">${escHtml(r.label)}</span>
        ${r.ipa ? `<span style="font-family:monospace;font-size:11px;color:var(--muted);">${escHtml(r.ipa)}</span>` : ''}
      </div>
      ${defsHtml}
      ${idmHtml}
      ${synHtml}
      ${antHtml}
    </div>`);
  }

  if (!sections.length) {
    card.classList.add('hidden');
    card.innerHTML = '';
    return false;
  }

  card.classList.remove('hidden');
  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
      <span style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:var(--sky);">📘 Merriam-Webster ${fromCache ? '(Saved Offline)' : 'Live · Saved Offline'}</span>
      <span style="font-size:11px;color:var(--muted);">SD4 · Thesaurus · Learner's</span>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">${sections.join('')}</div>
    ${errors?.length ? `<div style="font-size:11px;color:var(--warning);">Note: ${escHtml(errors.join(' · '))}</div>` : ''}
  `;
  card.querySelectorAll('.mw-sug-chip').forEach((btn) => {
    btn.onclick = () => lookupWord(btn.dataset.word, true);
  });
  return true;
}

async function renderMerriamPanel(word) {
  const card = $('merriamCard');
  if (!card) return;
  const cachedEntry = lexiconMap[word] || (await db.get('words', word))?.d;
  if (cachedEntry?.mw) {
    paintMerriamCard(card, cachedEntry.mw, [], true);
  }
  if (!hasAnyMerriamKey() || !navigator.onLine) {
    if (!cachedEntry?.mw) { card.classList.add('hidden'); card.innerHTML = ''; }
    return;
  }
  // Skip re-fetching if already cached from MW with all configured keys
  const activeKeys = ['sd4', 'thesaurus', 'learners'].filter((id) => Boolean(getMerriamKeys()[id]));
  if (cachedEntry?.mw && activeKeys.every((id) => Boolean(cachedEntry.mw[id]))) {
    return;
  }

  const seq = ++mwReqSeq;
  if (!cachedEntry?.mw) {
    card.classList.remove('hidden');
    card.innerHTML = `<div style="font-size:12px;color:var(--muted);">📘 Fetching Merriam-Webster (SD4 · Thesaurus · Learner's) for “${escHtml(word)}”...</div>`;
  }

  const bundle = await fetchMerriamBundle(word);
  if (seq !== mwReqSeq) return; // stale request

  if (!bundle || !Object.keys(bundle.results || {}).length) {
    if (!cachedEntry?.mw) {
      if (bundle?.errors?.length) {
        card.innerHTML = `<div style="font-size:12px;color:var(--warning);">📘 Merriam-Webster unavailable: ${escHtml(bundle.errors.join(' · '))}. Check your key(s) with <strong>Test MW Keys</strong> in Vault.</div>`;
      } else {
        card.classList.add('hidden');
        card.innerHTML = '';
      }
    }
    return;
  }

  paintMerriamCard(card, bundle.results, bundle.errors, false);

  // Merge MW data & idioms permanently into IndexedDB so offline dictionary grows!
  const mwEntry = mwBundleToLexiconEntry(bundle);
  if (mwEntry) {
    const mergedRes = mergeEntryWithOnline(lexiconMap[word] || cachedEntry, mwEntry);
    lexiconMap[word] = mergedRes.entry;
    if (currentWord === word) {
      currentEntry = mergedRes.entry;
      if (mergedRes.changed) {
        $('entrySourceText').textContent = 'Enriched · Saved Offline';
        renderQuickSnap(word, mergedRes.entry);
        renderRankedSenses(word, mergedRes.entry);
        renderWordSpectrum(mergedRes.entry);
      }
    }
    if (!vocabKeys.includes(word)) vocabKeys.push(word);
    await db.put('words', { w: word, d: mergedRes.entry });
    await recordEnrichedGrowth(word);
    // Auto-save any idioms/phrases discovered inside Merriam-Webster `dros`!
    if (mwEntry.idioms?.length) {
      for (const idm of mwEntry.idioms) {
        await persistCustomPhrase(idm);
      }
      renderIdioms($('idiomSearchInput')?.value || '');
    }
  }
}

async function fetchOnlinePhraseOrWord(rawQuery) {
  const q = (rawQuery || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q || !navigator.onLine) return null;

  // 0. Merriam-Webster v3 APIs (SD4, Thesaurus, Learner's) when user configures key(s) in Vault
  if (hasAnyMerriamKey()) {
    try {
      const mwBundle = await fetchMerriamBundle(q);
      const mwEntry = mwBundleToLexiconEntry(mwBundle);
      if (mwEntry) {
        lexiconMap[q] = mwEntry;
        await db.put('words', { w: q, d: mwEntry });
        if (!vocabKeys.includes(q)) vocabKeys.push(q);
        return mwEntry;
      }
    } catch {}
  }

  // 1. Wiktionary REST API (handles single words, phrasal verbs & idioms cleanly!)
  try {
    const res = await fetch(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(q.replace(/ /g, '_'))}`);
    if (res.ok) {
      const data = await res.json();
      const enBlocks = data?.en || [];
      if (enBlocks.length) {
        const pos = [];
        const meanings = [];
        for (const blk of enBlocks) {
          const pName = (blk.partOfSpeech || (q.includes(' ') ? 'Idiom / Phrase' : 'word'));
          const pLow = pName.toLowerCase();
          if (!pos.includes(pLow)) pos.push(pLow);
          for (const d of (blk.definitions || []).slice(0, 3)) {
            const defTxt = stripHtmlText(d.definition);
            if (!defTxt || defTxt.length < 4) continue;
            const exs = (d.parsedExamples || d.examples || [])
              .map((ex) => stripHtmlText(typeof ex === 'string' ? ex : ex.example || ''))
              .filter((t) => t && t.length >= 8 && t.length <= 180)
              .slice(0, 2);
            meanings.push([pLow, defTxt, exs]);
            if (meanings.length >= 6) break;
          }
        }
        if (meanings.length) {
          const isIdiom = meanings.some((m) => /\bidiomatic\b|\bfigurative\b/i.test(m[1]));
          const label = isIdiom ? 'Idiom' : (pos[0] || 'Phrasal / Phrase');
          const entry = { p: pos, c: q.includes(' ') ? 'communication' : 'general', m: meanings, s: [], a: [], src: 'Wiktionary Live API (Saved Offline)' };
          lexiconMap[q] = entry;
          await db.put('words', { w: q, d: entry });
          if (q.includes(' ') && !phrasesList.some((p) => p.phrase.toLowerCase() === q)) {
            phrasesList.unshift({
              phrase: q,
              type: label,
              source: 'Wiktionary Live (Saved Offline)',
              meanings: meanings.slice(0, 4).map((m, i) => ({
                rank: i + 1,
                meaning: m[1],
                easy: m[2][0] ? [m[2][0]] : [`People often use “${q}” in everyday English.`],
                complex: m[2][1] ? [m[2][1]] : [`In context, “${q}” conveys: ${simplifyMeaningText(m[1])}.`]
              }))
            });
          }
          if (!vocabKeys.includes(q)) vocabKeys.push(q);
          return entry;
        }
      }
    }
  } catch {}

  // 2. DictionaryAPI fallback (audio + definitions)
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(q)}`);
    if (res.ok) {
      const data = await res.json();
      const first = data[0];
      if (first?.meanings?.length) {
        const pos = [], meanings = [], syns = new Set(), ants = new Set();
        for (const m of first.meanings) {
          if (!pos.includes(m.partOfSpeech)) pos.push(m.partOfSpeech);
          for (const d of m.definitions.slice(0, 3)) {
            meanings.push([m.partOfSpeech, d.definition, d.example ? [d.example] : []]);
            (d.synonyms || []).forEach((s) => syns.add(s));
            (d.antonyms || []).forEach((a) => ants.add(a));
          }
        }
        const entry = { p: pos, c: 'general', m: meanings.slice(0, 6), s: [...syns].slice(0, 6), a: [...ants].slice(0, 5), src: 'DictionaryAPI (Saved Offline)' };
        lexiconMap[q] = entry;
        await db.put('words', { w: q, d: entry });
        if (!vocabKeys.includes(q)) vocabKeys.push(q);
        return entry;
      }
    }
  } catch {}
  return null;
}

async function searchIdiomOnline(raw) {
  const q = (raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return;
  const st = $('idiomOnlineStatus');
  st.classList.remove('hidden');
  if (!navigator.onLine) {
    st.textContent = 'You are offline — showing saved local idioms & phrasal verbs only.';
    return;
  }
  st.textContent = `🌐 Fetching “${q}” from ${hasAnyMerriamKey() ? 'Merriam-Webster + ' : ''}Wiktionary live...`;
  const fetched = await fetchOnlinePhraseOrWord(q);
  if (fetched) {
    const newPhrase = {
      phrase: q,
      type: fetched.p?.some((x) => /idiom/i.test(x)) ? 'Idiom' : (q.split(' ').length <= 3 ? 'Phrasal Verb' : 'Idiom'),
      source: fetched.src || 'Online Live (Saved Offline)',
      meanings: (fetched.m || []).slice(0, 4).map((m, i) => ({
        rank: i + 1,
        meaning: m[1],
        easy: m[2]?.[0] ? [m[2][0]] : [`People use “${q}” in everyday English.`],
        complex: m[2]?.[1] ? [m[2][1]] : [`In context, “${q}” means: ${simplifyMeaningText(m[1])}.`]
      }))
    };
    if (newPhrase.meanings.length) await persistCustomPhrase(newPhrase);
    if (fetched.idioms?.length) {
      for (const idm of fetched.idioms) await persistCustomPhrase(idm);
    }
    SFX.success();
    st.textContent = `✓ Found & saved “${q}”${fetched.idioms?.length ? ` (+${fetched.idioms.length} MW idiom(s))` : ''} permanently offline!`;
    renderIdioms(q);
  } else {
    SFX.error();
    st.textContent = `No exact online definition found for “${q}”. Check spelling or tap ✨ Ask AI.`;
  }
}

async function enrichVisibleIdiomsOnline() {
  const st = $('idiomOnlineStatus');
  const btn = $('idiomEnrichBtn');
  if (!st) return;
  st.classList.remove('hidden');
  if (!navigator.onLine) {
    st.textContent = 'You are offline — connect to the internet to enrich & save idioms automatically.';
    return;
  }
  const hasTemplate = (p) => (p.meanings || []).some((m) => (m.easy || []).concat(m.complex || []).some((ex) => /Try using “|expresses:|People often use “/.test(ex)));
  const targets = (lastFilteredIdioms.length ? lastFilteredIdioms : phrasesList)
    .filter((p) => hasTemplate(p) || !(p.meanings?.[0]?.easy?.length))
    .slice(0, 6);
  if (!targets.length) {
    st.textContent = '✓ All visible idioms already have saved examples!';
    return;
  }
  if (btn) btn.disabled = true;
  let updated = 0;
  for (let i = 0; i < targets.length; i++) {
    const p = targets[i];
    st.textContent = `✨ Enriching ${i + 1}/${targets.length}: “${p.phrase}” (${hasAnyMerriamKey() ? 'MW + ' : ''}Wiktionary)...`;
    try {
      const fetched = await fetchOnlinePhraseOrWord(p.phrase);
      if (fetched?.m?.length) {
        const realExs = fetched.m.flatMap((m) => m[2] || []).filter(Boolean);
        if (realExs.length) {
          const enriched = {
            ...p,
            source: `${p.source.split(' · ')[0]} + ${hasAnyMerriamKey() ? 'MW' : 'Wiktionary'} (Saved)`,
            meanings: fetched.m.slice(0, 4).map((m, idx) => ({
              rank: idx + 1,
              meaning: m[1] || p.meanings?.[idx]?.meaning || p.meanings?.[0]?.meaning || '',
              easy: m[2]?.[0] ? [m[2][0]] : [realExs[0]],
              complex: m[2]?.[1] ? [m[2][1]] : [realExs[1] || realExs[0]]
            }))
          };
          await persistCustomPhrase(enriched);
          updated += 1;
        }
      }
    } catch {}
  }
  if (btn) btn.disabled = false;
  syncPhrasesIntoLexicon();
  renderIdioms($('idiomSearchInput')?.value || '');
  SFX.success();
  st.textContent = updated
    ? `✓ Enriched & saved ${updated} idiom(s) permanently into offline storage!`
    : `Checked ${targets.length} idiom(s) — add Merriam-Webster keys in Vault for even deeper examples.`;
}

async function autoEnrichEntryOnline(w, entry) {
  if (!navigator.onLine || !entry) return null;
  const needsDefs = !(entry.m?.length);
  const needsEx = !(entry.m?.[0]?.[2]?.length);
  const needsSyns = !(entry.s?.length);
  const needsIpa = !(entry.i?.[0]);
  if (!needsDefs && !needsEx && !needsSyns && !needsIpa) return null;

  let cur = entry;
  let didGrow = false;

  // Try DictionaryAPI for missing definitions / examples / synonyms / IPA / audio
  if (!w.includes(' ')) {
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
        const incoming = { p: [], m: [], s: [], a: [], i: ['', ''], src: 'DictionaryAPI Enriched' };
        if (first?.phonetic) incoming.i[0] = first.phonetic;
        for (const m of first?.meanings || []) {
          if (m.partOfSpeech && !incoming.p.includes(m.partOfSpeech)) incoming.p.push(m.partOfSpeech);
          for (const d of (m.definitions || []).slice(0, 3)) {
            incoming.m.push([m.partOfSpeech || 'word', d.definition, d.example ? [d.example] : []]);
            (d.synonyms || []).forEach((s) => incoming.s.push(s));
            (d.antonyms || []).forEach((a) => incoming.a.push(a));
          }
        }
        const merged = mergeEntryWithOnline(cur, incoming);
        cur = merged.entry;
        didGrow = didGrow || merged.changed;
      }
    } catch {}
  }

  // Fill still-missing definitions/examples from Wiktionary REST API (great for idioms, phrasals & rare words!)
  if (!(cur.m?.length) || !(cur.m?.[0]?.[2]?.length)) {
    try {
      const res = await fetch(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(w.replace(/ /g, '_'))}`);
      if (res.ok) {
        const data = await res.json();
        const enBlocks = data?.en || [];
        const incoming = { p: [], m: [], s: [], a: [], src: 'Wiktionary Enriched' };
        for (const blk of enBlocks) {
          const pLow = (blk.partOfSpeech || 'word').toLowerCase();
          if (!incoming.p.includes(pLow)) incoming.p.push(pLow);
          for (const d of (blk.definitions || []).slice(0, 3)) {
            const defTxt = stripHtmlText(d.definition);
            if (!defTxt || defTxt.length < 4) continue;
            const exs = (d.parsedExamples || d.examples || [])
              .map((ex) => stripHtmlText(typeof ex === 'string' ? ex : ex.example || ''))
              .filter((t) => t && t.length >= 8 && t.length <= 180)
              .slice(0, 2);
            incoming.m.push([pLow, defTxt, exs]);
          }
        }
        if (incoming.m.length) {
          const merged = mergeEntryWithOnline(cur, incoming);
          cur = merged.entry;
          didGrow = didGrow || merged.changed;
        }
      }
    } catch {}
  }

  if (didGrow) {
    cur.enriched = true;
    cur.updatedAt = Date.now();
    lexiconMap[w] = cur;
    await db.put('words', { w, d: cur });
    await recordEnrichedGrowth(w);
    if (!vocabKeys.includes(w)) {
      vocabKeys.push(w);
      if ($('packStatusPill')) $('packStatusPill').textContent = `${vocabKeys.length.toLocaleString()} Offline`;
    }
    return cur;
  }
  return null;
}

async function lookupWord(word, recordHistory = true) {
  const w = resolveClickableWord(word, lexiconMap) || word.toLowerCase();
  currentWord = w;
  $('searchInput').value = w;
  resizeSearchBox();

  let entry = lexiconMap[w] || (await db.get('words', w))?.d || null;
  let sourceLabel = entry?.src || 'Wiktionary + WordNet (60k Offline)';
  audioUrls = { us: entry?.mwAudio || null, uk: null };

  if (!entry && navigator.onLine) {
    const fetched = await fetchOnlinePhraseOrWord(w);
    if (fetched) {
      entry = fetched;
      sourceLabel = fetched.src || 'Online Auto-Fetch (Saved Offline)';
      await recordEnrichedGrowth(w);
      if (fetched.idioms?.length) {
        for (const idm of fetched.idioms) await persistCustomPhrase(idm);
      }
    }
  }

  // Enrich US/UK real audio when online for single words
  if (navigator.onLine && !w.includes(' ')) {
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
      }
    } catch {}
  }

  if (!entry) {
    $('wordTitle').textContent = w;
    $('quickSnapGrid').innerHTML = `<div class="subcard" style="padding:10px;font-size:13px;">${navigator.onLine ? `No online dictionary entry found for “${escHtml(w)}”. Check spelling or configure Merriam-Webster keys in Vault.` : `Word not found in offline pack yet. Connect online once and LexiSpark will fetch & save it automatically!`}</div>`;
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
  $('entrySourceText').textContent = navigator.onLine
    ? (entry.enriched ? 'Enriched · Saved Offline' : 'Online · Saved Offline')
    : (entry.enriched ? 'Offline (Auto-Enriched)' : '60k+ Offline Mode');
  $('sourceLabel').textContent = sourceLabel;
  $('wordTitle').textContent = w;
  $('bookMarkWord').textContent = w;
  $('wordPosTag').textContent = (entry.p || ['word']).join(' · ');
  const rankIdx = vocabKeys.indexOf(w);
  const tier = getDifficultyTier(rankIdx);
  $('wordTierTag').textContent = tier.label;
  $('wordTierTag').style.color = tier.color;
  $('wordTierTag').style.borderColor = tier.color;
  $('usIpa').textContent = entry.i?.[0] || `/${w}/`;
  $('ukIpa').textContent = entry.i?.[1] || `/${w}/`;

  renderHeroVisual(w, entry);
  renderVerbSection(w, entry.p || []);
  renderQuickSnap(w, entry);
  renderWordDNA(w);
  renderMerriamPanel(w);
  renderWordFormsExtra(w, entry);
  renderEtymology(w, entry);
  renderMindWeb(w, entry);
  renderWordSpectrum(entry);
  renderCollocations(w, entry);
  renderShadowing(w, entry);
  renderRelatedPhrasals(w);
  renderRankedSenses(w, entry);
  renderWordFamily(w);
  await renderSavedNotes(w);
  await refreshVaultStats();

  // Progressive background auto-enrichment when online so local offline storage keeps growing!
  if (navigator.onLine) {
    autoEnrichEntryOnline(w, entry).then((grown) => {
      if (grown && currentWord === w) {
        currentEntry = grown;
        $('entrySourceText').textContent = '✨ Enriched · Saved Offline';
        if (grown.i?.[0]) $('usIpa').textContent = grown.i[0];
        if (grown.i?.[1]) $('ukIpa').textContent = grown.i[1];
        renderQuickSnap(w, grown);
        renderWordSpectrum(grown);
        renderRankedSenses(w, grown);
        renderShadowing(w, grown);
      }
    });
  }

  if (navigator.onLine && !getBundledAiImage(w) && !entry.wikiImg && !['apple', 'dog', 'cat'].includes(w) && !w.startsWith('author') && (entry.p?.[0] === 'noun' || w.includes(' '))) {
    fetchWikiThumbnail(w);
  }
}

async function fetchWikiThumbnail(w) {
  try {
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(w)}`);
    if (!res.ok) return;
    const data = await res.json();
    const imgUrl = data?.thumbnail?.source;
    if (imgUrl) {
      if (lexiconMap[w]) {
        lexiconMap[w].wikiImg = imgUrl;
        lexiconMap[w].enriched = true;
        db.put('words', { w, d: lexiconMap[w] }).catch(() => {});
      }
      if (currentWord === w) {
        $('heroVisualBox').innerHTML = getAnimatedCoreVisualSVG(w, currentEntry, imgUrl);
      }
    }
  } catch {}
}

function renderHeroVisual(w, entry) {
  $('heroVisualBox').innerHTML = getAnimatedCoreVisualSVG(w, entry, entry?.wikiImg || null);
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
      <span style="font-size:11px;color:var(--muted);">${members.length} related words in 60k+ pack</span>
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

function renderQuickSnap(w, entry) {
  const phrases = getSimpleSnapPhrases(w, entry);
  $('quickSnapGrid').innerHTML = phrases.map((p, i) => `
    <div class="card" style="padding:10px;font-size:13px;font-weight:600;display:flex;gap:8px;align-items:flex-start;">
      <span style="color:var(--primary);font-weight:800;">${i + 1}.</span>
      <span>${linkifyText(p)}</span>
    </div>`).join('');
}

function renderRelatedPhrasals(w) {
  const box = $('relatedPhrasalsCard');
  if (w.includes(' ')) {
    box.classList.add('hidden');
    return;
  }
  const matches = [];
  const seen = new Set();
  const addMatch = (phrase, typeLbl, meaning) => {
    const low = phrase.toLowerCase();
    if (seen.has(low) || matches.length >= 16) return;
    seen.add(low);
    matches.push({ phrase, typeLbl: typeLbl || 'Phrasal / Idiom', meaning: simplifyMeaningText(meaning || '') });
  };
  const rxWord = new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
  for (const p of phrasesList) {
    if (p.phrase.toLowerCase().startsWith(w + ' ') || rxWord.test(p.phrase)) {
      addMatch(p.phrase, p.type, p.meanings?.[0]?.meaning || '');
    }
  }
  if (matches.length < 16) {
    for (let i = 0; i < vocabKeys.length; i++) {
      const k = vocabKeys[i];
      if (k.startsWith(w + ' ')) {
        addMatch(k, lexiconMap[k]?.p?.[0] || 'phrasal verb', lexiconMap[k]?.m?.[0]?.[1] || '');
      }
      if (matches.length >= 16) break;
    }
  }
  if (!matches.length) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
      <span style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:var(--sky);">🔗 Phrasal Verbs &amp; Idioms with “${escHtml(w)}”</span>
      <span style="font-size:11px;color:var(--muted);">${matches.length} related (tap any to open)</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;">
      ${matches.map((item) => `
        <button class="subcard ph-jump" data-ph="${escHtml(item.phrase)}" style="padding:10px 12px;text-align:left;cursor:pointer;border-color:rgba(56,189,248,0.32);display:flex;flex-direction:column;gap:3px;color:var(--fg);">
          <div style="display:flex;justify-content:space-between;gap:6px;align-items:center;">
            <span style="font-weight:800;font-size:13px;color:var(--sky);">${escHtml(item.phrase)}</span>
            <span style="font-size:9px;text-transform:uppercase;color:var(--muted);">${escHtml(item.typeLbl)}</span>
          </div>
          <span style="font-size:11px;color:var(--muted);line-height:1.35;">${escHtml(item.meaning || 'Tap to view full usage & examples')}</span>
        </button>`).join('')}
    </div>`;
  box.querySelectorAll('.ph-jump').forEach((b) => {
    b.onclick = () => lookupWord(b.dataset.ph, true);
  });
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
  return (txt || '').replace(/\b([a-zA-Z]{2,})\b/g, (m) => {
    const resolved = resolveClickableWord(m, lexiconMap);
    return resolved ? `<span class="tap-word" data-tap="${resolved}" title="Click to look up '${resolved}'">${m}</span>` : m;
  });
}

function buildFallbackExamples(w, pos, def) {
  if (pos === 'verb') {
    return [`People often ${w} in everyday situations.`, `Try to ${w} when you need to ${simplifyMeaningText(def).toLowerCase()}.`];
  }
  if (pos === 'adj') {
    return [`The response was remarkably ${w}.`, `Everyone noticed how ${w} it felt.`];
  }
  if (pos === 'prep') {
    return [`The key is ${w} the table.`, `We walked ${w} the room together.`];
  }
  if (pos === 'conj') {
    return [`I wanted to stay, ${w} it was getting late.`, `We spoke calmly ${w} clearly.`];
  }
  return [`This is a clear example of a ${w}.`, `Many people talk about ${w} in daily life.`];
}

function renderWordFormsExtra(w, entry) {
  const card = $('wordFormsCard');
  if (!card) return;
  const forms = (entry?.f || []).filter((pair) => Array.isArray(pair) && pair[0] && pair[1]);
  if (!forms.length) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
      <span style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted);">🔤 Key Word Forms &amp; Inflections</span>
      <span style="font-size:11px;color:var(--sky);">Tap 🔊 to hear</span>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;">
      ${forms.map(([val, lbl]) => `
        <button class="pill extra-form-say" data-say="${escHtml(val)}" style="padding:6px 12px;border-color:rgba(56,189,248,0.4);">
          <span style="font-weight:800;">${escHtml(val)}</span>
          <span style="font-size:10px;color:var(--muted);">${escHtml(lbl)}</span>
          <span>🔊</span>
        </button>`).join('')}
    </div>`;
  card.querySelectorAll('.extra-form-say').forEach((b) => {
    b.onclick = () => speakWord(b.dataset.say, 'en-US');
  });
}

function renderEtymology(w, entry) {
  const card = $('etymologyCard');
  if (!card) return;
  const etym = (entry?.e || '').trim();
  if (!etym) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <span style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:var(--warning);">📜 Word Origin / Etymology</span>
      <span style="font-size:11px;color:var(--muted);">Wiktionary</span>
    </div>
    <div style="font-size:13px;line-height:1.5;color:var(--fg);">${linkifyText(etym)}</div>`;
}

function renderRankedSenses(w, entry) {
  const meanings = entry.m || [];
  const counts = {};
  meanings.forEach((m) => { counts[m[0]] = (counts[m[0]] || 0) + 1; });
  const posKeys = Object.keys(counts);

  const banner = $('multiPosBanner');
  if (posKeys.length > 1) {
    banner.classList.remove('hidden');
    banner.innerHTML = `✨ <strong>Multi-Role Word:</strong> “${w}” is used as <strong>${posKeys.map((p) => p.toUpperCase()).join(' · ')}</strong> (${meanings.length} ranked meanings below).`;
  } else {
    banner.classList.add('hidden');
  }

  $('posFilterBar').innerHTML = `<button class="pill pos-pill" data-pos="all" style="background:var(--primary);color:#fff;">All (${meanings.length})</button>` +
    Object.entries(counts).map(([p, c]) => `<button class="pill pos-pill" data-pos="${p}">${p} (${c})</button>`).join('');

  $('posFilterBar').querySelectorAll('.pos-pill').forEach((b) => {
    b.onclick = () => {
      SFX.click();
      const target = b.dataset.pos;
      document.querySelectorAll('.sense-card').forEach((c) => c.classList.toggle('hidden', target !== 'all' && c.dataset.pos !== target));
    };
  });

  const regSet = new Set(['formal', 'informal', 'slang', 'literary', 'figurative', 'colloquial', 'US', 'UK', 'British', 'American', 'idiomatic']);
  $('rankedSensesList').innerHTML = meanings.map((m, idx) => {
    const exList = (m[2] || []).filter(Boolean);
    const gramTags = (m[3] || []).filter(Boolean);
    const badgesHtml = gramTags.map((tg) => `<span class="oxford-tag${regSet.has(tg) ? ' reg' : ''}">${escHtml(tg)}</span>`).join('');
    const examplesHtml = exList.length
      ? exList.map((ex) => `<div style="padding-left:10px;border-left:2px solid rgba(99,102,241,0.45);">“${linkifyText(ex)}”</div>`).join('')
      : `<div style="padding-left:10px;border-left:2px dashed var(--border);font-size:12px;font-style:italic;opacity:0.78;">No verified word-specific example stored for this sense yet — tap <strong>✨ Ask AI</strong> for extra sentences.</div>`;
    return `
    <div class="card sense-card" data-pos="${m[0]}" style="padding:14px;display:flex;flex-direction:column;gap:8px;">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span style="width:24px;height:24px;border-radius:50%;background:var(--primary);color:#fff;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;">${idx + 1}</span>
        <span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px;background:rgba(99,102,241,0.16);color:#818cf8;text-transform:uppercase;">${m[0]}</span>
        ${badgesHtml}
      </div>
      <div style="font-size:14px;line-height:1.5;padding-left:32px;">${linkifyText(m[1])}</div>
      <div style="padding-left:32px;display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--muted);">
        ${examplesHtml}
      </div>
    </div>`;
  }).join('');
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
      ${list.length ? list.map((c) => `<span class="subcard" style="padding:5px 10px;font-size:12px;border-color:rgba(99,102,241,0.35);">${linkifyText(c)}</span>`).join('') : '<span style="font-size:12px;color:var(--muted);">Common pairing examples appear here.</span>'}
    </div>`;
}

function renderShadowing(w, entry) {
  const sentence = entry?.m?.[0]?.[2]?.[0] || `I use the word ${w} every day.`;
  $('shadowingCard').innerHTML = `
    <span style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted);">🗣️ Speaking Shadowing</span>
    <div style="font-size:13px;font-weight:600;">“${linkifyText(sentence)}”</div>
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
  const norm = normalizeQueryTokens(q);
  const filtered = phrasesList.filter((p) => {
    if (!q) return true;
    const lp = p.phrase.toLowerCase();
    return lp.includes(q) || lp.includes(norm) || p.type.toLowerCase().includes(q) ||
      p.meanings.some((m) => m.meaning.toLowerCase().includes(q));
  });
  lastFilteredIdioms = filtered;
  const list = filtered.slice(0, 40);
  $('idiomsList').innerHTML = (list.length ? list.map((p) => `
    <div class="card" style="padding:16px;display:flex;flex-direction:column;gap:10px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <button class="pill idm-open" data-ph="${p.phrase}" style="font-weight:800;font-size:15px;border-color:var(--primary);">${p.phrase} 🔍</button>
        <span style="font-size:11px;padding:2px 8px;border-radius:6px;background:rgba(99,102,241,0.16);color:#818cf8;font-weight:700;">${p.type} · ${p.source}</span>
      </div>
      <div class="subcard" style="padding:8px;max-width:360px;">${getIdiomVisualSVG(p.phrase, p.meanings?.[0]?.meaning || '')}</div>
      ${p.meanings.map((m) => `
        <div class="subcard" style="padding:12px;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;gap:8px;align-items:flex-start;">
            <span style="width:20px;height:20px;border-radius:50%;background:var(--primary);color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${m.rank}</span>
            <div style="font-weight:600;font-size:14px;">${linkifyText(m.meaning)}</div>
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
    </div>`).join('') : `<div class="card" style="padding:20px;text-align:center;display:flex;flex-direction:column;gap:10px;align-items:center;color:var(--muted);">
      <div>No offline match for <strong>“${escHtml(q)}”</strong>.</div>
      <button id="idiomEmptyFetchBtn" class="btn btn-primary">🌐 Search Online &amp; Save “${escHtml(q)}”</button>
    </div>`)
    + (filtered.length > 40 ? `<div style="text-align:center;font-size:12px;color:var(--muted);padding:6px;">Showing 40 of ${filtered.length} matches — type to filter further.</div>` : '');

  if ($('idiomEmptyFetchBtn')) {
    $('idiomEmptyFetchBtn').onclick = () => searchIdiomOnline(q);
  }
  $('idiomsList').querySelectorAll('.idm-open').forEach((b) => {
    b.onclick = () => { switchTab('pulse'); handleSearchInput(b.dataset.ph); };
  });
}

// --- ARENA (16 WORD-LOCKED VISUAL, PUZZLE & DNA GAMES) ---
const escHtml = (s) => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

function shuffleArr(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function awardArenaXP(pts, w) {
  gameScore += pts;
  $('arenaScorePill').textContent = `✨ Score: ${gameScore}`;
  $('arenaScorePill').classList.add('celebrate');
  db.get('history', w).then((h) => {
    if (h) {
      h.mastered = true;
      db.put('history', h);
    }
  });
}

function getRelatedWords(w, entry) {
  const out = [];
  const push = (cand) => {
    const c = (cand || '').trim().toLowerCase();
    if (c && c !== w && !out.includes(c)) out.push(c);
  };
  (entry?.s || []).forEach(push);
  const fam = findWordFamily(w, vocabKeys);
  (fam.members || []).forEach(push);
  if (!w.includes(' ')) {
    const prefix = `${w} `;
    for (const k of vocabKeys) {
      if (k.startsWith(prefix)) {
        push(k);
        if (out.length >= 10) break;
      }
    }
  }
  return out;
}

function getDistractorWords(excludeWords, targetPos, count = 3) {
  const skip = new Set((excludeWords || []).map((x) => (x || '').toLowerCase()));
  const samePos = [];
  const other = [];
  const limit = Math.min(vocabKeys.length, 3000);
  for (let i = 0; i < 160 && (samePos.length < count * 2 || other.length < count * 2); i++) {
    const k = vocabKeys[Math.floor(Math.random() * limit)];
    if (!k || skip.has(k) || !lexiconMap[k]?.m?.[0]?.[1]) continue;
    skip.add(k);
    const item = {
      w: k,
      pos: lexiconMap[k].p?.[0] || 'word',
      def: simplifyMeaningText(lexiconMap[k].m[0][1])
    };
    if (targetPos && (lexiconMap[k].p || []).includes(targetPos)) samePos.push(item);
    else other.push(item);
  }
  return [...samePos, ...other].slice(0, count);
}

function renderDnaVisualCards(dna, { hidePart = null, summary = '' } = {}) {
  const chip = (role, obj, color, bg, hidden) => {
    const partText = hidden ? '?' : obj.part;
    const meanText = hidden ? 'Decode this part below ↓' : obj.meaning;
    return `<div class="subcard" style="padding:12px;border-color:${color};background:${bg};flex:1;min-width:130px;${hidden ? 'border-style:dashed;' : ''}">
      <div style="font-size:10px;font-weight:800;letter-spacing:0.06em;color:${color};text-transform:uppercase;">${role}</div>
      <div style="font-size:19px;font-weight:800;margin:3px 0;">${escHtml(partText)}</div>
      <div style="font-size:12px;color:var(--muted);line-height:1.35;">${escHtml(meanText)}</div>
    </div>`;
  };
  const parts = [];
  if (dna.prefix) parts.push(chip('Prefix', dna.prefix, 'var(--sky)', 'rgba(56,189,248,0.10)', hidePart === 'prefix'));
  parts.push(chip('Core Root', dna.core, '#818cf8', 'rgba(99,102,241,0.13)', hidePart === 'core'));
  if (dna.suffix) parts.push(chip('Suffix', dna.suffix, 'var(--warning)', 'rgba(245,158,11,0.10)', hidePart === 'suffix'));
  const summaryHtml = summary ? `<div class="subcard" style="padding:10px 12px;border-color:rgba(16,185,129,0.45);background:rgba(16,185,129,0.08);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
    <span style="font-size:11px;font-weight:800;color:var(--success);text-transform:uppercase;">✨ 2–4 Word Meaning</span>
    <span style="font-size:14px;font-weight:800;color:var(--fg);">${escHtml(hidePart === 'summary' ? 'Select the right meaning below ↓' : summary)}</span>
  </div>` : '';
  return `<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:stretch;">${parts.join('<div style="display:flex;align-items:center;font-weight:800;color:var(--muted);">+</div>')}</div>${summaryHtml}`;
}

function wireGameOptHandlers(body, w, xp = 10, onWin = null) {
  body.querySelectorAll('.game-opt').forEach((opt) => {
    opt.onclick = () => {
      const ok = opt.dataset.ok === '1';
      const fb = $('gameFb');
      if (fb) fb.classList.remove('hidden');
      if (ok) {
        SFX.fanfare();
        opt.style.borderColor = 'var(--success)';
        opt.style.background = 'rgba(16,185,129,0.16)';
        awardArenaXP(xp, w);
        if (fb) {
          fb.style.color = 'var(--success)';
          fb.textContent = `✓ Spot on! +${xp} XP`;
        }
        if (onWin) onWin();
      } else {
        SFX.error();
        opt.style.borderColor = 'var(--error)';
        if (fb) {
          fb.style.color = 'var(--error)';
          fb.textContent = '✗ Not quite — check the visual DNA & meaning clue!';
        }
      }
    };
  });
}

async function loadArenaWord(rawW) {
  const raw = (rawW || '').trim().toLowerCase();
  if (!raw) return;
  SFX.click();
  const msg = $('arenaLoadMsg');
  const norm = normalizeQueryTokens(raw);
  let w = lexiconMap[raw] ? raw : (lexiconMap[norm] ? norm : (resolveClickableWord(raw, lexiconMap) || raw));
  let entry = lexiconMap[w] || (await db.get('words', w))?.d || null;

  if (!entry) {
    const pm = phrasesList.find((p) => {
      const lp = p.phrase.toLowerCase();
      return lp === raw || lp === norm || lp.startsWith(norm);
    });
    if (pm) {
      w = pm.phrase.toLowerCase();
      entry = {
        p: [pm.type],
        c: 'communication',
        m: pm.meanings.map((m) => [pm.type, m.meaning, [...(m.easy || []), ...(m.complex || [])]]),
        s: [], a: [], src: pm.source
      };
      lexiconMap[w] = entry;
    }
  }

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
          entry = { p: pos, c: 'general', m: meanings.slice(0, 6), s: [], a: [], src: 'Live Dictionary API' };
          lexiconMap[w] = entry;
          await db.put('words', { w, d: entry });
        }
      }
    } catch {}
  }

  if (!entry) {
    SFX.error();
    msg.textContent = `“${raw}” was not found in the 60k+ offline lexicon. Check spelling or try another word.`;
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
  if (reelTimer) { clearInterval(reelTimer); reelTimer = null; }
  document.querySelectorAll('.gmode-btn').forEach((b) => {
    b.className = b.dataset.mode === mode ? 'btn btn-primary gmode-btn' : 'btn gmode-btn';
  });

  const body = $('arenaBody');
  const w = currentWord || 'get';
  if (!currentEntry && lexiconMap[w]) currentEntry = lexiconMap[w];
  const entry = currentEntry || lexiconMap[w] || { p: ['word'], m: [['word', 'common English word', []]], s: [], a: [] };
  const dna = analyzeWordDNA(w, lexiconMap);
  const def = entry?.m?.[0]?.[1] || 'core vocabulary word';
  const simpleDef = simplifyMeaningText(def);
  const dnaSummary = dna.summary || simpleDef;
  const pos = entry?.p?.[0] || 'word';
  const posAll = (entry?.p || [pos]).map((x) => x.toUpperCase()).join(' · ');
  const related = getRelatedWords(w, entry);

  if (mode === 'arcade') {
    const gParam = pendingArcadeGame ? `?game=${encodeURIComponent(pendingArcadeGame)}` : '';
    pendingArcadeGame = '';
    const srcUrl = `./games/arcade.html${gParam}`;
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <span style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🕹️ PlayVerse · English Language Arcade</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button id="openPvFromArenaBtn" class="pill" style="font-size:11px;cursor:pointer;">☰ All Games</button>
          <a href="${srcUrl}" target="_blank" rel="noopener" class="pill" style="font-size:11px;text-decoration:none;color:var(--sky);">↗ Open Fullscreen</a>
        </div>
      </div>
      <div style="border-radius:16px;overflow:hidden;border:1px solid var(--border);background:#070615;height:680px;">
        <iframe src="${srcUrl}" title="LexiSpark English Language Arcade" style="width:100%;height:100%;border:0;display:block;" loading="lazy"></iframe>
      </div>
    `;
    const pvBtn = $('openPvFromArenaBtn');
    if (pvBtn) pvBtn.onclick = () => openPlayVerse();
    return;
  }

  if (reelAutoTimer) { clearTimeout(reelAutoTimer); reelAutoTimer = null; }
  if (reelKeyHandler) { document.removeEventListener('keydown', reelKeyHandler); reelKeyHandler = null; }

  if (mode === 'reel') {
    const REEL_KEY = 'lexispark_reel_stats_v1';
    const defaultStats = { xp: 0, streak: 0, bestStreak: 0, played: 0, correct: 0, skills: { idioms: 0, dna: 0, meaning: 0, speed: 0 } };
    let rStats = { ...defaultStats, skills: { ...defaultStats.skills } };
    try {
      const saved = JSON.parse(localStorage.getItem(REEL_KEY) || '{}');
      rStats = { ...defaultStats, ...saved, skills: { ...defaultStats.skills, ...(saved.skills || {}) } };
    } catch {}
    const saveReelStats = () => { try { localStorage.setItem(REEL_KEY, JSON.stringify(rStats)); } catch {} };

    const pickNextItem = () => {
      if (reelPoolMode === 'current') {
        return { kind: w.includes(' ') ? 'idiom' : 'word', term: w, entry };
      }
      const useIdiom = reelPoolMode === 'idioms' || (reelPoolMode === 'mixed' && phrasesList.length && Math.random() < 0.45);
      if (useIdiom && phrasesList.length) {
        const pm = phrasesList[Math.floor(Math.random() * phrasesList.length)];
        const m0 = pm.meanings?.[0] || { meaning: 'Common English expression', easy: [], complex: [] };
        return {
          kind: 'idiom',
          term: pm.phrase,
          type: pm.type || 'Idiom',
          def: m0.meaning,
          ex: m0.easy?.[0] || m0.complex?.[0] || `We used “${pm.phrase}” naturally in conversation.`,
          source: pm.source || 'Idioms Pack'
        };
      }
      const pool = vocabKeys.slice(0, Math.min(8000, vocabKeys.length));
      for (let tries = 0; tries < 20 && pool.length; tries++) {
        const rw = pool[Math.floor(Math.random() * pool.length)];
        const re = lexiconMap[rw];
        if (re?.m?.[0]?.[1] && !rw.includes(' ') && re.m[0][1].length >= 10) {
          return { kind: 'word', term: rw, entry: re };
        }
      }
      return { kind: 'word', term: w, entry };
    };

    const renderSkillBar = (label, icon, pts, color) => {
      const lvl = Math.floor(pts / 50) + 1;
      const pct = Math.min(100, Math.round(((pts % 50) / 50) * 100));
      return `<div class="reel-skill-card">
        <div style="display:flex;justify-content:space-between;font-weight:700;">
          <span>${icon} ${label}</span>
          <span style="color:${color};">L${lvl}</span>
        </div>
        <div class="reel-skill-bar"><div class="reel-skill-fill" style="width:${pct}%;background:${color};"></div></div>
      </div>`;
    };

    const renderReelCard = () => {
      if (reelTimer) { clearInterval(reelTimer); reelTimer = null; }
      if (reelAutoTimer) { clearTimeout(reelAutoTimer); reelAutoTimer = null; }

      const item = pickNextItem();
      const term = item.term;
      const isIdiom = item.kind === 'idiom';
      const itemEntry = isIdiom ? (lexiconMap[term] || null) : item.entry;
      const itemDna = analyzeWordDNA(term, lexiconMap);
      const itemPos = isIdiom ? (item.type || 'Idiom / Phrase') : (itemEntry?.p?.[0] || 'word');
      const itemDef = isIdiom ? item.def : (itemEntry?.m?.[0]?.[1] || 'core vocabulary word');
      const itemSimple = simplifyMeaningText(itemDef);
      const itemEx = isIdiom
        ? item.ex
        : (itemEntry?.m?.[0]?.[2]?.[0] || buildFallbackExamples(term, itemPos, itemDef)[0]);
      const exMasked = itemEx.replace(new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\w*`, 'ig'), '_____');
      const correctTxt = itemSimple || itemDef;

      // Build 2 smart distractors
      let distractorTexts = [];
      if (isIdiom && phrasesList.length >= 4) {
        const shuffledP = shuffleArr(phrasesList.filter((p) => p.phrase.toLowerCase() !== term.toLowerCase()));
        distractorTexts = shuffledP.slice(0, 2).map((p) => simplifyMeaningText(p.meanings?.[0]?.meaning || 'Another expression'));
      } else {
        const rel = itemEntry ? getRelatedWords(term, itemEntry) : [];
        distractorTexts = getDistractorWords([term, ...rel], itemPos, 2).map((d) => d.def);
      }
      const opts = shuffleArr([
        { t: correctTxt, ok: true },
        ...distractorTexts.map((t) => ({ t, ok: false }))
      ]);

      const frames = isIdiom
        ? [
            { tag: 'SCENE 1 / 4 · ANIMATED IDIOM', title: `${itemPos} · Feel the metaphor!`, caption: 'Watch the animated visual clue and guess the real meaning.' },
            { tag: 'SCENE 2 / 4 · WORD CLUE', title: `Phrase: ${term.split(' ').length} words`, caption: `Starts with “${term.split(' ')[0]}…” — think figuratively!` },
            { tag: 'SCENE 3 / 4 · IN CONTEXT', title: 'Complete the sentence mentally:', caption: `“${exMasked}”` },
            { tag: 'SCENE 4 / 4 · FULL REVEAL', title: `“${term}”`, caption: correctTxt }
          ]
        : [
            { tag: 'SCENE 1 / 4 · VISUAL CLUE', title: `${itemPos.toUpperCase()} · Watch the scene!`, caption: itemDna.prefix || itemDna.suffix ? `Contains ${itemDna.prefix ? itemDna.prefix.part + ' ' : ''}${itemDna.suffix ? '…' + itemDna.suffix.part : ''}` : 'Focus on the visual scene & feel.' },
            { tag: 'SCENE 2 / 4 · DNA & ORIGIN', title: `Core Root: “${itemDna.core.part}”`, caption: itemDna.core.meaning },
            { tag: 'SCENE 3 / 4 · REAL CONTEXT', title: 'Complete the sentence mentally:', caption: `“${exMasked}”` },
            { tag: 'SCENE 4 / 4 · FINAL REVEAL', title: `“${term}”`, caption: itemDna.summary || correctTxt }
          ];

      const aiBg = getBundledAiImage(term) || itemEntry?.wikiImg || AI_ZONE_IMAGES.bubbles;
      const visualBg = isIdiom
        ? `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:10px;background:radial-gradient(circle at 25% 20%,rgba(99,102,241,0.38),rgba(11,16,32,0.95));">${getIdiomVisualSVG(term, itemDef, false)}</div>`
        : `<img id="reelBgImg" class="reel-bg-img" src="${aiBg}" alt="${escHtml(term)}" />`;

      let step = 0;
      let paused = false;
      let answered = false;
      const cardStartTs = Date.now();
      const mult = Math.min(3, 1 + Math.floor(rStats.streak / 3));
      const lvl = Math.floor(rStats.xp / 100) + 1;
      const acc = rStats.played ? Math.round((rStats.correct / rStats.played) * 100) : 0;

      body.innerHTML = `
        <div class="reel-hud">
          <span style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🎬 Endless LexiReel ${isIdiom ? '· Idiom' : '· Vocab'}</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <span class="pill" style="font-size:11px;color:var(--warning);border-color:rgba(245,158,11,0.45);">🔥 ${rStats.streak} (Best ${rStats.bestStreak})</span>
            <span class="pill" style="font-size:11px;color:var(--sky);border-color:rgba(56,189,248,0.45);">⚡ ${mult}× Combo</span>
            <span class="pill" style="font-size:11px;color:var(--success);border-color:rgba(16,185,129,0.45);">L${lvl} · ${rStats.xp} XP · ${acc}%</span>
          </div>
        </div>

        <div class="reel-mode-row">
          ${[['mixed', '∞ Mixed'], ['idioms', '∞ Idioms & Phrases'], ['vocab', '∞ Vocab'], ['current', 'Current Word']].map(([k, lbl]) =>
            `<button class="pill reel-pool-btn" data-pool="${k}" style="font-size:11px;${reelPoolMode === k ? 'background:var(--primary);color:#fff;border-color:var(--primary);' : ''}">${lbl}</button>`
          ).join('')}
          <button id="reelAutoBtn" class="pill" style="font-size:11px;margin-left:auto;${reelAutoNext ? 'border-color:var(--success);color:var(--success);' : ''}">${reelAutoNext ? '🔁 Auto-Next On' : '🔁 Auto-Next Off'}</button>
        </div>

        <div class="reel-skills-grid">
          ${renderSkillBar('Idioms', '💬', rStats.skills.idioms, '#f59e0b')}
          ${renderSkillBar('DNA', '🧬', rStats.skills.dna, '#a855f7')}
          ${renderSkillBar('Meaning', '📖', rStats.skills.meaning, '#38bdf8')}
          ${renderSkillBar('Speed', '⚡', rStats.skills.speed, '#10b981')}
        </div>

        <div class="reel-stage" id="reelStageBox">
          ${visualBg}
          <div class="reel-overlay">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <span id="reelTag" style="font-size:10px;font-weight:800;letter-spacing:0.08em;padding:3px 9px;border-radius:999px;background:rgba(99,102,241,0.82);">${frames[0].tag}</span>
              <div style="display:flex;gap:5px;">
                <button id="reelAudioBtn" class="pill" style="font-size:10.5px;padding:3px 8px;background:rgba(15,23,42,0.75);color:#fff;border-color:rgba(255,255,255,0.28);">🔊 Speak</button>
                <button id="reelToggleBtn" class="pill" style="font-size:10.5px;padding:3px 8px;background:rgba(15,23,42,0.75);color:#fff;border-color:rgba(255,255,255,0.28);">⏸ Pause</button>
                <button id="reelHintBtn" class="pill" style="font-size:10.5px;padding:3px 8px;background:rgba(15,23,42,0.75);color:#fde047;border-color:rgba(250,204,21,0.45);">💡 Hint</button>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:5px;">
              <div id="reelTitle" style="font-size:19px;font-weight:800;text-shadow:0 2px 10px rgba(0,0,0,0.8);">${escHtml(frames[0].title)}</div>
              <div id="reelCap" style="font-size:13px;line-height:1.4;color:#e2e8f0;text-shadow:0 1px 6px rgba(0,0,0,0.85);">${escHtml(frames[0].caption)}</div>
              <div style="height:5px;border-radius:99px;background:rgba(255,255,255,0.22);overflow:hidden;margin-top:4px;">
                <div id="reelProgBar" style="height:100%;width:25%;background:linear-gradient(90deg,#38bdf8,#10b981);transition:width 0.35s ease;"></div>
              </div>
            </div>
          </div>
        </div>

        <div id="reelHintBox" class="subcard hidden" style="padding:8px 12px;font-size:12px;border-color:rgba(245,158,11,0.45);color:var(--warning);"></div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div style="font-size:14px;font-weight:600;">Guess the meaning of <strong>“${escHtml(term)}”</strong> <span style="font-size:11px;color:var(--muted);">(${escHtml(itemPos)})</span>:</div>
          <span style="font-size:11px;color:var(--muted);">Keys: <code>1–3</code> · <code>Space</code> · <code>→</code></span>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;">
          ${opts.map((o, idx) => `<button class="btn reel-opt" data-idx="${idx}" data-ok="${o.ok ? '1' : '0'}" style="justify-content:flex-start;text-align:left;padding:11px 14px;"><span style="opacity:0.6;font-size:11px;margin-right:6px;">[${idx + 1}]</span> ${escHtml(o.t)}</button>`).join('')}
        </div>

        <div id="reelFbBox" class="hidden"></div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between;align-items:center;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button id="reelSaveBtn" class="btn" style="font-size:12px;">📖 Save to Book Marks</button>
            <button id="reelOpenPulseBtn" class="btn" style="font-size:12px;">🔍 Full Entry</button>
          </div>
          <button id="reelNextBtn" class="btn btn-primary" style="font-size:13px;">Next Reel →</button>
        </div>
      `;

      const paintFrame = () => {
        const f = frames[step];
        if (!$('reelTag')) return;
        $('reelTag').textContent = f.tag;
        $('reelTitle').textContent = f.title;
        $('reelCap').textContent = f.caption;
        $('reelProgBar').style.width = `${((step + 1) / frames.length) * 100}%`;
      };
      const startLoop = () => {
        if (reelTimer) clearInterval(reelTimer);
        reelTimer = setInterval(() => {
          if (paused) return;
          step = (step + 1) % frames.length;
          paintFrame();
        }, 2500);
      };
      startLoop();

      body.querySelectorAll('.reel-pool-btn').forEach((b) => {
        b.onclick = () => {
          SFX.click();
          reelPoolMode = b.dataset.pool;
          renderReelCard();
        };
      });

      $('reelAutoBtn').onclick = () => {
        SFX.click();
        reelAutoNext = !reelAutoNext;
        $('reelAutoBtn').textContent = reelAutoNext ? '🔁 Auto-Next On' : '🔁 Auto-Next Off';
        $('reelAutoBtn').style.borderColor = reelAutoNext ? 'var(--success)' : '';
        $('reelAutoBtn').style.color = reelAutoNext ? 'var(--success)' : '';
      };

      $('reelAudioBtn').onclick = () => speakWord(`${term}. ${itemEx}`, 'en-US');
      $('reelToggleBtn').onclick = () => {
        paused = !paused;
        $('reelToggleBtn').textContent = paused ? '▶ Play' : '⏸ Pause';
        $('reelBgImg')?.classList.toggle('paused', paused);
      };
      $('reelHintBtn').onclick = () => {
        SFX.click();
        const hb = $('reelHintBox');
        if (!hb) return;
        hb.classList.remove('hidden');
        hb.innerHTML = isIdiom
          ? `💡 <strong>Context Clue:</strong> “${escHtml(exMasked)}”`
          : `💡 <strong>Word DNA Clue:</strong> Root <code>${escHtml(itemDna.core.part)}</code> (${escHtml(itemDna.core.meaning)})${itemEntry?.s?.[0] ? ` · Similar to <em>${escHtml(itemEntry.s[0])}</em>` : ''}`;
      };
      $('reelSaveBtn').onclick = async () => {
        SFX.success();
        const rec = (await db.get('notes', term)) || { w: term, items: [] };
        rec.items.unshift({ text: `${itemDef} — “${itemEx}”`, source: 'Endless LexiReel' });
        await db.put('notes', rec);
        $('reelSaveBtn').textContent = '✓ Saved!';
      };
      $('reelOpenPulseBtn').onclick = () => { switchTab('pulse'); lookupWord(term, true); };
      $('reelNextBtn').onclick = () => { SFX.click(); renderReelCard(); };

      const handlePick = (btn) => {
        if (answered) return;
        answered = true;
        step = 3;
        paintFrame();
        if (reelTimer) { clearInterval(reelTimer); reelTimer = null; }

        const elapsedSec = (Date.now() - cardStartTs) / 1000;
        const ok = btn.dataset.ok === '1';
        rStats.played += 1;

        body.querySelectorAll('.reel-opt').forEach((b) => {
          b.disabled = true;
          if (b.dataset.ok === '1') {
            b.style.borderColor = 'var(--success)';
            b.style.background = 'rgba(16,185,129,0.22)';
          } else if (b === btn && !ok) {
            b.style.borderColor = 'var(--error)';
            b.style.background = 'rgba(244,63,94,0.22)';
          }
        });

        let xpGain = 0;
        let praise = '';
        if (ok) {
          rStats.correct += 1;
          rStats.streak += 1;
          if (rStats.streak > rStats.bestStreak) rStats.bestStreak = rStats.streak;
          const speedBonus = elapsedSec <= 6 ? 8 : 0;
          const comboMult = Math.min(3, 1 + Math.floor((rStats.streak - 1) / 3));
          xpGain = (15 + speedBonus) * comboMult;
          rStats.xp += xpGain;
          gameScore += xpGain;
          if ($('arenaScorePill')) $('arenaScorePill').textContent = `✨ Score: ${gameScore}`;
          if (isIdiom) rStats.skills.idioms += 18;
          if (itemDna.prefix || itemDna.suffix) rStats.skills.dna += 15;
          rStats.skills.meaning += 15;
          if (speedBonus) rStats.skills.speed += 20;
          praise = rStats.streak >= 5 ? '🔥 Unstoppable streak!' : speedBonus ? '⚡ Lightning fast recall!' : '✨ Nailed it!';
          SFX.success();
          const pop = document.createElement('div');
          pop.className = 'reel-xp-pop';
          pop.textContent = `+${xpGain} XP${comboMult > 1 ? ` (${comboMult}×)` : ''}`;
          $('reelStageBox')?.appendChild(pop);
        } else {
          rStats.streak = 0;
          praise = 'Good try — locked into memory for next time!';
          SFX.error();
        }
        saveReelStats();

        const fb = $('reelFbBox');
        if (fb) {
          fb.className = `reel-fb-card animate-in ${ok ? 'ok' : 'bad'}`;
          fb.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
              <strong style="color:${ok ? 'var(--success)' : 'var(--error)'};">${ok ? praise : '✕ Not quite — ' + praise}</strong>
              ${ok ? `<span class="pill" style="font-size:11px;color:var(--warning);">+${xpGain} XP · 🔥 ${rStats.streak}</span>` : ''}
            </div>
            <div><strong>${escHtml(term)}</strong>: ${escHtml(itemDef)}</div>
            <div style="font-style:italic;color:var(--muted);">“${escHtml(itemEx)}”</div>
            ${!isIdiom && itemEntry?.s?.length ? `<div style="font-size:12px;"><strong style="color:var(--success);">Synonyms:</strong> ${escHtml(itemEntry.s.slice(0, 5).join(', '))}</div>` : ''}
          `;
        }

        if (reelAutoNext && reelPoolMode !== 'current') {
          reelAutoTimer = setTimeout(() => {
            if (currentTab === 'arena' && currentGameMode === 'reel') renderReelCard();
          }, 1900);
        }
      };

      body.querySelectorAll('.reel-opt').forEach((b) => {
        b.onclick = () => handlePick(b);
      });

      if (reelKeyHandler) document.removeEventListener('keydown', reelKeyHandler);
      reelKeyHandler = (e) => {
        if (currentTab !== 'arena' || currentGameMode !== 'reel') return;
        if (e.target.closest('input, textarea, select')) return;
        if (e.key === '1' || e.key === '2' || e.key === '3') {
          const btn = body.querySelector(`.reel-opt[data-idx="${Number(e.key) - 1}"]`);
          if (btn) handlePick(btn);
        } else if (e.key === ' ') {
          e.preventDefault();
          $('reelToggleBtn')?.click();
        } else if ((e.key === 'ArrowRight' || e.key === 'Enter') && answered) {
          e.preventDefault();
          renderReelCard();
        }
      };
      document.addEventListener('keydown', reelKeyHandler);
    };

    renderReelCard();
    return;
  }

  if (mode === 'bubbles') {
    const truths = [];
    const seenT = new Set();
    const addTruth = (text) => {
      const t = (text || '').trim();
      if (!t || seenT.has(t.toLowerCase()) || truths.length >= 3) return;
      seenT.add(t.toLowerCase());
      truths.push({ text: t, ok: true });
    };
    addTruth(dnaSummary);
    if (dna.prefix) addTruth(`Prefix: ${dna.prefix.part} (${simplifyMeaningText(dna.prefix.meaning)})`);
    if (dna.suffix) addTruth(`Suffix: ${dna.suffix.part}`);
    for (const rel of related) {
      if (truths.length >= 3) break;
      addTruth(rel);
    }
    if (truths.length < 3 && entry?.m?.[1]?.[1]) addTruth(simplifyMeaningText(entry.m[1][1]));
    if (truths.length < 3) addTruth(`POS: ${pos}`);
    if (truths.length < 3) addTruth(`Core: ${dna.core.part}`);

    const decoys = getDistractorWords([w, ...related], pos, 4).map((d) => ({ text: d.w, ok: false }));
    const bubbles = shuffleArr([...truths, ...decoys.slice(0, 3)]);
    let poppedOk = 0;
    let lives = 3;

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <span style="font-size:12px;font-weight:800;color:var(--sky);text-transform:uppercase;">🫧 Bubble Pop Arena — Target: “${escHtml(w)}”</span>
        <div style="display:flex;gap:8px;align-items:center;">
          <span id="bubProg" class="pill" style="font-size:11px;color:var(--success);border-color:var(--success);">Popped: 0 / ${truths.length}</span>
          <span id="bubLives" class="pill" style="font-size:11px;color:var(--warning);border-color:var(--warning);">❤️ ${lives}/3</span>
        </div>
      </div>
      <div style="font-size:13px;color:var(--muted);">Pop all <strong>${truths.length} bubbles</strong> that belong to <strong>“${escHtml(w)}”</strong> (meanings, affixes, or cousins) and avoid decoys!</div>
      <div class="bubble-stage">
        ${bubbles.map((b) => `<button class="bubble-orb" data-ok="${b.ok ? '1' : '0'}">${escHtml(b.text)}</button>`).join('')}
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;

    body.querySelectorAll('.bubble-orb').forEach((orb) => {
      orb.onclick = () => {
        if (lives <= 0 || poppedOk >= truths.length) return;
        const fb = $('gameFb');
        fb.classList.remove('hidden');
        if (orb.dataset.ok === '1') {
          orb.classList.add('popped');
          poppedOk += 1;
          awardArenaXP(10, w);
          $('bubProg').textContent = `Popped: ${poppedOk} / ${truths.length}`;
          if (poppedOk >= truths.length) {
            SFX.fanfare();
            awardArenaXP(15, w);
            fb.style.color = 'var(--success)';
            fb.innerHTML = `🎉 All matching bubbles popped for “${escHtml(w)}”! (+15 Bonus XP) <button id="bubReplay" class="btn btn-primary" style="margin-left:8px;">Play Again</button>`;
            $('bubReplay').onclick = () => selectGameMode('bubbles');
          } else {
            SFX.success();
            fb.style.color = 'var(--success)';
            fb.textContent = `✓ Popped a match! (${poppedOk}/${truths.length})`;
          }
        } else {
          SFX.error();
          orb.classList.add('wrong');
          lives -= 1;
          $('bubLives').textContent = `❤️ ${lives}/3`;
          if (lives <= 0) {
            fb.style.color = 'var(--error)';
            fb.innerHTML = `Out of lives! <button id="bubReplay" class="btn btn-primary" style="margin-left:8px;">Try Again</button>`;
            $('bubReplay').onclick = () => selectGameMode('bubbles');
          } else {
            fb.style.color = 'var(--error)';
            fb.textContent = '✗ Decoy bubble — watch for words linked to your target!';
          }
        }
      };
    });
    return;
  }

  if (mode === 'dna-split') {
    const sketch = getAnimatedCoreVisualSVG(w, entry);
    const hasAffix = Boolean(dna.prefix || dna.suffix);
    const distractors = getDistractorWords([w, ...related], pos, 2);
    const rightOpt = hasAffix ? dna.core.meaning : dnaSummary;
    const opts = shuffleArr([
      { t: rightOpt, ok: true },
      ...distractors.map((d) => ({ t: d.def === rightOpt ? `unrelated to "${w}"` : d.def, ok: false }))
    ]);
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <span style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🧬 Visual DNA Breakdown — “${escHtml(w)}”</span>
        <span class="pill" style="font-size:11px;border-color:var(--sky);color:var(--sky);">${escHtml(posAll)}</span>
      </div>
      <div style="display:flex;flex-wrap:wrap;align-items:stretch;gap:14px;">
        <div class="card card-3d" style="width:200px;padding:8px;border-color:var(--primary);display:flex;align-items:center;justify-content:center;">${sketch}</div>
        <div id="dnaVisualReveal" style="flex:1;min-width:230px;display:flex;flex-direction:column;gap:10px;">
          ${renderDnaVisualCards(dna, { hidePart: hasAffix ? 'core' : 'summary', summary: dnaSummary })}
        </div>
      </div>
      <div style="font-size:14px;font-weight:600;">
        ${hasAffix
          ? `Decode <strong>${escHtml(w)}</strong>: what does its Core Root <span style="color:#818cf8;font-weight:800;">“${escHtml(dna.core.part)}”</span> mean?`
          : `Decode <strong>${escHtml(w)}</strong>: what is its simple 2–4 word core meaning?`}
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}" style="justify-content:flex-start;text-align:left;">${escHtml(o.t)}</button>`).join('')}
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
    wireGameOptHandlers(body, w, 15, () => {
      const rev = $('dnaVisualReveal');
      if (rev) rev.innerHTML = renderDnaVisualCards(dna, { summary: dnaSummary });
    });
    return;
  }

  if (mode === 'dna-build') {
    const pieces = [];
    if (w.includes(' ')) {
      w.split(/\s+/).forEach((tok, idx) => {
        const tokMean = idx === 0 ? simplifyMeaningText(lexiconMap[tok]?.m?.[0]?.[1] || 'base action') : (lexiconMap[tok]?.m?.[0]?.[1] ? simplifyMeaningText(lexiconMap[tok].m[0][1]) : 'particle / direction');
        pieces.push({ label: tok, sub: tokMean, val: tok, color: idx === 0 ? '#818cf8' : 'var(--warning)' });
      });
    } else if (dna.prefix || dna.suffix) {
      if (dna.prefix) pieces.push({ label: dna.prefix.part, sub: simplifyMeaningText(dna.prefix.meaning), val: dna.prefix.part.replace(/-/g, ''), color: 'var(--sky)' });
      pieces.push({ label: dna.core.part, sub: simplifyMeaningText(dna.core.meaning), val: dna.core.part, color: '#818cf8' });
      if (dna.suffix) pieces.push({ label: dna.suffix.part, sub: simplifyMeaningText(dna.suffix.meaning), val: dna.suffix.part.replace(/-/g, ''), color: 'var(--warning)' });
    } else {
      pieces.push({ label: w, sub: 'core word', val: `word:${w}`, color: '#818cf8' });
      pieces.push({ label: pos.toUpperCase(), sub: 'part of speech', val: `pos:${pos}`, color: 'var(--sky)' });
      pieces.push({ label: simpleDef, sub: 'core meaning', val: `def:${simpleDef}`, color: 'var(--success)' });
    }

    const decoys = [];
    if (w.includes(' ')) {
      ['down', 'over', 'aside'].filter((x) => !w.split(/\s+/).includes(x)).slice(0, 2)
        .forEach((d) => decoys.push({ label: d, sub: 'wrong particle', val: `bad:${d}`, color: 'var(--muted)' }));
    } else if (dna.prefix || dna.suffix) {
      const affixDecoys = [
        { label: '-less', sub: 'without / lacking', val: 'bad:less' },
        { label: 'anti-', sub: 'against / opposite', val: 'bad:anti' },
        { label: '-ology', sub: 'study or science of', val: 'bad:ology' }
      ].filter((d) => !pieces.some((p) => p.label === d.label));
      affixDecoys.slice(0, 2).forEach((d) => decoys.push({ ...d, color: 'var(--muted)' }));
    } else {
      getDistractorWords([w, ...related], pos, 2).forEach((d) => {
        decoys.push({ label: d.def, sub: 'wrong meaning', val: `bad:${d.w}`, color: 'var(--muted)' });
      });
    }

    const allTiles = shuffleArr([...pieces, ...decoys]);
    const expected = pieces.map((p) => p.val).join('|');
    const goalHint = w.includes(' ') || dna.prefix || dna.suffix ? 'morpheme / word pieces' : 'Word + POS + Meaning blueprint';

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <span style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🧩 DNA Snap Puzzle — Build “${escHtml(w)}”</span>
        <button id="dnaResetBtn" class="pill" style="cursor:pointer;">↺ Reset Slots</button>
      </div>
      <div class="subcard" style="padding:10px 12px;border-color:rgba(16,185,129,0.4);background:rgba(16,185,129,0.07);">
        <span style="font-size:11px;font-weight:800;color:var(--success);text-transform:uppercase;">Target Meaning:</span>
        <strong style="font-size:14px;margin-left:6px;">“${escHtml(dnaSummary)}”</strong>
      </div>
      <div id="dnaSlots" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:12px;border-radius:12px;border:2px dashed var(--border);min-height:54px;">
        ${pieces.map((_, idx) => `<span class="pill" style="border-style:dashed;color:var(--muted);">Slot ${idx + 1}</span>`).join('<span>+</span>')}
      </div>
      <div style="font-size:12px;color:var(--muted);">Tap the ${pieces.length} matching ${goalHint} in exact order:</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${allTiles.map((t, idx) => `
          <button class="btn dna-tile" data-piece="${escHtml(t.val)}" data-label="${escHtml(t.label)}" data-color="${t.color}" data-idx="${idx}" style="flex-direction:column;align-items:flex-start;padding:10px 12px;border-color:${t.color};min-width:120px;">
            <span style="font-size:15px;font-weight:800;">${escHtml(t.label)}</span>
            <span style="font-size:11px;color:var(--muted);font-weight:500;">${escHtml(t.sub)}</span>
          </button>`).join('')}
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;

    let built = [];
    const renderSlots = () => {
      $('dnaSlots').innerHTML = pieces.map((_, idx) => {
        const picked = built[idx];
        return picked
          ? `<span class="pill" style="border-color:${picked.color};background:rgba(99,102,241,0.14);font-weight:800;font-size:14px;">${escHtml(picked.label)}</span>`
          : `<span class="pill" style="border-style:dashed;color:var(--muted);">Slot ${idx + 1}</span>`;
      }).join('<span style="font-weight:800;color:var(--muted);">+</span>');
    };
    const resetTiles = () => {
      built = [];
      renderSlots();
      body.querySelectorAll('.dna-tile').forEach((b) => { b.disabled = false; b.style.opacity = '1'; });
      $('gameFb').classList.add('hidden');
    };
    $('dnaResetBtn').onclick = () => { SFX.click(); resetTiles(); };

    body.querySelectorAll('.dna-tile').forEach((t) => {
      t.onclick = () => {
        if (built.length >= pieces.length) return;
        SFX.click();
        t.disabled = true;
        t.style.opacity = '0.45';
        built.push({ val: t.dataset.piece, label: t.dataset.label, color: t.dataset.color });
        renderSlots();
        if (built.length === pieces.length) {
          const ok = built.map((b) => b.val).join('|') === expected;
          const fb = $('gameFb');
          fb.classList.remove('hidden');
          if (ok) {
            SFX.fanfare();
            awardArenaXP(15, w);
            fb.style.color = 'var(--success)';
            fb.textContent = `✓ Snapped cleanly! Built “${w}” = “${dnaSummary}” (+15 XP)`;
          } else {
            SFX.error();
            fb.style.color = 'var(--error)';
            fb.textContent = '✗ Wrong tile or order — resetting slots...';
            setTimeout(resetTiles, 950);
          }
        }
      };
    });
    return;
  }

  if (mode === 'dna-quiz') {
    const affixDistractors = shuffleArr([
      'occurring before or earlier in sequence',
      'without or lacking the quality',
      'capable of being repeated',
      'afterward or behind in order',
      'full of or characterized by',
      'against or opposite in effect'
    ]);
    if (dna.suffix || dna.prefix) {
      const askPart = dna.suffix || dna.prefix;
      const kind = dna.suffix ? 'Suffix' : 'Prefix';
      const wrong = affixDistractors.filter((d) => !askPart.meaning.toLowerCase().includes(d.split(' ')[0])).slice(0, 2);
      const opts = shuffleArr([
        { t: askPart.meaning, ok: true },
        ...wrong.map((d) => ({ t: d, ok: false }))
      ]);
      body.innerHTML = `
        <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🔬 Affix Match — “${escHtml(w)}”</div>
        ${renderDnaVisualCards(dna, { hidePart: dna.suffix ? 'suffix' : 'prefix', summary: dnaSummary })}
        <div style="font-size:14px;font-weight:600;">In <strong>${escHtml(w)}</strong>, what does the ${kind} <span style="color:var(--warning);font-weight:800;">${escHtml(askPart.part)}</span> mean?</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}" style="justify-content:flex-start;text-align:left;">${escHtml(o.t)}</button>`).join('')}
        </div>
        <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
      wireGameOptHandlers(body, w, 12);
      return;
    }

    const derived = related.find((r) => lexiconMap[r] && (r.startsWith(w) || r.includes(w)));
    if (derived) {
      const fake1 = w.includes(' ') ? `${w}ness` : `un${w}ly`;
      const fake2 = w.includes(' ') ? `${w}ify` : `${w}osity`;
      const opts = shuffleArr([
        { t: `${derived} — (${simplifyMeaningText(lexiconMap[derived].m[0][1])})`, ok: true },
        { t: `${fake1} — (not a real English word)`, ok: false },
        { t: `${fake2} — (invalid affix combination)`, ok: false }
      ]);
      body.innerHTML = `
        <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🔬 Affix Match — Pure Root “${escHtml(w)}”</div>
        ${renderDnaVisualCards(dna, { summary: dnaSummary })}
        <div style="font-size:14px;font-weight:600;">“${escHtml(w)}” is a core root word. Which <strong>real affix/derived partner</strong> grows from it?</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}" style="justify-content:flex-start;text-align:left;">${escHtml(o.t)}</button>`).join('')}
        </div>
        <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
      wireGameOptHandlers(body, w, 12);
      return;
    }

    const distractors = getDistractorWords([w], pos, 2);
    const opts = shuffleArr([
      { t: `${posAll}: ${dnaSummary}`, ok: true },
      ...distractors.map((d) => ({ t: `${d.pos.toUpperCase()}: ${d.def}`, ok: false }))
    ]);
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🔬 Affix &amp; Root Match — “${escHtml(w)}”</div>
      ${renderDnaVisualCards(dna, { summary: '' })}
      <div style="font-size:14px;font-weight:600;">“${escHtml(w)}” has no prefix or suffix — it is a standalone root. Match its true POS and meaning:</div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}" style="justify-content:flex-start;text-align:left;">${escHtml(o.t)}</button>`).join('')}
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
    wireGameOptHandlers(body, w, 12);
    return;
  }

  if (mode === 'root-detective') {
    const rawEx = entry?.m?.[0]?.[2]?.[0] || buildFallbackExamples(w, pos, def)[0];
    const exBlank = rawEx.replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\w*`, 'ig'), '████');
    const distractors = getDistractorWords([w, ...related], pos, 2);
    const opts = shuffleArr([
      { t: dnaSummary, ok: true },
      ...distractors.map((d) => ({ t: d.def, ok: false }))
    ]);
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <span style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🕵️ Word Detective — Case File: “${escHtml(w)}”</span>
        <span class="pill" style="font-size:11px;">${escHtml(posAll)}</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
        <div class="subcard" style="padding:10px;border-color:rgba(99,102,241,0.4);">
          <div style="font-size:11px;font-weight:800;color:#818cf8;">CLUE 1 · DNA ORIGIN</div>
          <div style="font-size:13px;margin-top:4px;">${dna.prefix ? `<strong>${escHtml(dna.prefix.part)}</strong> (${escHtml(dna.prefix.meaning)}) + ` : ''}<strong>${escHtml(dna.core.part)}</strong> (${escHtml(dna.core.meaning)})${dna.suffix ? ` + <strong>${escHtml(dna.suffix.part)}</strong>` : ''}</div>
        </div>
        <div class="subcard" style="padding:10px;border-color:rgba(56,189,248,0.4);">
          <div style="font-size:11px;font-weight:800;color:var(--sky);">CLUE 2 · CONTEXT EVIDENCE</div>
          <div style="font-size:13px;margin-top:4px;font-style:italic;">“${escHtml(exBlank)}”</div>
        </div>
      </div>
      <div style="font-size:14px;font-weight:600;">Solve Case <strong>“${escHtml(w)}”</strong>: which meaning fits both the DNA clue and context evidence?</div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}" style="justify-content:flex-start;text-align:left;">${escHtml(o.t)}</button>`).join('')}
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
    wireGameOptHandlers(body, w, 15);
    return;
  }

  if (mode === 'pair-match') {
    const pairs = [{ id: 'p0', left: w, right: dnaSummary }];
    const usedRight = new Set([dnaSummary.toLowerCase()]);
    if (dna.prefix) {
      const m = simplifyMeaningText(dna.prefix.meaning);
      pairs.push({ id: `p${pairs.length}`, left: `Prefix ${dna.prefix.part}`, right: m });
      usedRight.add(m.toLowerCase());
    }
    if (dna.suffix && pairs.length < 4) {
      const m = simplifyMeaningText(dna.suffix.meaning);
      if (!usedRight.has(m.toLowerCase())) {
        pairs.push({ id: `p${pairs.length}`, left: `Suffix ${dna.suffix.part}`, right: m });
        usedRight.add(m.toLowerCase());
      }
    }
    for (const rel of related) {
      if (pairs.length >= 4) break;
      const rDef = lexiconMap[rel]?.m?.[0]?.[1];
      if (!rDef) continue;
      const sm = simplifyMeaningText(rDef);
      if (!usedRight.has(sm.toLowerCase())) {
        pairs.push({ id: `p${pairs.length}`, left: rel, right: sm });
        usedRight.add(sm.toLowerCase());
      }
    }
    if (pairs.length < 4) {
      for (const d of getDistractorWords([w, ...related], pos, 6)) {
        if (pairs.length >= 4) break;
        if (!usedRight.has(d.def.toLowerCase())) {
          pairs.push({ id: `p${pairs.length}`, left: d.w, right: d.def });
          usedRight.add(d.def.toLowerCase());
        }
      }
    }

    const leftCards = shuffleArr(pairs.map((p) => ({ id: p.id, text: p.left })));
    const rightCards = shuffleArr(pairs.map((p) => ({ id: p.id, text: p.right })));
    let selLeft = null;
    let selRight = null;
    const solved = new Set();

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <span style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🔗 Pair Matcher — Centered on “${escHtml(w)}”</span>
        <span id="pairStat" class="pill" style="font-size:12px;color:var(--success);border-color:var(--success);">0 / ${pairs.length} Matched</span>
      </div>
      <div style="font-size:13px;color:var(--muted);">Tap one Word/Part on the left, then its matching Meaning on the right.</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${leftCards.map((c) => `<button class="btn pm-left" data-id="${c.id}" style="justify-content:flex-start;text-align:left;min-height:48px;font-weight:700;">${escHtml(c.text)}</button>`).join('')}
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${rightCards.map((c) => `<button class="btn pm-right" data-id="${c.id}" style="justify-content:flex-start;text-align:left;min-height:48px;font-size:12px;">${escHtml(c.text)}</button>`).join('')}
        </div>
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;

    const checkPair = () => {
      if (!selLeft || !selRight) return;
      const fb = $('gameFb');
      fb.classList.remove('hidden');
      if (selLeft.dataset.id === selRight.dataset.id) {
        solved.add(selLeft.dataset.id);
        [selLeft, selRight].forEach((el) => {
          el.disabled = true;
          el.style.borderColor = 'var(--success)';
          el.style.background = 'rgba(16,185,129,0.16)';
          el.style.opacity = '0.8';
        });
        $('pairStat').textContent = `${solved.size} / ${pairs.length} Matched`;
        if (solved.size === pairs.length) {
          SFX.fanfare();
          awardArenaXP(20, w);
          fb.style.color = 'var(--success)';
          fb.innerHTML = `🎉 All ${pairs.length} pairs matched for “${escHtml(w)}”! (+20 XP) <button id="pmReplay" class="btn btn-primary" style="margin-left:8px;">Shuffle Again</button>`;
          $('pmReplay').onclick = () => selectGameMode('pair-match');
        } else {
          SFX.success();
          fb.style.color = 'var(--success)';
          fb.textContent = `✓ Pair matched! (${solved.size}/${pairs.length})`;
        }
      } else {
        SFX.error();
        const a = selLeft, b = selRight;
        a.style.borderColor = 'var(--error)';
        b.style.borderColor = 'var(--error)';
        fb.style.color = 'var(--error)';
        fb.textContent = '✗ Not a match — try another pair!';
        setTimeout(() => {
          if (!a.disabled) a.style.borderColor = '';
          if (!b.disabled) b.style.borderColor = '';
        }, 500);
      }
      selLeft = null;
      selRight = null;
    };

    body.querySelectorAll('.pm-left').forEach((btn) => {
      btn.onclick = () => {
        if (btn.disabled) return;
        SFX.click();
        body.querySelectorAll('.pm-left').forEach((x) => { if (!x.disabled) x.style.borderColor = ''; });
        selLeft = btn;
        btn.style.borderColor = 'var(--primary)';
        checkPair();
      };
    });
    body.querySelectorAll('.pm-right').forEach((btn) => {
      btn.onclick = () => {
        if (btn.disabled) return;
        SFX.click();
        body.querySelectorAll('.pm-right').forEach((x) => { if (!x.disabled) x.style.borderColor = ''; });
        selRight = btn;
        btn.style.borderColor = 'var(--primary)';
        checkPair();
      };
    });
    return;
  }

  if (mode === 'blitz') {
    let timeLeft = 30;
    let streak = 0;
    let lap = 0;
    if (blitzTimer) clearInterval(blitzTimer);

    const queue = [];
    (entry.m || []).forEach((m, idx) => {
      queue.push({
        prompt: `Sprint ${idx + 1} · Match <strong>“${escHtml(w)}”</strong> (${escHtml(m[0])}):`,
        answer: simplifyMeaningText(m[1]),
        posTag: m[0]
      });
    });
    related.forEach((rel) => {
      if (lexiconMap[rel]?.m?.[0]?.[1]) {
        queue.push({
          prompt: `Related to <strong>“${escHtml(w)}”</strong> → Match <strong>“${escHtml(rel)}”</strong>:`,
          answer: simplifyMeaningText(lexiconMap[rel].m[0][1]),
          posTag: lexiconMap[rel].p?.[0] || pos
        });
      }
    });

    const nextQ = () => {
      if (timeLeft <= 0) return;
      let qObj = queue[lap];
      if (!qObj) {
        const randPool = vocabKeys.slice(0, 1500).filter((x) => lexiconMap[x]?.m?.[0]?.[1]);
        const rw = randPool[Math.floor(Math.random() * randPool.length)] || w;
        qObj = {
          prompt: `Bonus Sprint → Match <strong>“${escHtml(rw)}”</strong>:`,
          answer: simplifyMeaningText(lexiconMap[rw].m[0][1]),
          posTag: lexiconMap[rw].p?.[0] || 'word'
        };
      }
      const distractors = getDistractorWords([w, ...related], qObj.posTag, 2);
      const opts = shuffleArr([
        { t: qObj.answer, ok: true },
        ...distractors.map((d) => ({ t: d.def, ok: false }))
      ]);
      const pct = Math.min(100, Math.round((lap / 5) * 100));

      const runnerArt = getBundledAiImage(w);
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
          <span style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🏃 Word Runner — Target: “${escHtml(w)}”</span>
          <span id="blitzTime" style="font-weight:800;color:var(--warning);">⏱ ${timeLeft}s · 🔥 Streak ${streak}</span>
        </div>
        <div class="subcard" style="padding:10px 12px;display:flex;align-items:center;gap:12px;background:linear-gradient(90deg,rgba(14,116,144,0.18),rgba(99,102,241,0.18),rgba(16,185,129,0.18));">
          ${runnerArt ? `<img src="${runnerArt}" alt="${escHtml(w)}" style="width:52px;height:52px;object-fit:cover;border-radius:10px;border:1px solid rgba(56,189,248,0.5);flex-shrink:0;" />` : ''}
          <div style="flex:1;display:flex;flex-direction:column;gap:5px;">
            <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);font-weight:700;">
              <span><span class="runner-avatar">🏃</span> Track Progress (${lap}/5 Laps)</span>
              <span>🏁 Finish</span>
            </div>
            <div style="height:10px;border-radius:99px;background:var(--border);overflow:hidden;position:relative;">
              <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,var(--primary),var(--success));transition:width 0.25s;"></div>
            </div>
          </div>
        </div>
        <div style="font-size:15px;font-weight:700;">${qObj.prompt}</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${opts.map((o) => `<button class="btn blitz-opt" data-ok="${o.ok ? '1' : '0'}" style="justify-content:flex-start;text-align:left;">${escHtml(o.t)}</button>`).join('')}
        </div>`;

      body.querySelectorAll('.blitz-opt').forEach((b) => {
        b.onclick = () => {
          if (b.dataset.ok === '1') {
            streak += 1;
            lap += 1;
            awardArenaXP(5 * streak, w);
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
        body.innerHTML = `<div style="text-align:center;padding:12px;">
          <div style="font-size:18px;font-weight:800;color:var(--success);">🏁 Word Runner Complete for “${escHtml(w)}”!</div>
          <div style="font-size:13px;color:var(--muted);margin-top:4px;">Laps Cleared: ${lap} · Total Score: ${gameScore}</div>
          <button id="blitzAgain" class="btn btn-primary" style="margin-top:10px;">Run “${escHtml(w)}” Again</button>
        </div>`;
        $('blitzAgain').onclick = () => selectGameMode('blitz');
      }
    }, 1000);
    return;
  }

  if (mode === 'family') {
    const fam = findWordFamily(w, vocabKeys);
    const familyOthers = fam.members.filter((m) => m !== w);
    const phrasalPartners = related.filter((r) => r.startsWith(`${w} `) || (lexiconMap[w]?.s || []).includes(r));
    const partner = familyOthers[0] || phrasalPartners[0] || null;
    const distractors = getDistractorWords([w, ...familyOthers, ...phrasalPartners], pos, 2);

    if (partner) {
      const opts = shuffleArr([
        { t: partner, ok: true },
        ...distractors.map((d) => ({ t: d.w, ok: false }))
      ]);
      body.innerHTML = `
        <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🌳 Word Family Puzzle — “${escHtml(w)}”</div>
        <div style="font-size:14px;font-weight:600;">Target word: <strong style="color:var(--sky);">${escHtml(w)}</strong> (root: <strong>${escHtml(fam.root || dna.core.part)}</strong>).</div>
        <div style="font-size:13px;color:var(--muted);">Which word or phrase belongs to the same family/synonym web as <strong>“${escHtml(w)}”</strong>?</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}">${escHtml(o.t)}</button>`).join('')}
        </div>
        <div id="famReveal" class="hidden subcard" style="padding:10px;font-size:12px;"></div>
        <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
      wireGameOptHandlers(body, w, 12, () => {
        const allFam = [...new Set([w, ...familyOthers, ...phrasalPartners])].slice(0, 8);
        $('famReveal').classList.remove('hidden');
        $('famReveal').innerHTML = `<strong>Connected Web (${escHtml(fam.root || w)}):</strong> ${allFam.map((x) => `<span class="pill" style="margin:2px;">${escHtml(x)}</span>`).join(' ')}`;
      });
    } else {
      const opts = shuffleArr([
        { t: `${dna.core.part} (${dnaSummary})`, ok: true },
        ...distractors.map((d) => ({ t: `${d.w} (${d.def})`, ok: false }))
      ]);
      body.innerHTML = `
        <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🌳 Word Family Puzzle — “${escHtml(w)}”</div>
        <div style="font-size:14px;font-weight:600;">“${escHtml(w)}” is a unique root in this lexicon. Match it to its true core root &amp; meaning:</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}" style="justify-content:flex-start;text-align:left;">${escHtml(o.t)}</button>`).join('')}
        </div>
        <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
      wireGameOptHandlers(body, w, 12);
    }
    return;
  }

  if (mode === 'antonym') {
    const ants = (entry?.a || []).filter(Boolean);
    const syns = (entry?.s || []).filter(Boolean);
    const distractors = getDistractorWords([w, ...ants, ...syns], pos, 2);
    if (ants.length) {
      const rightAnt = ants[0];
      const decoy1 = syns[0] || distractors[0]?.w || 'similar';
      const decoy2 = distractors[1]?.w || distractors[0]?.w || 'example';
      const opts = shuffleArr([
        { t: rightAnt, ok: true },
        { t: decoy1, ok: false },
        ...(decoy2 !== decoy1 && decoy2 !== rightAnt ? [{ t: decoy2, ok: false }] : [])
      ]);
      body.innerHTML = `
        <div style="font-size:12px;font-weight:800;color:var(--error);text-transform:uppercase;">🎯 Antonym Clash — “${escHtml(w)}”</div>
        <div style="font-size:14px;font-weight:600;">Which word is the <strong>OPPOSITE (Antonym)</strong> of <span style="color:var(--primary);font-weight:800;">“${escHtml(w)}”</span>?</div>
        <div style="font-size:12px;color:var(--muted);">Meaning of “${escHtml(w)}”: ${escHtml(dnaSummary)}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}">${escHtml(o.t)}</button>`).join('')}
        </div>
        <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
    } else {
      const matchWord = syns[0] || dnaSummary;
      const opts = shuffleArr([
        { t: `${matchWord} (closest match)`, ok: true },
        ...distractors.map((d) => ({ t: `${d.w} (${d.def})`, ok: false }))
      ]);
      body.innerHTML = `
        <div style="font-size:12px;font-weight:800;color:var(--error);text-transform:uppercase;">🎯 Contrast Clash — “${escHtml(w)}”</div>
        <div style="font-size:14px;font-weight:600;">“<strong>${escHtml(w)}</strong>” has no single strict antonym. Spot its <strong>closest true match</strong> among unrelated contrasts:</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}" style="justify-content:flex-start;text-align:left;">${escHtml(o.t)}</button>`).join('')}
        </div>
        <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
    }
    wireGameOptHandlers(body, w, 12);
    return;
  }

  if (mode === 'chain') {
    let chain = [w];
    const used = new Set([w]);
    const renderChain = (msg = '', ok = null) => {
      const last = chain[chain.length - 1];
      const cleanLast = last.replace(/[^a-z]/g, '') || 'a';
      const needChar = cleanLast.slice(-1).toUpperCase();
      const starters = vocabKeys.filter((k) => k.startsWith(needChar.toLowerCase()) && !k.includes(' ') && !used.has(k)).slice(0, 3);
      body.innerHTML = `
        <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">⛓️ Word Chain (60k+ Lexicon Validated)</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
          ${chain.map((cw) => `<span class="pill" style="border-color:var(--primary);">${escHtml(cw)}</span>`).join('<span>→</span>')}
        </div>
        <div style="font-size:14px;font-weight:600;">Type any real English word starting with <span style="color:var(--warning);font-size:18px;font-weight:800;">“${needChar}”</span>:</div>
        <div style="display:flex;gap:8px;">
          <input id="chainInput" type="text" placeholder="Starts with ${needChar}..." style="flex:1;padding:9px 12px;border-radius:10px;border:1px solid var(--border);background:var(--card-2);color:var(--fg);font-size:13px;" />
          <button id="chainBtn" class="btn btn-primary">Link +10</button>
        </div>
        ${starters.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:12px;color:var(--muted);"><span>Quick hints:</span>${starters.map((st) => `<button class="pill ch-hint" data-w="${escHtml(st)}" style="cursor:pointer;">${escHtml(st)}</button>`).join('')}</div>` : ''}
        ${msg ? `<div style="font-size:13px;font-weight:700;color:${ok ? 'var(--success)' : 'var(--error)'};">${escHtml(msg)}</div>` : ''}`;
      const submitChain = (override = null) => {
        const val = (override || $('chainInput').value).trim().toLowerCase();
        if (!val) return;
        if (!val.startsWith(needChar.toLowerCase())) { SFX.error(); renderChain(`✗ Must start with "${needChar}"!`, false); return; }
        if (used.has(val)) { SFX.error(); renderChain(`✗ "${val}" already used!`, false); return; }
        if (!lexiconMap[val]) { SFX.error(); renderChain(`✗ "${val}" not found in 60k+ lexicon.`, false); return; }
        used.add(val);
        chain.push(val);
        awardArenaXP(10, w);
        SFX.success();
        renderChain(`✓ Linked "${val}"! +10 XP (${simplifyMeaningText(lexiconMap[val].m[0][1])})`, true);
      };
      $('chainBtn').onclick = () => submitChain();
      $('chainInput').onkeydown = (e) => { if (e.key === 'Enter') submitChain(); };
      body.querySelectorAll('.ch-hint').forEach((hb) => { hb.onclick = () => submitChain(hb.dataset.w); });
      $('chainInput').focus();
    };
    renderChain();
    return;
  }

  if (mode === 'hangman') {
    const secret = w;
    const guessed = new Set([' ']);
    let lives = secret.length > 9 ? 7 : 6;
    const maxLives = lives;
    const renderHang = () => {
      const masked = secret.split('').map((ch) => (ch === ' ' ? ' / ' : (guessed.has(ch) ? ch : '_'))).join(' ');
      const won = secret.split('').every((ch) => ch === ' ' || !/[a-z]/.test(ch) || guessed.has(ch));
      const lost = lives <= 0 && !won;
      const letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🔤 Mystery Word — ${secret.length} chars</span>
          <span style="font-size:12px;font-weight:700;color:${lives > 2 ? 'var(--success)' : 'var(--error)'};">❤️ Lives: ${lives}/${maxLives}</span>
        </div>
        <div style="font-size:13px;color:var(--muted);">Clue (${escHtml(posAll)}): <strong>${escHtml(dnaSummary)}</strong></div>
        <div style="font-size:24px;font-weight:800;letter-spacing:0.18em;text-align:center;padding:10px 0;word-break:break-word;">${escHtml(lost ? secret : masked)}</div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;justify-content:center;">
          ${letters.map((l) => `<button class="pill h-let" data-l="${l}" ${guessed.has(l) || won || lost ? 'disabled' : ''} style="opacity:${guessed.has(l) ? 0.35 : 1};text-transform:uppercase;">${l}</button>`).join('')}
        </div>
        ${won ? `<div style="color:var(--success);font-weight:800;text-align:center;">🎉 Solved “${escHtml(secret)}”! +20 XP <button id="hangReplay" class="btn btn-primary" style="margin-left:8px;">Replay</button></div>` : ''}
        ${lost ? `<div style="color:var(--error);font-weight:800;text-align:center;">Out of lives! Word was “${escHtml(secret)}”. <button id="hangReplay" class="btn btn-primary" style="margin-left:8px;">Try Again</button></div>` : ''}`;
      body.querySelectorAll('.h-let').forEach((b) => {
        b.onclick = () => {
          const l = b.dataset.l;
          guessed.add(l);
          if (secret.includes(l)) {
            SFX.click();
            if (secret.split('').every((c) => c === ' ' || !/[a-z]/.test(c) || guessed.has(c))) {
              SFX.fanfare();
              awardArenaXP(20, w);
            }
          } else {
            lives -= 1;
            SFX.error();
          }
          renderHang();
        };
      });
      if ($('hangReplay')) $('hangReplay').onclick = () => selectGameMode('hangman');
    };
    renderHang();
    return;
  }

  if (mode === 'scramble') {
    const secret = w;
    const scrambleWord = (token) => {
      if (token.length <= 1) return token;
      let res = token;
      for (let i = 0; i < 10 && res === token; i++) {
        res = shuffleArr(token.split('')).join('');
      }
      return res;
    };
    const scrambledParts = secret.split(' ').map(scrambleWord);
    const tileChars = scrambledParts.join(' ').split('');

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <span style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🔀 Word Scramble — “${secret.length} chars”</span>
        <button id="scramClearBtn" class="pill" style="cursor:pointer;">↺ Clear</button>
      </div>
      <div style="font-size:13px;color:var(--muted);">Hint (${escHtml(posAll)}): <strong>${escHtml(dnaSummary)}</strong></div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;padding:8px 0;">
        ${tileChars.map((ch, i) => ch === ' '
          ? `<span style="width:14px;"></span>`
          : `<button class="btn scram-tile" data-ch="${escHtml(ch)}" data-idx="${i}" style="min-width:38px;height:40px;font-weight:800;font-size:17px;text-transform:uppercase;color:var(--sky);border-color:rgba(56,189,248,0.45);">${escHtml(ch)}</button>`).join('')}
      </div>
      <div style="display:flex;gap:8px;">
        <input id="scramInput" type="text" placeholder="Tap tiles above or type exact word..." style="flex:1;padding:9px 12px;border-radius:10px;border:1px solid var(--border);background:var(--card-2);color:var(--fg);font-size:13px;" />
        <button id="scramBtn" class="btn btn-primary">Check</button>
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;

    const clearScram = () => {
      $('scramInput').value = '';
      body.querySelectorAll('.scram-tile').forEach((t) => { t.disabled = false; t.style.opacity = '1'; });
      $('gameFb').classList.add('hidden');
    };
    $('scramClearBtn').onclick = () => { SFX.click(); clearScram(); };

    body.querySelectorAll('.scram-tile').forEach((t) => {
      t.onclick = () => {
        SFX.click();
        t.disabled = true;
        t.style.opacity = '0.35';
        const cur = $('scramInput').value;
        if (secret.includes(' ') && secret[cur.length] === ' ') $('scramInput').value += ' ';
        $('scramInput').value += t.dataset.ch;
      };
    });

    const checkScram = () => {
      const val = $('scramInput').value.trim().toLowerCase();
      const fb = $('gameFb');
      fb.classList.remove('hidden');
      if (val === secret) {
        SFX.fanfare();
        awardArenaXP(15, w);
        fb.style.color = 'var(--success)';
        fb.innerHTML = `✓ Correct! “${escHtml(secret)}” (+15 XP) <button id="scramReplay" class="btn btn-primary" style="margin-left:8px;">Reshuffle</button>`;
        $('scramReplay').onclick = () => selectGameMode('scramble');
      } else {
        SFX.error();
        fb.style.color = 'var(--error)';
        fb.textContent = '✗ Not quite — tap Clear or rearrange the letters!';
      }
    };
    $('scramBtn').onclick = checkScram;
    $('scramInput').onkeydown = (e) => { if (e.key === 'Enter') checkScram(); };
    return;
  }

  if (mode === 'idiom-visual') {
    const matchedPhrases = phrasesList.filter((p) => {
      const lp = p.phrase.toLowerCase();
      return lp === w || lp.split(/\s+/).includes(w) || (!w.includes(' ') && lp.includes(w));
    });
    const item = matchedPhrases[0];
    if (item) {
      const other = phrasesList.find((x) => x.phrase !== item.phrase) || { phrase: 'piece of cake', meanings: [{ meaning: 'Something very easy to do' }] };
      const distractors = getDistractorWords([w], pos, 1);
      const opts = shuffleArr([
        { m: item.meanings[0].meaning, ok: true },
        { m: other.meanings[0].meaning, ok: false },
        ...(distractors[0] ? [{ m: distractors[0].def, ok: false }] : [])
      ]);
      body.innerHTML = `
        <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🎭 Visual Idiom Match — “${escHtml(item.phrase)}” (from “${escHtml(w)}”)</div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:14px;">
          <div class="card card-3d" style="width:240px;padding:8px;border-color:var(--primary);">${getIdiomVisualSVG(item.phrase)}</div>
          <div style="flex:1;min-width:210px;display:flex;flex-direction:column;gap:8px;">
            <div style="font-size:14px;font-weight:600;">What does <strong>“${escHtml(item.phrase)}”</strong> really mean?</div>
            ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}" style="justify-content:flex-start;text-align:left;">${escHtml(o.m)}</button>`).join('')}
          </div>
        </div>
        <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
    } else {
      const ex = entry?.m?.[0]?.[2]?.[0] || buildFallbackExamples(w, pos, def)[0];
      const distractors = getDistractorWords([w], pos, 2);
      const opts = shuffleArr([
        { m: dnaSummary, ok: true },
        ...distractors.map((d) => ({ m: d.def, ok: false }))
      ]);
      body.innerHTML = `
        <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🎭 Visual Scene &amp; Idiom Context — “${escHtml(w)}”</div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:14px;">
          <div class="card card-3d" style="width:220px;padding:8px;border-color:var(--primary);">${getAnimatedCoreVisualSVG(w, entry)}</div>
          <div style="flex:1;min-width:210px;display:flex;flex-direction:column;gap:8px;">
            <div class="subcard" style="padding:10px;font-size:12px;font-style:italic;">“${escHtml(ex)}”</div>
            <div style="font-size:14px;font-weight:600;">No fixed idiom uses “${escHtml(w)}”. Pick its true visual scene meaning:</div>
            ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}" style="justify-content:flex-start;text-align:left;">${escHtml(o.m)}</button>`).join('')}
          </div>
        </div>
        <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
    }
    wireGameOptHandlers(body, w, 12);
    return;
  }

  if (mode === 'dna-swap') {
    const fam = findWordFamily(w, vocabKeys);
    const root = dna.core.part.length >= 4 ? dna.core.part : (fam.root || w);
    const partner = fam.members.find((m) => m !== w) || related.find((r) => r.includes(w));
    const rightAns = partner || (dna.prefix ? `${dna.prefix.part.replace('-', '')}${dna.core.part}` : w);
    const opts = shuffleArr([
      { t: rightAns, ok: true },
      { t: `un${root}less`, ok: false },
      { t: `over${root}osity`, ok: false }
    ]);
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🔄 Prefix / Suffix Swap — “${escHtml(w)}”</div>
      ${renderDnaVisualCards(dna, { summary: dnaSummary })}
      <div style="font-size:14px;font-weight:600;">
        ${partner
          ? `Start from <strong>${escHtml(w)}</strong> (root: ${escHtml(root)}). Which real word swaps/adds an affix in this exact family?`
          : `Which authentic word form matches the root structure of <strong>${escHtml(w)}</strong>?`}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}">${escHtml(o.t)}</button>`).join('')}
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
    wireGameOptHandlers(body, w, 12);
    return;
  }

  if (mode === 'visual') {
    const sketch = getAnimatedCoreVisualSVG(w, entry);
    const distractors = getDistractorWords([w, ...related], pos, 2);
    const opts = shuffleArr([
      { t: dnaSummary, ok: true },
      ...distractors.map((d) => ({ t: d.def, ok: false }))
    ]);
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🧊 3D Visual Match — “${escHtml(w)}” (${escHtml(posAll)})</div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:16px;">
        <div class="card card-3d" style="width:220px;padding:8px;border-color:var(--primary);">${sketch}</div>
        <div style="flex:1;min-width:200px;display:flex;flex-direction:column;gap:8px;">
          <div style="font-size:14px;font-weight:600;">Which simple meaning matches the visual card for <strong>“${escHtml(w)}”</strong>?</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${opts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}" style="justify-content:flex-start;text-align:left;">${escHtml(o.t)}</button>`).join('')}
          </div>
        </div>
      </div>
      <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
    wireGameOptHandlers(body, w, 12);
    return;
  }

  if (mode === 'flip') {
    const pool = [w, ...related, ...getDistractorWords([w, ...related], pos, 4).map((d) => d.w)]
      .filter((x, i, a) => lexiconMap[x] && a.indexOf(x) === i)
      .slice(0, 4);
    body.innerHTML = `
      <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">🃏 3D Memory Flip — “${escHtml(w)}” &amp; Cousins (Tap cards!)</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;">
        ${pool.map((sw) => `
          <div class="flip-card">
            <div class="flip-inner">
              <div class="flip-front">${escHtml(sw)} <span style="font-size:10px;opacity:0.7;">(${escHtml(lexiconMap[sw].p?.[0] || 'word')})</span></div>
              <div class="flip-back" style="font-size:11px;">${escHtml(simplifyMeaningText(lexiconMap[sw].m[0][1]))}</div>
            </div>
          </div>`).join('')}
      </div>`;
    body.querySelectorAll('.flip-card').forEach((fc) => {
      fc.onclick = () => { fc.classList.toggle('flipped'); SFX.flip(); };
    });
    return;
  }

  const rawEx = entry?.m?.[0]?.[2]?.[0] || buildFallbackExamples(w, pos, def)[0];
  const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(`\\b${escaped}\\w*`, 'i');
  const blanked = rx.test(rawEx) ? rawEx.replace(rx, '________') : `Which ${pos} best means “${dnaSummary}”? (${rawEx})`;
  const distractors = getDistractorWords([w, ...related], pos, 2);
  const clozeOpts = shuffleArr([
    { t: w, ok: true },
    ...distractors.map((d) => ({ t: d.w, ok: false }))
  ]);
  body.innerHTML = `
    <div style="font-size:12px;font-weight:800;color:var(--primary);text-transform:uppercase;">📝 Context Cloze — “${escHtml(w)}” (${escHtml(posAll)})</div>
    <div style="font-size:14px;font-weight:600;">“${escHtml(blanked)}”</div>
    <div style="font-size:12px;color:var(--muted);">Clue: ${escHtml(dnaSummary)}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      ${clozeOpts.map((o) => `<button class="btn game-opt" data-ok="${o.ok ? '1' : '0'}">${escHtml(o.t)}</button>`).join('')}
    </div>
    <div id="gameFb" class="hidden" style="font-size:13px;font-weight:700;"></div>`;
  wireGameOptHandlers(body, w, 10);
}

// --- VAULT ---
async function refreshVaultStats() {
  const hist = await db.getAll('history');
  const wordsCount = Math.max(vocabKeys.length, await db.count('words'));
  $('vaultWordsCount').textContent = wordsCount.toLocaleString();
  $('vaultMasteredCount').textContent = hist.filter((h) => h.mastered).length;
  $('vaultHistoryCount').textContent = hist.length;
  $('vaultCountBadge').textContent = `(${hist.length})`;
  if ($('vaultEnrichedCount')) $('vaultEnrichedCount').textContent = enrichedCount.toLocaleString();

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

// --- PLAYVERSE SLIDE-IN GAME LIST DRAWER (SWIPE LEFT) ---
const PLAYVERSE_ARCADE = [
  { id: 'phrasal', icon: '⚗️', title: 'Phrasal Forge', sub: 'Fuse verb + particle orb' },
  { id: 'vocab', icon: '⚡', title: 'Definition Blitz', sub: 'Beat the timer' },
  { id: 'synant', icon: '🎯', title: 'Syn / Ant Clash', sub: 'Closest vs opposite' },
  { id: 'grammar', icon: '🛠️', title: 'Grammar Lab', sub: 'Instant explanations' }
];

const PLAYVERSE_CLASSIC = [
  { mode: 'dna-split', icon: '🧬', title: 'Visual DNA', sub: 'Prefix + root + suffix' },
  { mode: 'reel', icon: '🎬', title: 'LexiReel', sub: '4-scene motion reel' },
  { mode: 'bubbles', icon: '🫧', title: 'Bubble Pop', sub: 'Floating meaning orbs' },
  { mode: 'dna-build', icon: '🧩', title: 'DNA Snap Puzzle', sub: 'Build the word' },
  { mode: 'dna-quiz', icon: '🔬', title: 'Affix Match', sub: 'Quiz root meanings' },
  { mode: 'root-detective', icon: '🕵️', title: 'Word Detective', sub: 'Spot the hidden root' },
  { mode: 'pair-match', icon: '🔗', title: 'Pair Matcher', sub: 'Match meanings fast' },
  { mode: 'blitz', icon: '🏃', title: 'Word Runner', sub: 'Speed dash quiz' },
  { mode: 'family', icon: '🌳', title: 'Family Puzzle', sub: 'Connected word roots' },
  { mode: 'antonym', icon: '🎯', title: 'Antonym Clash', sub: 'Spot true opposites' },
  { mode: 'chain', icon: '⛓️', title: 'Word Chain', sub: 'Link vocabulary' },
  { mode: 'hangman', icon: '🔤', title: 'Mystery Word', sub: 'Guess letters' },
  { mode: 'scramble', icon: '🔀', title: 'Word Scramble', sub: 'Unscramble tiles' },
  { mode: 'idiom-visual', icon: '🎭', title: 'Visual Idioms', sub: 'Picture expressions' },
  { mode: 'dna-swap', icon: '🔄', title: 'Affix Swap', sub: 'Swap prefixes/suffixes' },
  { mode: 'visual', icon: '🧊', title: '3D Visual Match', sub: 'Match scenes & words' },
  { mode: 'flip', icon: '🃏', title: '3D Memory Flip', sub: 'Flip card pairs' },
  { mode: 'cloze', icon: '📝', title: 'Context Cloze', sub: 'Fill the sentence' }
];

function openPlayVerse() {
  const drawer = $('playVerseDrawer');
  const backdrop = $('playVerseBackdrop');
  if (!drawer || !backdrop) return;
  lumaApi?.close();
  drawer.classList.remove('hidden');
  backdrop.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closePlayVerse() {
  const drawer = $('playVerseDrawer');
  const backdrop = $('playVerseBackdrop');
  if (!drawer || !backdrop) return;
  drawer.classList.add('hidden');
  backdrop.classList.add('hidden');
  if (!lumaApi?.isOpen()) document.body.style.overflow = '';
}

function initPlayVerse() {
  const body = $('playVerseBody');
  const openBtn = $('playVerseBtn');
  const closeBtn = $('playVerseCloseBtn');
  const backdrop = $('playVerseBackdrop');
  if (!body) return;

  body.innerHTML = `
    <div>
      <div class="pv-section-title">⚡ Neon Arcade (Direct Launch)</div>
      <div class="pv-grid">
        ${PLAYVERSE_ARCADE.map((g) => `
          <button class="pv-tile featured pv-arcade-btn" data-game="${g.id}">
            <span style="font-size:20px;">${g.icon}</span>
            <span class="pv-tile-title">${g.title}</span>
            <span class="pv-tile-sub">${g.sub}</span>
          </button>
        `).join('')}
      </div>
    </div>
    <div>
      <div class="pv-section-title">🎮 Classic Arena Modes (18)</div>
      <div class="pv-grid">
        ${PLAYVERSE_CLASSIC.map((g) => `
          <button class="pv-tile pv-mode-btn" data-mode="${g.mode}">
            <span style="font-size:18px;">${g.icon}</span>
            <span class="pv-tile-title">${g.title}</span>
            <span class="pv-tile-sub">${g.sub}</span>
          </button>
        `).join('')}
      </div>
    </div>
  `;

  body.querySelectorAll('.pv-arcade-btn').forEach((btn) => {
    btn.onclick = () => {
      SFX.click();
      pendingArcadeGame = btn.dataset.game;
      currentGameMode = 'arcade';
      closePlayVerse();
      switchTab('arena');
    };
  });

  body.querySelectorAll('.pv-mode-btn').forEach((btn) => {
    btn.onclick = () => {
      SFX.click();
      currentGameMode = btn.dataset.mode;
      closePlayVerse();
      switchTab('arena');
    };
  });

  if (openBtn) openBtn.onclick = () => { SFX.click(); openPlayVerse(); };
  if (closeBtn) closeBtn.onclick = () => { SFX.click(); closePlayVerse(); };
  if (backdrop) backdrop.onclick = closePlayVerse;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('playVerseDrawer')?.classList.contains('hidden')) closePlayVerse();
  });
}

// --- SWIPE GESTURES: RIGHT -> LUMA AI, LEFT -> PLAYVERSE ---
function initSwipeGestures() {
  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let active = false;

  const shouldIgnore = (target) => {
    if (!target || !target.closest) return true;
    return Boolean(target.closest('input, textarea, select, iframe, .no-scrollbar, svg, #aiSettingsBox'));
  };

  document.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1 || shouldIgnore(e.target)) { active = false; return; }
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    startTime = Date.now();
    active = true;
  }, { passive: true });

  document.addEventListener('touchend', (e) => {
    if (!active || e.changedTouches.length !== 1) return;
    active = false;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    const dt = Date.now() - startTime;
    if (dt > 650 || Math.abs(dx) < 75 || Math.abs(dx) < Math.abs(dy) * 1.6) return;

    const lumaOpen = Boolean(lumaApi?.isOpen());
    const pvOpen = !$('playVerseDrawer')?.classList.contains('hidden');

    if (dx > 0) {
      // Swipe RIGHT
      if (pvOpen) closePlayVerse();
      else if (!lumaOpen) { SFX.click(); lumaApi?.open(); }
    } else {
      // Swipe LEFT
      if (lumaOpen) lumaApi?.close();
      else if (!pvOpen) { SFX.click(); openPlayVerse(); }
    }
  }, { passive: true });
}

init();
