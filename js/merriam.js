// Merriam-Webster API v3 Integration (SD4 Intermediate Dictionary, Collegiate Thesaurus, Learner's Dictionary)
// Keys are stored strictly in the user's browser localStorage — never hardcoded in source control.
// Parses shortdefs, deep senses, verbal illustration examples (vis), idioms/phrases (dros),
// cross-references (cxs), synonyms, antonyms, IPA, audio URLs, and plain-text invalid-key errors.

export const MW_ENDPOINTS = {
  sd4: {
    id: 'sd4',
    label: 'SD4 (Intermediate Dictionary)',
    base: 'https://www.dictionaryapi.com/api/v3/references/sd4/json/',
    shortLabel: 'MW SD4'
  },
  thesaurus: {
    id: 'thesaurus',
    label: 'Collegiate Thesaurus',
    base: 'https://www.dictionaryapi.com/api/v3/references/thesaurus/json/',
    shortLabel: 'MW Thesaurus'
  },
  learners: {
    id: 'learners',
    label: "Learner's Dictionary",
    base: 'https://www.dictionaryapi.com/api/v3/references/learners/json/',
    shortLabel: "MW Learner's"
  }
};

const STORAGE_KEY = 'lexispark_mw_keys';

export function getMerriamKeys() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      sd4: (raw.sd4 || '').trim(),
      thesaurus: (raw.thesaurus || '').trim(),
      learners: (raw.learners || '').trim()
    };
  } catch {
    return { sd4: '', thesaurus: '', learners: '' };
  }
}

export function saveMerriamKeys({ sd4 = '', thesaurus = '', learners = '' }) {
  const clean = {
    sd4: (sd4 || '').trim(),
    thesaurus: (thesaurus || '').trim(),
    learners: (learners || '').trim()
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  return clean;
}

export function hasAnyMerriamKey() {
  const k = getMerriamKeys();
  return Boolean(k.sd4 || k.thesaurus || k.learners);
}

// Clean Merriam-Webster inline formatting tokens like {bc}, {it}word{/it}, {sx|syn||}, {a_link|word}, etc.
export function cleanMwText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/\{bc\}/g, '')
    .replace(/\{it\}([\s\S]*?)\{\/it\}/g, '$1')
    .replace(/\{b\}([\s\S]*?)\{\/b\}/g, '$1')
    .replace(/\{sc\}([\s\S]*?)\{\/sc\}/g, '$1')
    .replace(/\{wi\}([\s\S]*?)\{\/wi\}/g, '$1')
    .replace(/\{inf\}([\s\S]*?)\{\/inf\}/g, '$1')
    .replace(/\{sup\}([\s\S]*?)\{\/sup\}/g, '$1')
    .replace(/\{ldquo\}/g, '“')
    .replace(/\{rdquo\}/g, '”')
    .replace(/\{phrase\}([\s\S]*?)\{\/phrase\}/g, '$1')
    .replace(/\{qword\}([\s\S]*?)\{\/qword\}/g, '$1')
    .replace(/\{parahw\}([\s\S]*?)\{\/parahw\}/g, '$1')
    .replace(/\{gloss\}([\s\S]*?)\{\/gloss\}/g, '($1)')
    .replace(/\{sn\}[^}]*\{\/sn\}/g, '')
    .replace(/\{(?:a_link|d_link|i_link|sx|et_link|dxt)\|([^|}]+)[^}]*\}/g, '$1')
    .replace(/\{dx\}[\s\S]*?\{\/dx\}/g, '')
    .replace(/\{dx_def\}[\s\S]*?\{\/dx_def\}/g, '')
    .replace(/\{dx_ety\}[\s\S]*?\{\/dx_ety\}/g, '')
    .replace(/\{ma\}[\s\S]*?\{\/ma\}/g, '')
    .replace(/\{[^}]+\}/g, '')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function buildMwAudioUrl(audioBase) {
  if (!audioBase || typeof audioBase !== 'string') return null;
  let subdir;
  if (audioBase.startsWith('bix')) subdir = 'bix';
  else if (audioBase.startsWith('gg')) subdir = 'gg';
  else if (/^[^a-zA-Z]/.test(audioBase)) subdir = 'number';
  else subdir = audioBase[0].toLowerCase();
  return `https://media.merriam-webster.com/audio/prons/en/us/mp3/${subdir}/${audioBase}.mp3`;
}

