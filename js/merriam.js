// Merriam-Webster API v3 Integration (SD4 Intermediate Dictionary, Collegiate Thesaurus, Learner's Dictionary)
// Keys are stored strictly in the user's browser localStorage — never hardcoded in source control.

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
    sd4: sd4.trim(),
    thesaurus: thesaurus.trim(),
    learners: learners.trim()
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
    .replace(/\{ldquo\}/g, '“')
    .replace(/\{rdquo\}/g, '”')
    .replace(/\{phrase\}([\s\S]*?)\{\/phrase\}/g, '$1')
    .replace(/\{qword\}([\s\S]*?)\{\/qword\}/g, '$1')
    .replace(/\{parahw\}([\s\S]*?)\{\/parahw\}/g, '$1')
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

function extractExamplesFromDef(defBlocks) {
  const examples = [];
  const walk = (node) => {
    if (!node || examples.length >= 6) return;
    if (Array.isArray(node)) {
      if (node[0] === 'vis' && Array.isArray(node[1])) {
        for (const item of node[1]) {
          const t = cleanMwText(item?.t || '');
          if (t && t.length >= 6 && !examples.includes(t)) {
            examples.push(t);
            if (examples.length >= 6) return;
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

  // Prefer exact headword matches first
  const exact = entries.filter((e) => {
    const id = (e?.meta?.id || '').split(':')[0].toLowerCase();
    const hw = (e?.hwi?.hw || '').replace(/\*/g, '').toLowerCase();
    return id === targetLow || hw === targetLow;
  });
  const chosen = exact.length ? exact : entries.slice(0, 2);

  const pos = [];
  const meanings = [];
  const syns = new Set();
  const ants = new Set();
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

    const itemExs = extractExamplesFromDef(item.def || []);
    itemExs.forEach((ex) => { if (!allExamples.includes(ex)) allExamples.push(ex); });

    const shortdefs = Array.isArray(item.shortdef) ? item.shortdef : [];
    for (let i = 0; i < shortdefs.length && i < 4; i++) {
      const cleanDef = cleanMwText(shortdefs[i]);
      if (!cleanDef) continue;
      const exs = i === 0 ? itemExs.slice(0, 2) : [];
      meanings.push([fl, cleanDef, exs]);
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
    found: meanings.length > 0 || syns.size > 0 || ants.size > 0,
    pos,
    meanings: meanings.slice(0, 8),
    syns: [...syns].slice(0, 18),
    ants: [...ants].slice(0, 14),
    ipa,
    audioUrl,
    etymology,
    examples: allExamples.slice(0, 4),
    suggestions: []
  };
}

async function fetchSingleMw(refId, word, apiKey) {
  const endpoint = MW_ENDPOINTS[refId];
  if (!endpoint || !apiKey) return null;
  const url = `${endpoint.base}${encodeURIComponent(word)}?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`${endpoint.shortLabel} HTTP ${res.status}`);
  }
  const data = await res.json();
  return parseMwEntryList(data, refId, word);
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
  return { word, results, errors };
}

// Convert a Merriam-Webster bundle into a LexiSpark lexicon entry (used when offline lexicon lacks the word)
export function mwBundleToLexiconEntry(bundle) {
  if (!bundle?.results) return null;
  const order = ['learners', 'sd4', 'thesaurus'];
  const pos = [];
  const meanings = [];
  const syns = new Set();
  const ants = new Set();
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
      (r.meanings || []).forEach((m) => { if (meanings.length < 8) meanings.push(m); });
    }
    (r.syns || []).forEach((s) => syns.add(s));
    (r.ants || []).forEach((a) => ants.add(a));
    if (!ipa && r.ipa) ipa = r.ipa;
    if (!etymology && r.etymology) etymology = r.etymology;
    if (!audioUrl && r.audioUrl) audioUrl = r.audioUrl;
  }

  if (!meanings.length) return null;
  return {
    p: pos.length ? pos : ['word'],
    c: 'general',
    m: meanings,
    s: [...syns].slice(0, 12),
    a: [...ants].slice(0, 10),
    i: ipa ? [ipa, ''] : undefined,
    e: etymology || undefined,
    src: `${sourcesUsed.join(' + ')} (Saved Offline)`,
    mwAudio: audioUrl || undefined
  };
}