function extractExamplesFromDef(defBlocks, limit = 6) {
  const examples = [];
  const walk = (node) => {
    if (!node || examples.length >= limit) return;
    if (Array.isArray(node)) {
      if (node[0] === 'vis' && Array.isArray(node[1])) {
        for (const item of node[1]) {
          const t = cleanMwText(item?.t || '');
          if (t && t.length >= 6 && !examples.includes(t)) {
            examples.push(t);
            if (examples.length >= limit) return;
          }
        }
        return;
      }
      for (const child of node) walk(child);
    } else if (typeof node === 'object') {
      for (const val of Object.values(node)) walk(val);
    }
  };
  walk(defBlocks);
  return examples;
}

// Extract sense-level { def, examples } pairs from MW `def` sseq blocks for accurate definition+example pairing
function extractSensesFromDef(defBlocks, limit = 6) {
  const senses = [];
  const walk = (node) => {
    if (!node || senses.length >= limit) return;
    if (Array.isArray(node)) {
      if (node[0] === 'sense' && node[1] && typeof node[1] === 'object') {
        const dt = node[1].dt;
        if (Array.isArray(dt)) {
          let defTxt = '';
          const exs = [];
          for (const part of dt) {
            if (!Array.isArray(part)) continue;
            if (part[0] === 'text' && !defTxt) defTxt = cleanMwText(part[1]);
            else if (part[0] === 'vis' && Array.isArray(part[1])) {
              for (const v of part[1]) {
                const ex = cleanMwText(v?.t || '');
                if (ex && ex.length >= 6 && !exs.includes(ex)) exs.push(ex);
                if (exs.length >= 2) break;
              }
            }
          }
          if (defTxt && defTxt.length >= 3) {
            senses.push({ def: defTxt, exs });
          }
        }
        return;
      }
      for (const child of node) walk(child);
    } else if (typeof node === 'object') {
      for (const val of Object.values(node)) walk(val);
    }
  };
  walk(defBlocks);
  return senses;
}

// Extract Defined Run-On Phrases / Idioms (`dros`) embedded inside MW entries (e.g. "break the ice" under "ice")
function extractIdiomsFromDros(dros, refId) {
  if (!Array.isArray(dros)) return [];
  const out = [];
  for (const dro of dros) {
    const phrase = cleanMwText(dro?.drp || '').replace(/^[:\-–\s]+/, '').trim();
    if (!phrase || phrase.length < 3) continue;
    const senses = extractSensesFromDef(dro.def || [], 3);
    const allExs = extractExamplesFromDef(dro.def || [], 4);
    if (!senses.length) continue;
    out.push({
      phrase,
      type: /\b(?:get|look|give|put|take|come|go|run|make|set|turn|break|bring|hold|keep|pull|carry|figure|find|work)\s+\w+/i.test(phrase) && phrase.split(/\s+/).length <= 3
        ? 'Phrasal Verb'
        : 'Idiom',
      source: MW_ENDPOINTS[refId]?.shortLabel || 'Merriam-Webster',
      meanings: senses.map((s, i) => ({
        rank: i + 1,
        meaning: s.def,
        easy: s.exs.slice(0, 1).length ? s.exs.slice(0, 1) : (allExs[0] ? [allExs[0]] : []),
        complex: s.exs.slice(1, 2).length ? s.exs.slice(1, 2) : (allExs[1] ? [allExs[1]] : [])
      }))
    });
    if (out.length >= 6) break;
  }
  return out;
}

function parseMwEntryList(data, refId, word) {
  if (!Array.isArray(data) || !data.length) return null;
  // Merriam-Webster returns an array of strings when word is misspelled/not found
  if (typeof data[0] === 'string') {
    return {
      ref: refId,
      label: MW_ENDPOINTS[refId].label,
      suggestions: data.slice(0, 6),
      found: false
    };
  }

  const targetLow = word.toLowerCase();
  const entries = data.filter((e) => e && typeof e === 'object');
  if (!entries.length) return null;

  // Prefer exact headword matches first, then exact match in dros/stems
  const exact = entries.filter((e) => {
    const id = (e?.meta?.id || '').split(':')[0].toLowerCase();
    const hw = (e?.hwi?.hw || '').replace(/\*/g, '').toLowerCase();
    const stems = (e?.meta?.stems || []).map((s) => String(s).toLowerCase());
    return id === targetLow || hw === targetLow || stems.includes(targetLow);
  });
  const chosen = exact.length ? exact : entries.slice(0, 2);

  const pos = [];
  const meanings = [];
  const syns = new Set();
  const ants = new Set();
  const idioms = [];
  let ipa = '';
  let audioUrl = null;
  let etymology = '';
  const allExamples = [];

  for (const item of chosen.slice(0, 4)) {
    const fl = (item.fl || (refId === 'thesaurus' ? 'term' : 'word')).toLowerCase();
    if (fl && !pos.includes(fl)) pos.push(fl);

    const prs = item?.hwi?.prs || [];
    if (!ipa && prs[0]?.mw) ipa = `/${prs[0].mw}/`;
    if (!audioUrl && prs[0]?.sound?.audio) {
      audioUrl = buildMwAudioUrl(prs[0].sound.audio);
    }

    if (!etymology && Array.isArray(item.et)) {
      const etTxt = item.et
        .filter((part) => Array.isArray(part) && part[0] === 'text')
        .map((part) => cleanMwText(part[1]))
        .filter(Boolean)
        .join(' ');
      if (etTxt) etymology = etTxt;
    }

    // Extract idioms/phrases embedded in MW entry (`dros`)
    for (const idm of extractIdiomsFromDros(item.dros, refId)) {
      if (!idioms.some((x) => x.phrase.toLowerCase() === idm.phrase.toLowerCase())) {
        idioms.push(idm);
      }
    }

    // Pair deep senses + real examples first; supplement from shortdef / cxs
    const deepSenses = extractSensesFromDef(item.def || [], 4);
    const itemExs = extractExamplesFromDef(item.def || [], 6);
    itemExs.forEach((ex) => { if (!allExamples.includes(ex)) allExamples.push(ex); });

    if (deepSenses.length) {
      for (const s of deepSenses) {
        if (!meanings.some((m) => m[1].toLowerCase() === s.def.toLowerCase())) {
          meanings.push([fl, s.def, s.exs]);
        }
      }
    } else if (Array.isArray(item.shortdef) && item.shortdef.length) {
      for (let i = 0; i < item.shortdef.length && i < 4; i++) {
        const cleanDef = cleanMwText(item.shortdef[i]);
        if (!cleanDef) continue;
        const exs = i === 0 ? itemExs.slice(0, 2) : [];
        if (!meanings.some((m) => m[1].toLowerCase() === cleanDef.toLowerCase())) {
          meanings.push([fl, cleanDef, exs]);
        }
      }
    } else if (Array.isArray(item.cxs) && item.cxs.length) {
      const cx = item.cxs[0];
      const lbl = cleanMwText(cx?.cxl || '');
      const tgt = cleanMwText(cx?.cxtis?.[0]?.cxt || '');
      if (lbl && tgt) meanings.push([fl, `${lbl} ${tgt}`, []]);
    }

    // Thesaurus synonyms & antonyms live in meta.syns and meta.ants (arrays of arrays)
    if (Array.isArray(item?.meta?.syns)) {
      for (const grp of item.meta.syns) {
        if (Array.isArray(grp)) grp.forEach((s) => s && syns.add(s));
      }
    }
    if (Array.isArray(item?.meta?.ants)) {
      for (const grp of item.meta.ants) {
        if (Array.isArray(grp)) grp.forEach((a) => a && ants.add(a));
      }
    }
  }

  return {
    ref: refId,
    label: MW_ENDPOINTS[refId].label,
    found: meanings.length > 0 || syns.size > 0 || ants.size > 0 || idioms.length > 0,
    pos,
    meanings: meanings.slice(0, 8),
    syns: [...syns].slice(0, 18),
    ants: [...ants].slice(0, 14),
    idioms: idioms.slice(0, 6),
    ipa,
    audioUrl,
    etymology,
    examples: allExamples.slice(0, 6),
    suggestions: []
  };
}

async function fetchSingleMw(refId, word, apiKey) {
  const endpoint = MW_ENDPOINTS[refId];
  if (!endpoint || !apiKey) return null;
  const url = `${endpoint.base}${encodeURIComponent(word)}?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url);
  const rawText = await res.text();

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(`${endpoint.shortLabel}: Invalid or unauthorized API key`);
    }
    throw new Error(`${endpoint.shortLabel} HTTP ${res.status}`);
  }

  // MW returns HTTP 200 plain text on invalid/unsubscribed API key!
  const trimmed = (rawText || '').trim();
  if (/invalid api key|not subscribed|key is required|api key/i.test(trimmed) && !trimmed.startsWith('[')) {
    throw new Error(`${endpoint.shortLabel}: Invalid API key or not subscribed to ${refId}`);
  }

  let data;
  try {
    data = JSON.parse(trimmed);
  } catch {
    throw new Error(`${endpoint.shortLabel}: Unexpected response (${trimmed.slice(0, 60)})`);
  }
  return parseMwEntryList(data, refId, word);
}

// Verify a single MW API key cleanly using a guaranteed dictionary word
export async function testMerriamKey(refId, apiKey) {
  const probe = refId === 'thesaurus' ? 'umpire' : refId === 'learners' ? 'apple' : 'baseball';
  const t0 = performance.now();
  const res = await fetchSingleMw(refId, probe, (apiKey || '').trim());
  const ms = Math.round(performance.now() - t0);
  if (!res?.found) {
    throw new Error(`${MW_ENDPOINTS[refId]?.shortLabel}: Connected but returned empty entry.`);
  }
  return { ref: refId, label: MW_ENDPOINTS[refId].shortLabel, probe, ms };
}

export async function testAllMerriamKeys(keysInput) {
  const keys = keysInput || getMerriamKeys();
  const active = ['sd4', 'thesaurus', 'learners'].filter((id) => Boolean((keys[id] || '').trim()));
  if (!active.length) return [];
  const settled = await Promise.allSettled(active.map((id) => testMerriamKey(id, keys[id])));
  return active.map((id, idx) => {
    const out = settled[idx];
    return out.status === 'fulfilled'
      ? { id, ok: true, msg: `✓ ${out.value.label} valid (${out.value.ms}ms)` }
      : { id, ok: false, msg: `✕ ${out.reason?.message || `${id} failed`}` };
  });
}

// Fetch from all configured Merriam-Webster references in parallel (sd4, thesaurus, learners)
export async function fetchMerriamBundle(rawWord) {
  const word = (rawWord || '').trim().toLowerCase();
  if (!word || !navigator.onLine) return null;
  const keys = getMerriamKeys();
  const activeRefs = ['sd4', 'thesaurus', 'learners'].filter((id) => Boolean(keys[id]));
  if (!activeRefs.length) return null;

  const settled = await Promise.allSettled(
    activeRefs.map((id) => fetchSingleMw(id, word, keys[id]))
  );

  const results = {};
  const errors = [];
  for (let i = 0; i < activeRefs.length; i++) {
    const id = activeRefs[i];
    const outcome = settled[i];
    if (outcome.status === 'fulfilled' && outcome.value) {
      results[id] = outcome.value;
    } else if (outcome.status === 'rejected') {
      errors.push(outcome.reason?.message || `${id} failed`);
    }
  }

  if (!Object.keys(results).length && !errors.length) return null;
  return { word, results, errors, fetchedAt: Date.now() };
}

// Convert a Merriam-Webster bundle into a LexiSpark lexicon entry (used when offline lexicon lacks the word)
export function mwBundleToLexiconEntry(bundle) {
  if (!bundle?.results) return null;
  const order = ['learners', 'sd4', 'thesaurus'];
  const pos = [];
  const meanings = [];
  const syns = new Set();
  const ants = new Set();
  const idioms = [];
  let ipa = '';
  let etymology = '';
  let audioUrl = null;
  const sourcesUsed = [];

  for (const id of order) {
    const r = bundle.results[id];
    if (!r?.found) continue;
    sourcesUsed.push(MW_ENDPOINTS[id].shortLabel);
    (r.pos || []).forEach((p) => { if (!pos.includes(p)) pos.push(p); });
    if (id !== 'thesaurus' || !meanings.length) {
      (r.meanings || []).forEach((m) => {
        if (meanings.length < 8 && !meanings.some((x) => x[1].toLowerCase() === m[1].toLowerCase())) {
          meanings.push(m);
        }
      });
    }
    (r.syns || []).forEach((s) => syns.add(s));
    (r.ants || []).forEach((a) => ants.add(a));
    (r.idioms || []).forEach((idm) => {
      if (!idioms.some((x) => x.phrase.toLowerCase() === idm.phrase.toLowerCase())) idioms.push(idm);
    });
    if (!ipa && r.ipa) ipa = r.ipa;
    if (!etymology && r.etymology) etymology = r.etymology;
    if (!audioUrl && r.audioUrl) audioUrl = r.audioUrl;
  }

  if (!meanings.length && !idioms.length) return null;
  return {
    p: pos.length ? pos : ['word'],
    c: 'general',
    m: meanings,
    s: [...syns].slice(0, 14),
    a: [...ants].slice(0, 10),
    i: ipa ? [ipa, ''] : undefined,
    e: etymology || undefined,
    src: `${sourcesUsed.join(' + ')} (Saved Offline)`,
    mwAudio: audioUrl || undefined,
    mw: bundle.results,
    idioms: idioms.length ? idioms : undefined
  };
}

// Non-destructive progressive merge: keeps all existing good data and appends newly fetched online data
export function mergeEntryWithOnline(existing, incoming) {
  if (!existing) return { entry: incoming, changed: Boolean(incoming) };
  if (!incoming) return { entry: existing, changed: false };

  let changed = false;
  const merged = {
    ...existing,
    p: [...(existing.p || [])],
    m: (existing.m || []).map((m) => [m[0], m[1], [...(m[2] || [])], ...(m[3] ? [m[3]] : [])]),
    s: [...(existing.s || [])],
    a: [...(existing.a || [])]
  };

  for (const p of incoming.p || []) {
    if (p && !merged.p.includes(p)) { merged.p.push(p); changed = true; }
  }

  for (const nm of incoming.m || []) {
    const defLow = (nm[1] || '').trim().toLowerCase();
    if (!defLow) continue;
    const match = merged.m.find((em) => (em[1] || '').trim().toLowerCase() === defLow);
    if (match) {
      // Fill missing examples into the existing sense!
      for (const ex of nm[2] || []) {
        if (ex && !match[2].includes(ex)) {
          match[2].push(ex);
          changed = true;
        }
      }
    } else if (merged.m.length < 12) {
      merged.m.push([nm[0] || merged.p[0] || 'word', nm[1], [...(nm[2] || [])]]);
      changed = true;
    }
  }

  // Fill empty example on primary sense if incoming has any good example
  if (merged.m.length && !(merged.m[0][2]?.length)) {
    const firstEx = (incoming.m || []).find((nm) => nm[2]?.length)?.[2]?.[0];
    if (firstEx) {
      merged.m[0][2] = [firstEx];
      changed = true;
    }
  }

  for (const s of incoming.s || []) {
    if (s && !merged.s.includes(s) && merged.s.length < 16) { merged.s.push(s); changed = true; }
  }
  for (const a of incoming.a || []) {
    if (a && !merged.a.includes(a) && merged.a.length < 12) { merged.a.push(a); changed = true; }
  }

  if (incoming.i?.[0] && !(merged.i?.[0])) {
    merged.i = [incoming.i[0], merged.i?.[1] || incoming.i[1] || ''];
    changed = true;
  }
  if (incoming.i?.[1] && !(merged.i?.[1])) {
    merged.i = [merged.i?.[0] || incoming.i[0] || '', incoming.i[1]];
    changed = true;
  }
  if (incoming.e && (!merged.e || merged.e.length < 12)) {
    merged.e = incoming.e;
    changed = true;
  }
  if (incoming.mwAudio && !merged.mwAudio) {
    merged.mwAudio = incoming.mwAudio;
    changed = true;
  }
  if (incoming.wikiImg && !merged.wikiImg) {
    merged.wikiImg = incoming.wikiImg;
    changed = true;
  }
  if (incoming.mw) {
    merged.mw = { ...(merged.mw || {}), ...incoming.mw };
    changed = true;
  }
  if (incoming.idioms?.length) {
    const cur = [...(merged.idioms || [])];
    for (const idm of incoming.idioms) {
      if (!cur.some((x) => x.phrase.toLowerCase() === idm.phrase.toLowerCase())) {
        cur.push(idm);
        changed = true;
      }
    }
    merged.idioms = cur;
  }
  if (changed && incoming.src && !String(merged.src || '').includes('Enriched')) {
    merged.enriched = true;
    merged.updatedAt = Date.now();
  }
  return { entry: merged, changed };
}
