// Word DNA (Wiktionary Affixes + Verified Roots), Word Family, 110+ Irregular Verbs, Plain Summaries & Visuals

let WIKTIONARY_AFFIXES = { prefixes: {}, suffixes: {} };
export function setAffixDictionary(data) {
  if (data && data.prefixes && data.suffixes) WIKTIONARY_AFFIXES = data;
}

const PREFIXES = [
  ['proto', '“first / original / earliest form”'],
  ['pseudo', '“false / pretend”'],
  ['micro', '“tiny / very small”'],
  ['macro', '“large / big”'],
  ['multi', '“many”'],
  ['super', '“above / beyond”'],
  ['inter', '“between / among”'],
  ['trans', '“across / change”'],
  ['under', '“beneath / too little”'],
  ['over', '“too much / above”'],
  ['anti', '“against”'],
  ['auto', '“self”'],
  ['tele', '“far / distant”'],
  ['semi', '“half / partly”'],
  ['mono', '“one / single”'],
  ['poly', '“many”'],
  ['post', '“after”'],
  ['pre', '“before”'],
  ['sub', '“under / below”'],
  ['mis', '“wrongly / badly”'],
  ['dis', '“not / apart / reverse”'],
  ['non', '“not”'],
  ['bio', '“life / living”'],
  ['un', '“not / opposite”'],
  ['in', '“not / into”'],
  ['im', '“not (before b, m, p)”'],
  ['il', '“not (before l)”'],
  ['ir', '“not (before r)”'],
  ['re', '“again / back”'],
  ['co', '“together / with”'],
  ['ex', '“out / former”'],
  ['de', '“down / away / undo”']
];

const SUFFIXES = [
  ['ableness', '“state of being capable of”'],
  ['ibility', '“ability to be”'],
  ['itarian', '“person or system favoring”'],
  ['itative', '“having the power or quality of”'],
  ['ative', '“tending to / having quality of”'],
  ['ation', '“process or result of”'],
  ['ition', '“action or state of”'],
  ['tion', '“action or state”'],
  ['sion', '“action or state”'],
  ['ment', '“result or means of”'],
  ['ness', '“quality or state of”'],
  ['able', '“capable of being”'],
  ['ible', '“capable of being”'],
  ['ient', '“tending to / having quality of”'],
  ['ant', '“doing / causing / person who”'],
  ['ent', '“doing / having quality of”'],
  ['less', '“without”'],
  ['ful', '“full of”'],
  ['ous', '“having the quality of”'],
  ['ive', '“tending to / doing”'],
  ['ity', '“state or quality of”'],
  ['ship', '“status, skill, or role of”'],
  ['hood', '“state or group of”'],
  ['ism', '“belief, system, or practice”'],
  ['ist', '“person who practices”'],
  ['ize', '“to make or become”'],
  ['ise', '“to make or become”'],
  ['ify', '“to make or cause to be”'],
  ['ing', '“ongoing action / state”'],
  ['ed', '“past / completed”'],
  ['er', '“one who / more”'],
  ['est', '“most”'],
  ['ly', '“in a … manner”']
];

const BOUND_ROOTS = [
  ['type', 'Greek typos — “model, pattern, stamp, or kind”'],
  ['sil', 'Latin salire — “leap, jump, or spring” (bounce back)'],
  ['sal', 'Latin salire — “leap, jump, or spring”'],
  ['comprehend', '“grasp together / fully understand”'],
  ['prehens', 'Latin prehendere — “grasp or seize”'],
  ['spect', 'Latin spectare — “look at, watch, or see”'],
  ['spic', 'Latin specere — “look or observe”'],
  ['duc', 'Latin ducere — “lead, guide, or bring”'],
  ['duct', 'Latin ductus — “lead, channel, or guide”'],
  ['port', 'Latin portare — “carry or bring”'],
  ['scrib', 'Latin scribere — “write”'],
  ['script', 'Latin scriptum — “written”'],
  ['mit', 'Latin mittere — “send or let go”'],
  ['miss', 'Latin missum — “sent”'],
  ['vert', 'Latin vertere — “turn or change direction”'],
  ['vers', 'Latin versum — “turned”'],
  ['dict', 'Latin dicere — “say, speak, or declare”'],
  ['fac', 'Latin facere — “make or do”'],
  ['fact', 'Latin factum — “made or done”'],
  ['fect', 'Latin facere — “make, shape, or do”'],
  ['fic', 'Latin facere — “make or produce”'],
  ['cred', 'Latin credere — “believe or trust”'],
  ['vid', 'Latin videre — “see”'],
  ['vis', 'Latin visum — “seen / sight”'],
  ['aud', 'Latin audire — “hear or listen”'],
  ['struct', 'Latin struere — “build or arrange”'],
  ['rupt', 'Latin rumpere — “break or burst”'],
  ['tract', 'Latin trahere — “pull or drag”'],
  ['pend', 'Latin pendere — “hang or weigh”'],
  ['pens', 'Latin pensare — “weigh or pay”'],
  ['pos', 'Latin ponere — “put or place”'],
  ['pon', 'Latin ponere — “put or place”'],
  ['fer', 'Latin ferre — “bear, carry, or bring”'],
  ['gen', 'Greek/Latin gen — “birth, origin, or produce”'],
  ['cogn', 'Latin cognoscere — “know or learn”'],
  ['sent', 'Latin sentire — “feel or perceive”'],
  ['sens', 'Latin sensus — “feeling or sense”'],
  ['cap', 'Latin capere — “take or seize”'],
  ['cept', 'Latin captum — “taken or grasped”'],
  ['cip', 'Latin capere — “take or hold”'],
  ['ten', 'Latin tenere — “hold or keep”'],
  ['tain', 'Latin tenere — “hold”'],
  ['ven', 'Latin venire — “come”'],
  ['vent', 'Latin ventum — “come”'],
  ['grad', 'Latin gradi — “step or go”'],
  ['gress', 'Latin gressus — “step or walk”'],
  ['cur', 'Latin currere — “run or flow”'],
  ['curs', 'Latin cursus — “run or course”'],
  ['mob', 'Latin movere — “move”'],
  ['mot', 'Latin motus — “move or motion”'],
  ['flu', 'Latin fluere — “flow”'],
  ['flux', 'Latin fluxus — “flow”'],
  ['lum', 'Latin lumen — “light”'],
  ['luc', 'Latin lux — “light, clear”'],
  ['vac', 'Latin vacuus — “empty”'],
  ['nov', 'Latin novus — “new”'],
  ['viv', 'Latin vivere — “live”'],
  ['vit', 'Latin vita — “life”'],
  ['morph', 'Greek morphe — “form or shape”'],
  ['phil', 'Greek philos — “love or fondness”'],
  ['phob', 'Greek phobos — “fear”'],
  ['arch', 'Greek arkhein — “chief, ruler, or origin”'],
  ['chron', 'Greek khronos — “time”'],
  ['graph', 'Greek graphein — “write or draw”'],
  ['gram', 'Greek gramma — “letter, written mark”'],
  ['path', 'Greek pathos — “feeling or suffering”'],
  ['log', 'Greek logos — “word, reason, or study”'],
  ['equ', 'Latin aequus — “equal or fair”'],
  ['ben', 'Latin bene — “good or well”'],
  ['mal', 'Latin malus — “bad or harmful”'],
  ['magn', 'Latin magnus — “great or large”'],
  ['ject', 'Latin jacere — “throw or cast”'],
  ['junct', 'Latin jungere — “join or connect”'],
  ['lect', 'Latin legere — “choose, gather, or read”'],
  ['loc', 'Latin locus — “place”'],
  ['man', 'Latin manus — “hand”'],
  ['mem', 'Latin memor — “mindful / remember”'],
  ['migr', 'Latin migrare — “move or wander”'],
  ['nat', 'Latin natus — “born”'],
  ['not', 'Latin notare — “mark or know”'],
  ['pel', 'Latin pellere — “push or drive”'],
  ['puls', 'Latin pulsus — “push or beat”'],
  ['flect', 'Latin flectere — “bend”'],
  ['flex', 'Latin flexus — “bend”'],
  ['frag', 'Latin frangere — “break”'],
  ['fract', 'Latin fractus — “broken”'],
  ['phon', 'Greek phone — “sound or voice”'],
  ['phot', 'Greek phos — “light”'],
  ['plic', 'Latin plicare — “fold”'],
  ['prim', 'Latin primus — “first”'],
  ['reg', 'Latin regere — “rule or guide”'],
  ['sci', 'Latin scire — “know”'],
  ['sect', 'Latin secare — “cut”'],
  ['sequ', 'Latin sequi — “follow”'],
  ['secut', 'Latin secutus — “follow”'],
  ['serv', 'Latin servare — “keep, protect, or serve”'],
  ['sign', 'Latin signum — “mark or sign”'],
  ['simil', 'Latin similis — “like or similar”'],
  ['son', 'Latin sonus — “sound”'],
  ['spir', 'Latin spirare — “breathe”'],
  ['stat', 'Latin stare — “stand or set”'],
  ['strict', 'Latin stringere — “bind tight”'],
  ['tang', 'Latin tangere — “touch”'],
  ['tact', 'Latin tactus — “touch”'],
  ['temp', 'Latin tempus — “time”'],
  ['term', 'Latin terminus — “boundary or end”'],
  ['terr', 'Latin terra — “earth or land”'],
  ['tort', 'Latin torquere — “twist”'],
  ['val', 'Latin valere — “be strong or worth”'],
  ['ver', 'Latin verus — “true”'],
  ['voc', 'Latin vocare — “voice or call”'],
  ['vok', 'Latin vocare — “call”'],
  ['volv', 'Latin volvere — “roll or turn”'],
  ['volut', 'Latin volutus — “rolled or turned”']
];

const DNA_OVERRIDES = {
  prototype: {
    prefix: { part: 'proto-', meaning: '“first, earliest, or original” (Greek prōtos)' },
    core: { part: 'type', meaning: '“model, pattern, or example” (so together: first original model!)' },
    suffix: null,
    summary: 'First original working model'
  },
  resilient: {
    prefix: { part: 're-', meaning: '“back / again”' },
    core: { part: 'sil (salire)', meaning: 'Latin salire — “leap, jump, or spring” (together: springing back!)' },
    suffix: { part: '-ient', meaning: '“having the quality of / tending to”' },
    summary: 'Bouncing back quickly'
  },
  authoritative: {
    prefix: null,
    core: { part: 'author', meaning: 'Creator, originator, or trusted expert' },
    suffix: { part: '-itative', meaning: '“having the power or quality of”' },
    summary: 'Trusted with strong authority'
  },
  authoritarian: {
    prefix: null,
    core: { part: 'author', meaning: 'Creator, origin, or commanding ruler' },
    suffix: { part: '-itarian', meaning: '“person or system favoring strict obedience”' },
    summary: 'Demanding strict obedience'
  },
  authority: {
    prefix: null,
    core: { part: 'author', meaning: 'Originator or trusted source' },
    suffix: { part: '-ity', meaning: '“state, condition, or power of being”' },
    summary: 'Power to make decisions'
  },
  authorship: {
    prefix: null,
    core: { part: 'author', meaning: 'Writer or creator of a work' },
    suffix: { part: '-ship', meaning: '“role, status, or craft of”' },
    summary: 'State of being the writer'
  },
  unforgettable: {
    prefix: { part: 'un-', meaning: '“not” / impossible to' },
    core: { part: 'forget', meaning: 'Fail to remember or lose from memory' },
    suffix: { part: '-able', meaning: '“capable of being”' },
    summary: 'Impossible to forget'
  },
  incomprehensible: {
    prefix: { part: 'in-', meaning: '“not” / opposite' },
    core: { part: 'comprehend', meaning: 'Grasp together / fully understand' },
    suffix: { part: '-ible', meaning: '“capable of being”' },
    summary: 'Impossible to understand'
  },
  misunderstand: {
    prefix: { part: 'mis-', meaning: '“wrongly / badly”' },
    core: { part: 'understand', meaning: 'Know and grasp the meaning of something' },
    suffix: null,
    summary: 'Understand in the wrong way'
  },
  gratitude: {
    prefix: null,
    core: { part: 'grat (gratus)', meaning: 'Latin gratus — “pleasing, thankful, or grateful”' },
    suffix: { part: '-itude', meaning: '“state or feeling of being”' },
    summary: 'Feeling deeply thankful'
  }
};

// Simple everyday 2-5 word meanings for Quick Snap (no technical jargon!)
const SIMPLE_SNAP_OVERRIDES = {
  dog: ['Friendly pet animal', 'Loyal four-legged companion', 'Domesticated barking animal'],
  cat: ['Small furry pet animal', 'Playful house feline', 'Animal that purrs and meows'],
  apple: ['Sweet crisp red/green fruit', 'Healthy everyday tree fruit', 'Popular crunchy snack'],
  prototype: ['First original working model', 'Early test sample of something', 'Standard pattern to copy'],
  prompt: ['Cause someone to act', 'Right on time; quick', 'Helpful cue or reminder'],
  resilient: ['Quick to bounce back', 'Strong after hard times', 'Flexible and recovers fast'],
  get: ['Receive or obtain something', 'Become or change state', 'Arrive, move, or understand'],
  'look up': ['Search for information', 'Check a word or fact', 'Start getting better'],
  'look into': ['Check or study carefully', 'Investigate a problem'],
  'look forward': ['Feel excited for later', 'Wait happily for something'],
  in: ['Inside a space or place', 'During a time period', 'Wearing or using something'],
  on: ['Resting atop a surface', 'Happening on a specific day', 'Active or turned on'],
  but: ['Shows contrast or difference', 'Except for; only']
};

export function simplifyMeaningText(raw) {
  let txt = (raw || '').replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  txt = txt.replace(/^a member of the genus \w+/i, 'a type of animal');
  txt = txt.replace(/^someone who /i, 'person who ');
  txt = txt.replace(/^something that /i, 'thing that ');
  const firstPart = txt.split(';')[0].trim();
  const words = firstPart.split(' ').slice(0, 7).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function getSimpleSnapPhrases(word, entry) {
  const w = word.toLowerCase();
  if (SIMPLE_SNAP_OVERRIDES[w]) return SIMPLE_SNAP_OVERRIDES[w];
  const rawSenses = (entry?.m || []).slice(0, 3).map((m) => simplifyMeaningText(m[1])).filter(Boolean);
  const unique = [...new Set(rawSenses)];
  return unique.length ? unique : [`Meaning of ${word}`];
}

// Normalize inflections in searches like "looking forward" -> "look forward"
const INFLECTION_STEMS = {
  looking: 'look', looked: 'look', looks: 'look',
  getting: 'get', got: 'get', gotten: 'get', gets: 'get',
  giving: 'give', gave: 'give', given: 'give', gives: 'give',
  breaking: 'break', broke: 'break', broken: 'break', breaks: 'break',
  taking: 'take', took: 'take', taken: 'take', takes: 'take',
  making: 'make', made: 'make', makes: 'make',
  putting: 'put', puts: 'put',
  running: 'run', ran: 'run', runs: 'run',
  coming: 'come', came: 'come', comes: 'come',
  going: 'go', went: 'go', gone: 'go', goes: 'go',
  figuring: 'figure', figured: 'figure', figures: 'figure',
  hanging: 'hang', hung: 'hang', hangs: 'hang',
  calling: 'call', called: 'call', calls: 'call',
  spilling: 'spill', spilled: 'spill', spilt: 'spill',
  hitting: 'hit', hits: 'hit'
};

export function normalizeQueryTokens(q) {
  return (q || '').toLowerCase().trim().split(/\s+/).map((t) => INFLECTION_STEMS[t] || t).join(' ');
}

export function resolveClickableWord(rawToken, lexiconMap) {
  const multi = (rawToken || '').toLowerCase().trim().replace(/[^a-z'\s-]/g, '').replace(/\s+/g, ' ');
  if (!multi) return null;
  if (lexiconMap[multi]) return multi;
  const w = multi.replace(/[^a-z']/g, '');
  if (!w) return null;
  if (lexiconMap[w]) return w;
  if (INFLECTION_STEMS[w] && lexiconMap[INFLECTION_STEMS[w]]) return INFLECTION_STEMS[w];
  for (const suf of ['ies', 'ied', 'ing', 'es', 'ed', 'ly', 's']) {
    if (w.endsWith(suf) && w.length - suf.length >= 2) {
      let base = w.slice(0, w.length - suf.length);
      if (suf === 'ies' || suf === 'ied') base += 'y';
      if (lexiconMap[base]) return base;
      if (lexiconMap[base + 'e']) return base + 'e';
      if (base.length >= 3 && base.slice(-1) === base.slice(-2, -1) && lexiconMap[base.slice(0, -1)]) {
        return base.slice(0, -1);
      }
    }
  }
  return null;
}

const IRREGULAR_ROWS = [
  ['arise','arises','arising','arose','arisen'],['awake','awakes','awaking','awoke','awoken'],
  ['be','is/are','being','was/were','been'],['bear','bears','bearing','bore','borne'],
  ['beat','beats','beating','beat','beaten'],['become','becomes','becoming','became','become'],
  ['begin','begins','beginning','began','begun'],['bend','bends','bending','bent','bent'],
  ['bet','bets','betting','bet','bet'],['bite','bites','biting','bit','bitten'],
  ['bleed','bleeds','bleeding','bled','bled'],['blow','blows','blowing','blew','blown'],
  ['break','breaks','breaking','broke','broken'],['bring','brings','bringing','brought','brought'],
  ['build','builds','building','built','built'],['buy','buys','buying','bought','bought'],
  ['catch','catches','catching','caught','caught'],['choose','chooses','choosing','chose','chosen'],
  ['come','comes','coming','came','come'],['cost','costs','costing','cost','cost'],
  ['cut','cuts','cutting','cut','cut'],['deal','deals','dealing','dealt','dealt'],
  ['dig','digs','digging','dug','dug'],['do','does','doing','did','done'],
  ['draw','draws','drawing','drew','drawn'],['drink','drinks','drinking','drank','drunk'],
  ['drive','drives','driving','drove','driven'],['eat','eats','eating','ate','eaten'],
  ['fall','falls','falling','fell','fallen'],['feed','feeds','feeding','fed','fed'],
  ['feel','feels','feeling','felt','felt'],['fight','fights','fighting','fought','fought'],
  ['find','finds','finding','found','found'],['fly','flies','flying','flew','flown'],
  ['forbid','forbids','forbidding','forbade','forbidden'],['forget','forgets','forgetting','forgot','forgotten'],
  ['forgive','forgives','forgiving','forgave','forgiven'],['freeze','freezes','freezing','froze','frozen'],
  ['give','gives','giving','gave','given'],['go','goes','going','went','gone'],
  ['grow','grows','growing','grew','grown'],['hang','hangs','hanging','hung','hung'],
  ['have','has','having','had','had'],['hear','hears','hearing','heard','heard'],
  ['hide','hides','hiding','hid','hidden'],['hit','hits','hitting','hit','hit'],
  ['hold','holds','holding','held','held'],['hurt','hurts','hurting','hurt','hurt'],
  ['keep','keeps','keeping','kept','kept'],['know','knows','knowing','knew','known'],
  ['lay','lays','laying','laid','laid'],['lead','leads','leading','led','led'],
  ['leave','leaves','leaving','left','left'],['lend','lends','lending','lent','lent'],
  ['let','lets','letting','let','let'],['lie','lies','lying','lay','lain'],
  ['light','lights','lighting','lit','lit'],['lose','loses','losing','lost','lost'],
  ['make','makes','making','made','made'],['mean','means','meaning','meant','meant'],
  ['meet','meets','meeting','met','met'],['pay','pays','paying','paid','paid'],
  ['put','puts','putting','put','put'],['read','reads','reading','read','read'],
  ['ride','rides','riding','rode','ridden'],['ring','rings','ringing','rang','rung'],
  ['rise','rises','rising','rose','risen'],['run','runs','running','ran','run'],
  ['say','says','saying','said','said'],['see','sees','seeing','saw','seen'],
  ['seek','seeks','seeking','sought','sought'],['sell','sells','selling','sold','sold'],
  ['send','sends','sending','sent','sent'],['set','sets','setting','set','set'],
  ['shake','shakes','shaking','shook','shaken'],['shine','shines','shining','shone','shone'],
  ['shoot','shoots','shooting','shot','shot'],['show','shows','showing','showed','shown'],
  ['shut','shuts','shutting','shut','shut'],['sing','sings','singing','sang','sung'],
  ['sink','sinks','sinking','sank','sunk'],['sit','sits','sitting','sat','sat'],
  ['sleep','sleeps','sleeping','slept','slept'],['slide','slides','sliding','slid','slid'],
  ['speak','speaks','speaking','spoke','spoken'],['spend','spends','spending','spent','spent'],
  ['spin','spins','spinning','spun','spun'],['spread','spreads','spreading','spread','spread'],
  ['stand','stands','standing','stood','stood'],['steal','steals','stealing','stole','stolen'],
  ['stick','sticks','sticking','stuck','stuck'],['strike','strikes','striking','struck','struck'],
  ['swear','swears','swearing','swore','sworn'],['sweep','sweeps','sweeping','swept','swept'],
  ['swim','swims','swimming','swam','swum'],['swing','swings','swinging','swung','swung'],
  ['take','takes','taking','took','taken'],['teach','teaches','teaching','taught','taught'],
  ['tear','tears','tearing','tore','torn'],['tell','tells','telling','told','told'],
  ['think','thinks','thinking','thought','thought'],['throw','throws','throwing','threw','thrown'],
  ['understand','understands','understanding','understood','understood'],['wake','wakes','waking','woke','woken'],
  ['wear','wears','wearing','wore','worn'],['win','wins','winning','won','won'],
  ['write','writes','writing','wrote','written']
];

export const IRREGULAR_VERBS = {
  get: { type: 'Irregular Verb (US/UK difference)', note: 'Past Participle: "got" (UK) vs "gotten" (US)', forms: [
    { label: '1st (Base)', value: 'get', speak: 'get', lang: 'en-US' },
    { label: '3rd Person', value: 'gets', speak: 'gets', lang: 'en-US' },
    { label: 'Present Part.', value: 'getting', speak: 'getting', lang: 'en-US' },
    { label: '2nd (Past)', value: 'got', speak: 'got', lang: 'en-US' },
    { label: '3rd (Past Part.)', value: 'got (UK) / gotten (US)', speak: 'gotten', lang: 'en-US', ukSpeak: 'got' }
  ]},
  learn: { type: 'Both Regular & Irregular (US/UK)', note: 'US prefers "learned"; UK uses both "learnt" & "learned"', forms: [
    { label: '1st (Base)', value: 'learn', speak: 'learn', lang: 'en-US' },
    { label: '3rd Person', value: 'learns', speak: 'learns', lang: 'en-US' },
    { label: 'Present Part.', value: 'learning', speak: 'learning', lang: 'en-US' },
    { label: '2nd (US/Reg)', value: 'learned', speak: 'learned', lang: 'en-US' },
    { label: '2nd/3rd (UK Irreg)', value: 'learnt', speak: 'learnt', lang: 'en-GB' }
  ]},
  dream: { type: 'Both Regular & Irregular (US/UK)', note: 'US: dreamed · UK: dreamt / dreamed', forms: [
    { label: '1st (Base)', value: 'dream', speak: 'dream', lang: 'en-US' },
    { label: '3rd Person', value: 'dreams', speak: 'dreams', lang: 'en-US' },
    { label: 'Present Part.', value: 'dreaming', speak: 'dreaming', lang: 'en-US' },
    { label: '2nd (US/Reg)', value: 'dreamed', speak: 'dreamed', lang: 'en-US' },
    { label: '2nd/3rd (UK Irreg)', value: 'dreamt', speak: 'dreamt', lang: 'en-GB' }
  ]},
  burn: { type: 'Both Regular & Irregular (US/UK)', note: 'US: burned · UK: burnt / burned', forms: [
    { label: '1st (Base)', value: 'burn', speak: 'burn', lang: 'en-US' },
    { label: '3rd Person', value: 'burns', speak: 'burns', lang: 'en-US' },
    { label: 'Present Part.', value: 'burning', speak: 'burning', lang: 'en-US' },
    { label: '2nd (US/Reg)', value: 'burned', speak: 'burned', lang: 'en-US' },
    { label: '2nd/3rd (UK Irreg)', value: 'burnt', speak: 'burnt', lang: 'en-GB' }
  ]},
  spell: { type: 'Both Regular & Irregular (US/UK)', note: 'US: spelled · UK: spelt / spelled', forms: [
    { label: '1st (Base)', value: 'spell', speak: 'spell', lang: 'en-US' },
    { label: '3rd Person', value: 'spells', speak: 'spells', lang: 'en-US' },
    { label: 'Present Part.', value: 'spelling', speak: 'spelling', lang: 'en-US' },
    { label: '2nd (US/Reg)', value: 'spelled', speak: 'spelled', lang: 'en-US' },
    { label: '2nd/3rd (UK Irreg)', value: 'spelt', speak: 'spelt', lang: 'en-GB' }
  ]}
};

for (const [b, s, ing, p2, p3] of IRREGULAR_ROWS) {
  if (!IRREGULAR_VERBS[b]) {
    IRREGULAR_VERBS[b] = {
      type: 'Irregular Verb',
      note: `${b} → ${p2} → ${p3}`,
      forms: [
        { label: '1st (Base)', value: b, speak: b, lang: 'en-US' },
        { label: '3rd Person', value: s, speak: s, lang: 'en-US' },
        { label: 'Present Part.', value: ing, speak: ing, lang: 'en-US' },
        { label: '2nd (Past)', value: p2, speak: p2, lang: 'en-US' },
        { label: '3rd (Past Part.)', value: p3, speak: p3, lang: 'en-US' }
      ]
    };
  }
}

function lookupCoreMeaning(stem, lexiconMap) {
  if (SIMPLE_SNAP_OVERRIDES[stem]?.[0]) return SIMPLE_SNAP_OVERRIDES[stem][0];
  if (lexiconMap && lexiconMap[stem]?.m?.[0]?.[1]) {
    return simplifyMeaningText(lexiconMap[stem].m[0][1]);
  }
  for (const [r, desc] of BOUND_ROOTS) {
    if (stem === r || (stem.length >= 4 && r.length >= 4 && stem.includes(r))) {
      return desc;
    }
  }
  return null;
}

export function analyzeWordDNA(word, lexiconMap = null) {
  const w = word.toLowerCase();
  if (DNA_OVERRIDES[w]) return DNA_OVERRIDES[w];

  let prefix = null;
  let suffix = null;
  let core = w;

  if (w.length >= 5) {
    for (const [p, meaning] of PREFIXES) {
      if (w.startsWith(p) && w.length - p.length >= 3) {
        const wiktMeaning = WIKTIONARY_AFFIXES.prefixes[p + '-'];
        prefix = { part: p + '-', meaning: wiktMeaning ? `${meaning} (${wiktMeaning.slice(0, 60)})` : meaning };
        core = w.slice(p.length);
        break;
      }
    }
  }

  if (core.length >= 5) {
    for (const [s, meaning] of SUFFIXES) {
      if (core.endsWith(s) && core.length - s.length >= 3) {
        const wiktMeaning = WIKTIONARY_AFFIXES.suffixes['-' + s];
        suffix = { part: '-' + s, meaning: wiktMeaning ? `${meaning} (${wiktMeaning.slice(0, 60)})` : meaning };
        core = core.slice(0, core.length - s.length);
        break;
      }
    }
  }

  let coreMeaning = (prefix || suffix) ? lookupCoreMeaning(core, lexiconMap) : null;
  if (!coreMeaning && (prefix || suffix)) {
    const withE = core + 'e';
    const eMeaning = lookupCoreMeaning(withE, lexiconMap);
    if (eMeaning) {
      core = withE;
      coreMeaning = eMeaning;
    }
  }

  if ((prefix || suffix) && !coreMeaning) {
    const fullRoot = lookupCoreMeaning(w, lexiconMap);
    const simple = SIMPLE_SNAP_OVERRIDES[w]?.[0] || (lexiconMap?.[w]?.m?.[0]?.[1] ? simplifyMeaningText(lexiconMap[w].m[0][1]) : 'Core word meaning');
    return {
      prefix: null,
      core: { part: w, meaning: fullRoot || simple || 'Core root word' },
      suffix: null,
      summary: simple
    };
  }

  const entryDef = lexiconMap?.[w]?.m?.[0]?.[1];
  const simpleDef = SIMPLE_SNAP_OVERRIDES[w]?.[0] || (entryDef ? simplifyMeaningText(entryDef) : null);
  return {
    prefix,
    core: {
      part: core,
      meaning: coreMeaning || simpleDef || 'Core root word'
    },
    suffix,
    summary: simpleDef || `Built around "${core}"`
  };
}

export function findWordFamily(word, vocabKeys) {
  const w = word.toLowerCase();
  const dna = analyzeWordDNA(w);
  let root = dna.core.part.split(' ')[0];
  if (root.length < 4 && w.length >= 4) root = w.slice(0, 4);
  if (root.length < 4) return { root: w, members: [] };

  const family = [];
  const prefixVariants = ['un', 'in', 'im', 're', 'dis', 'mis', 'non', 'over', 'under', 'proto'];
  for (let i = 0; i < vocabKeys.length; i++) {
    const k = vocabKeys[i];
    if (k === w || k.includes(' ') || k.length < root.length) continue;
    const isDirectStem = k.startsWith(root);
    const isPrefixedStem = prefixVariants.some((p) => k.startsWith(p + root));
    if (isDirectStem || isPrefixedStem) {
      family.push(k);
      if (family.length >= 12) break;
    }
  }
  family.sort((a, b) => a.length - b.length || a.localeCompare(b));
  return { root, members: family };
}

export function getVerbForms(word, posList = []) {
  const w = word.toLowerCase();
  if (IRREGULAR_VERBS[w]) return IRREGULAR_VERBS[w];
  if (posList[0] !== 'verb' || w.includes(' ')) return null;

  const s = w.endsWith('s') || w.endsWith('x') || w.endsWith('ch') || w.endsWith('sh') ? w + 'es'
    : (w.endsWith('y') && !/[aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's');
  const cvc = /^[a-z]*[^aeiou][aeiou][bcdfghjklmnpqrstvz]$/.test(w) && w.length <= 5;
  const stem = cvc ? w + w.slice(-1) : w;
  const ing = w.endsWith('e') && !w.endsWith('ee') ? w.slice(0, -1) + 'ing' : stem + 'ing';
  const ed = w.endsWith('e') ? w + 'd' : (w.endsWith('y') && !/[aeiou]y$/.test(w) ? w.slice(0, -1) + 'ied' : stem + 'ed');

  return {
    type: 'Regular Verb',
    note: 'Standard regular conjugation (-s, -ing, -ed)',
    forms: [
      { label: '1st (Base)', value: w, speak: w, lang: 'en-US' },
      { label: '3rd Person', value: s, speak: s, lang: 'en-US' },
      { label: 'Present Part.', value: ing, speak: ing, lang: 'en-US' },
      { label: '2nd (Past)', value: ed, speak: ed, lang: 'en-US' },
      { label: '3rd (Past Part.)', value: ed, speak: ed, lang: 'en-US' }
    ]
  };
}

export const AI_WORD_IMAGES = {
  apple: './assets/ai/apple.jpg',
  author: './assets/ai/author.jpg',
  authoritative: './assets/ai/author.jpg',
  authoritarian: './assets/ai/author.jpg',
  authority: './assets/ai/author.jpg',
  authorship: './assets/ai/author.jpg',
  dog: './assets/ai/dog.jpg',
  get: './assets/ai/get.jpg',
  gratitude: './assets/ai/gratitude.jpg',
  incomprehensible: './assets/ai/incomprehensible.jpg',
  'look up': './assets/ai/look_up.jpg',
  'break the ice': './assets/ai/break_the_ice.jpg',
  'piece of cake': './assets/ai/piece_of_cake.jpg',
  prompt: './assets/ai/prompt.jpg',
  prototype: './assets/ai/prototype.jpg',
  resilient: './assets/ai/resilient.jpg'
};

export const AI_ZONE_IMAGES = {
  bubbles: './assets/ai/zone_bubbles.jpg'
};

export function getBundledAiImage(word) {
  return AI_WORD_IMAGES[(word || '').toLowerCase().trim()] || null;
}

export function getAnimatedCoreVisualSVG(word, entry, cachedImageUrl = null) {
  const w = word.toLowerCase();
  const cat = entry?.c || 'general';
  const pos = (entry?.p?.[0] || 'word').toLowerCase();
  const shortDef = simplifyMeaningText(entry?.m?.[0]?.[1] || '');
  const bundledAi = getBundledAiImage(w);
  const imgSrc = cachedImageUrl || bundledAi;

  if (imgSrc) {
    const badgeText = bundledAi && !cachedImageUrl ? '✨ AI Visual · Offline' : '🌐 Real Photo';
    return `<div style="display:flex;align-items:center;gap:14px;justify-content:center;flex-wrap:wrap;">
      <div style="position:relative;flex-shrink:0;">
        <img src="${imgSrc}" alt="${word}" style="width:142px;height:142px;object-fit:cover;border-radius:16px;border:2px solid rgba(99,102,241,0.55);box-shadow:0 10px 26px rgba(0,0,0,0.34);display:block;" />
        <span style="position:absolute;bottom:6px;left:6px;right:6px;font-size:9px;font-weight:800;text-align:center;padding:2px 6px;border-radius:999px;background:rgba(11,16,32,0.78);color:#e2e8f0;backdrop-filter:blur(4px);">${badgeText}</span>
      </div>
      <div style="text-align:left;max-width:210px;">
        <div style="font-size:20px;font-weight:800;line-height:1.15;">${word}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:5px;line-height:1.38;">${shortDef}</div>
      </div>
    </div>`;
  }

  if (w === 'prototype') {
    return `<svg viewBox="0 0 380 140" style="width:100%;height:135px;">
      <rect x="30" y="14" width="320" height="108" rx="18" fill="#6366f1" fill-opacity="0.12" stroke="#6366f1" stroke-opacity="0.45"/>
      <polygon points="120,44 155,28 190,44 190,82 155,98 120,82" fill="#38bdf8" fill-opacity="0.25" stroke="#38bdf8" stroke-width="2" stroke-dasharray="4 3">
        <animate attributeName="stroke-dashoffset" values="0;16" dur="2s" repeatCount="indefinite"/>
      </polygon>
      <path d="M204 62 L226 62 M218 55 L228 62 L218 69" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round"/>
      <polygon points="240,44 275,28 310,44 310,82 275,98 240,82" fill="#10b981" fill-opacity="0.28" stroke="#10b981" stroke-width="2"/>
      <text x="190" y="114" text-anchor="middle" fill="currentColor" font-size="12" font-weight="700">prototype · First Original Model → Final Product</text>
    </svg>`;
  }

  if (w === 'apple') {
    return `<svg viewBox="0 0 380 140" style="width:100%;height:135px;">
      <defs>
        <radialGradient id="appleGrad" cx="38%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#fca5a5"/><stop offset="35%" stop-color="#ef4444"/><stop offset="100%" stop-color="#991b1b"/>
        </radialGradient>
      </defs>
      <g><animateTransform attributeName="transform" type="rotate" values="-3 190 70; 3 190 70; -3 190 70" dur="2.6s" repeatCount="indefinite"/>
        <path d="M190 40 C172 26, 144 40, 148 72 C152 102, 174 114, 190 108 C206 114, 228 102, 232 72 C236 40, 208 26, 190 40 Z" fill="url(#appleGrad)" stroke="#7f1d1d" stroke-width="2"/>
        <ellipse cx="170" cy="60" rx="7" ry="15" transform="rotate(-20 170 60)" fill="#ffffff" fill-opacity="0.35"/>
        <path d="M190 40 Q192 22 202 18" fill="none" stroke="#78350f" stroke-width="4" stroke-linecap="round"/>
        <path d="M193 30 Q214 16 222 30 Q206 40 193 30 Z" fill="#22c55e" stroke="#15803d" stroke-width="1.5"/>
      </g>
      <text x="190" y="130" text-anchor="middle" fill="currentColor" font-size="12" font-weight="700">apple · Crisp Red / Green Fruit</text>
    </svg>`;
  }

  if (w === 'dog') {
    return `<svg viewBox="0 0 380 140" style="width:100%;height:135px;">
      <g><animateTransform attributeName="transform" type="translate" values="0,0; 0,-3; 0,0" dur="2s" repeatCount="indefinite"/>
        <ellipse cx="148" cy="58" rx="14" ry="26" transform="rotate(18 148 58)" fill="#b45309" stroke="#78350f" stroke-width="2"/>
        <ellipse cx="232" cy="58" rx="14" ry="26" transform="rotate(-18 232 58)" fill="#b45309" stroke="#78350f" stroke-width="2"/>
        <circle cx="190" cy="62" r="34" fill="#f59e0b" stroke="#92400e" stroke-width="2.5"/>
        <circle cx="177" cy="56" r="4.5" fill="#1e293b"/><circle cx="203" cy="56" r="4.5" fill="#1e293b"/>
        <circle cx="178.5" cy="54.5" r="1.5" fill="#fff"/><circle cx="204.5" cy="54.5" r="1.5" fill="#fff"/>
        <ellipse cx="190" cy="72" rx="15" ry="11" fill="#fde68a"/><ellipse cx="190" cy="68" rx="6" ry="4" fill="#1e293b"/>
        <path d="M185 78 Q190 92 195 78 Z" fill="#fb7185"/>
      </g>
      <text x="190" y="126" text-anchor="middle" fill="currentColor" font-size="12" font-weight="700">dog · Friendly Pet Animal</text>
    </svg>`;
  }

  if (w === 'cat') {
    return `<svg viewBox="0 0 380 140" style="width:100%;height:135px;">
      <polygon points="154,48 164,22 178,42" fill="#94a3b8" stroke="#475569" stroke-width="2"/>
      <polygon points="226,48 216,22 202,42" fill="#94a3b8" stroke="#475569" stroke-width="2"/>
      <circle cx="190" cy="64" r="30" fill="#cbd5e1" stroke="#475569" stroke-width="2.5"/>
      <circle cx="178" cy="58" r="4" fill="#0f172a"/><circle cx="202" cy="58" r="4" fill="#0f172a"/>
      <polygon points="186,67 194,67 190,72" fill="#fb7185"/>
      <path d="M148 66 L170 68 M148 73 L170 72 M210 68 L232 66 M210 72 L232 73" stroke="#475569" stroke-width="1.8" stroke-linecap="round"/>
      <text x="190" y="126" text-anchor="middle" fill="currentColor" font-size="12" font-weight="700">cat · Small Furry Pet</text>
    </svg>`;
  }

  if (w === 'resilient') {
    return `<svg viewBox="0 0 380 140" style="width:100%;height:135px;">
      <rect x="34" y="14" width="312" height="108" rx="18" fill="#10b981" fill-opacity="0.12" stroke="#10b981" stroke-opacity="0.45"/>
      <path d="M90 86 Q140 86 190 50 Q240 16 290 50" fill="none" stroke="#10b981" stroke-width="3" stroke-dasharray="5 4"/>
      <circle cx="190" cy="54" r="16" fill="#10b981" fill-opacity="0.3" stroke="#10b981" stroke-width="2.5">
        <animateTransform attributeName="transform" type="translate" values="0,20; 0,-8; 0,20" dur="1.7s" repeatCount="indefinite"/>
      </circle>
      <text x="190" y="108" text-anchor="middle" fill="currentColor" font-size="12" font-weight="700">resilient · Bouncing Back Strong</text>
    </svg>`;
  }

  if (w === 'get') {
    return `<svg viewBox="0 0 380 140" style="width:100%;height:135px;">
      <rect x="18" y="18" width="102" height="92" rx="16" fill="#6366f1" fill-opacity="0.14" stroke="#6366f1" stroke-opacity="0.5"/>
      <g><animateTransform attributeName="transform" type="translate" values="0,0; 0,6; 0,0" dur="1.8s" repeatCount="indefinite"/>
        <path d="M69 28 L69 56 M60 47 L69 58 L78 47" fill="none" stroke="#10b981" stroke-width="3.2" stroke-linecap="round"/>
      </g>
      <rect x="48" y="64" width="42" height="26" rx="7" fill="#10b981" fill-opacity="0.3" stroke="#10b981" stroke-width="2"/>
      <text x="69" y="128" text-anchor="middle" fill="currentColor" font-size="12" font-weight="700">#1 Obtain</text>
      <rect x="139" y="18" width="102" height="92" rx="16" fill="#f59e0b" fill-opacity="0.12" stroke="#f59e0b" stroke-opacity="0.5"/>
      <circle cx="168" cy="64" r="12" fill="none" stroke="currentColor" stroke-opacity="0.4" stroke-width="2" stroke-dasharray="3 3"/>
      <path d="M184 64 L196 64 M192 59 L197 64 L192 69" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="212" cy="64" r="13" fill="#f59e0b" fill-opacity="0.35" stroke="#f59e0b" stroke-width="2">
        <animate attributeName="r" values="11;14;11" dur="2s" repeatCount="indefinite"/>
      </circle>
      <text x="190" y="128" text-anchor="middle" fill="currentColor" font-size="12" font-weight="700">#2 Become</text>
      <rect x="260" y="18" width="102" height="92" rx="16" fill="#38bdf8" fill-opacity="0.12" stroke="#38bdf8" stroke-opacity="0.5"/>
      <path d="M276 76 L305 76 L320 52 L342 52" fill="none" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/>
      <circle cx="342" cy="52" r="6" fill="#38bdf8"><animate attributeName="opacity" values="0.4;1;0.4" dur="1.5s" repeatCount="indefinite"/></circle>
      <text x="311" y="128" text-anchor="middle" fill="currentColor" font-size="12" font-weight="700">#3 Arrive / Grasp</text>
    </svg>`;
  }

  if (w.startsWith('author')) {
    return `<svg viewBox="0 0 380 140" style="width:100%;height:135px;">
      <rect x="95" y="24" width="190" height="84" rx="16" fill="#6366f1" fill-opacity="0.14" stroke="#6366f1" stroke-opacity="0.5"/>
      <path d="M140 50 L190 60 L240 50 L240 90 L190 100 L140 90 Z" fill="#6366f1" fill-opacity="0.22" stroke="#6366f1" stroke-width="2"/>
      <line x1="190" y1="60" x2="190" y2="100" stroke="#6366f1" stroke-width="2"/>
      <g><animateTransform attributeName="transform" type="rotate" values="-6 215 48; 6 215 48; -6 215 48" dur="2.2s" repeatCount="indefinite"/>
        <path d="M210 56 L236 28 L242 34 L216 62 Z" fill="#f59e0b" stroke="#f59e0b" stroke-width="1.5"/>
      </g>
      <text x="190" y="128" text-anchor="middle" fill="currentColor" font-size="12" font-weight="700">${w} · Creator / Origin</text>
    </svg>`;
  }

  const categoryBadges = {
    animal: { emoji: '🐾', color: '#f59e0b', label: 'Animal' },
    food: { emoji: '🍎', color: '#ef4444', label: 'Food' },
    plant: { emoji: '🌿', color: '#10b981', label: 'Plant' },
    person: { emoji: '👤', color: '#38bdf8', label: 'Person' },
    feeling: { emoji: '💛', color: '#ec4899', label: 'Feeling' },
    cognition: { emoji: '🧠', color: '#818cf8', label: 'Idea / Concept' },
    communication: { emoji: '💬', color: '#06b6d4', label: 'Grammar / Speech' },
    motion: { emoji: '⚡', color: '#10b981', label: 'Action' },
    artifact: { emoji: '🛠️', color: '#6366f1', label: 'Object' },
    phenomenon: { emoji: '🌦️', color: '#38bdf8', label: 'Nature' },
    general: { emoji: pos === 'verb' ? '⚡' : pos === 'adj' ? '✨' : '📦', color: '#6366f1', label: pos.toUpperCase() }
  };
  const badge = categoryBadges[cat] || categoryBadges.general;

  return `<svg viewBox="0 0 380 140" style="width:100%;height:135px;">
    <rect x="34" y="14" width="312" height="108" rx="18" fill="${badge.color}" fill-opacity="0.12" stroke="${badge.color}" stroke-opacity="0.45"/>
    <circle cx="190" cy="52" r="24" fill="${badge.color}" fill-opacity="0.22">
      <animate attributeName="r" values="22;26;22" dur="2.4s" repeatCount="indefinite"/>
    </circle>
    <text x="190" y="61" text-anchor="middle" font-size="26">${badge.emoji}</text>
    <text x="190" y="94" text-anchor="middle" fill="currentColor" font-size="14" font-weight="800">${word} · ${badge.label}</text>
    <text x="190" y="112" text-anchor="middle" fill="currentColor" opacity="0.72" font-size="11">${shortDef}</text>
  </svg>`;
}

export function getIdiomVisualSVG(phrase, meaning = '', showMeaning = true) {
  const p = (phrase || '').toLowerCase();
  const safePhrase = String(phrase || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const shortMeaning = showMeaning
    ? String(meaning || '').replace(/\s*\([^)]*\)/g, '').trim().slice(0, 52).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    : '';
  const aiMatch = getBundledAiImage(p)
    || (p.includes('break the ice') ? AI_WORD_IMAGES['break the ice'] : null)
    || (p.includes('piece of cake') ? AI_WORD_IMAGES['piece of cake'] : null)
    || (p.includes('look up') ? AI_WORD_IMAGES['look up'] : null);
  if (aiMatch) {
    return `<div style="position:relative;border-radius:14px;overflow:hidden;border:1px solid rgba(99,102,241,0.45);height:132px;background:#0b1020;">
      <img src="${aiMatch}" alt="${safePhrase}" style="width:100%;height:100%;object-fit:cover;display:block;" />
      <div style="position:absolute;inset:auto 0 0 0;padding:6px 10px;background:linear-gradient(transparent,rgba(11,16,32,0.88));font-size:11px;font-weight:800;color:#fff;text-align:center;">✨ ${safePhrase}</div>
    </div>`;
  }
  if (p.includes('break the ice')) {
    return `<svg viewBox="0 0 320 110" style="width:100%;height:105px;">
      <rect x="10" y="10" width="300" height="90" rx="14" fill="#38bdf8" fill-opacity="0.12" stroke="#38bdf8" stroke-opacity="0.4"/>
      <polygon points="85,30 155,25 148,74 78,70" fill="#bae6fd" fill-opacity="0.35" stroke="#38bdf8" stroke-width="2">
        <animateTransform attributeName="transform" type="translate" values="0,0; -4,0; 0,0" dur="2.4s" repeatCount="indefinite"/>
      </polygon>
      <polygon points="165,26 235,32 230,72 158,74" fill="#bae6fd" fill-opacity="0.35" stroke="#38bdf8" stroke-width="2">
        <animateTransform attributeName="transform" type="translate" values="0,0; 4,0; 0,0" dur="2.4s" repeatCount="indefinite"/>
      </polygon>
      <path d="M156 26 L160 44 L152 56 L158 74" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
      <text x="160" y="92" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">Crack Awkward Silence → Friendly Chat</text>
    </svg>`;
  }
  if (p.includes('piece of cake')) {
    return `<svg viewBox="0 0 320 110" style="width:100%;height:105px;">
      <rect x="10" y="10" width="300" height="90" rx="14" fill="#f59e0b" fill-opacity="0.12" stroke="#f59e0b" stroke-opacity="0.4"/>
      <g><animateTransform attributeName="transform" type="translate" values="0,0; 0,-3; 0,0" dur="2.2s" repeatCount="indefinite"/>
        <polygon points="110,68 205,40 205,72 110,72" fill="#fde68a" stroke="#d97706" stroke-width="2"/>
        <rect x="110" y="60" width="95" height="12" rx="3" fill="#fb7185" fill-opacity="0.7"/>
        <circle cx="195" cy="36" r="6" fill="#ef4444"/>
      </g>
      <text x="160" y="92" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">Super Easy &amp; Effortless!</text>
    </svg>`;
  }
  if (p.includes('get over')) {
    return `<svg viewBox="0 0 320 110" style="width:100%;height:105px;">
      <rect x="10" y="10" width="300" height="90" rx="14" fill="#10b981" fill-opacity="0.12" stroke="#10b981" stroke-opacity="0.4"/>
      <rect x="136" y="48" width="48" height="28" rx="6" fill="#f59e0b" fill-opacity="0.3" stroke="#f59e0b" stroke-width="2"/>
      <path d="M72 74 Q160 12 248 74" fill="none" stroke="#10b981" stroke-width="2.5" stroke-dasharray="5 4"/>
      <circle cx="248" cy="74" r="6" fill="#10b981"><animate attributeName="r" values="5;8;5" dur="1.6s" repeatCount="indefinite"/></circle>
      <text x="160" y="92" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">Move Past Hurdle / Recover</text>
    </svg>`;
  }
  if (p.includes('get along')) {
    return `<svg viewBox="0 0 320 110" style="width:100%;height:105px;">
      <rect x="10" y="10" width="300" height="90" rx="14" fill="#6366f1" fill-opacity="0.12" stroke="#6366f1" stroke-opacity="0.4"/>
      <circle cx="122" cy="48" r="14" fill="#38bdf8" fill-opacity="0.35" stroke="#38bdf8" stroke-width="2"/>
      <circle cx="198" cy="48" r="14" fill="#10b981" fill-opacity="0.35" stroke="#10b981" stroke-width="2"/>
      <path d="M140 48 L180 48" stroke="#f59e0b" stroke-width="3" stroke-linecap="round"/>
      <text x="160" y="52" text-anchor="middle" font-size="14">🤝</text>
      <text x="160" y="92" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">Friendly Harmony Together</text>
    </svg>`;
  }
  if (p.includes('look up')) {
    return `<svg viewBox="0 0 320 110" style="width:100%;height:105px;">
      <rect x="10" y="10" width="300" height="90" rx="14" fill="#38bdf8" fill-opacity="0.12" stroke="#38bdf8" stroke-opacity="0.4"/>
      <circle cx="145" cy="46" r="18" fill="none" stroke="#38bdf8" stroke-width="3"/>
      <line x1="158" y1="59" x2="176" y2="74" stroke="#38bdf8" stroke-width="4" stroke-linecap="round"/>
      <path d="M195 62 L215 42 M205 42 L215 42 L215 52" fill="none" stroke="#10b981" stroke-width="3" stroke-linecap="round"/>
      <text x="160" y="92" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">Search Info / Get Better</text>
    </svg>`;
  }
  if (p.includes('look into')) {
    return `<svg viewBox="0 0 320 110" style="width:100%;height:105px;">
      <rect x="10" y="10" width="300" height="90" rx="14" fill="#818cf8" fill-opacity="0.12" stroke="#818cf8" stroke-opacity="0.4"/>
      <rect x="120" y="28" width="80" height="44" rx="8" fill="#818cf8" fill-opacity="0.2" stroke="#818cf8" stroke-width="2"/>
      <circle cx="160" cy="50" r="12" fill="none" stroke="#f59e0b" stroke-width="2.5">
        <animate attributeName="r" values="10;14;10" dur="1.8s" repeatCount="indefinite"/>
      </circle>
      <text x="160" y="92" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">Examine &amp; Investigate</text>
    </svg>`;
  }
  if (p.includes('look forward')) {
    return `<svg viewBox="0 0 320 110" style="width:100%;height:105px;">
      <rect x="10" y="10" width="300" height="90" rx="14" fill="#10b981" fill-opacity="0.12" stroke="#10b981" stroke-opacity="0.4"/>
      <rect x="200" y="28" width="44" height="36" rx="6" fill="#6366f1" fill-opacity="0.25" stroke="#6366f1" stroke-width="2"/>
      <path d="M88 46 L186 46 M176 38 L188 46 L176 54" fill="none" stroke="#10b981" stroke-width="3" stroke-linecap="round"/>
      <text x="160" y="92" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">Excited for Upcoming Event</text>
    </svg>`;
  }
  if (p.includes('give up')) {
    return `<svg viewBox="0 0 320 110" style="width:100%;height:105px;">
      <rect x="10" y="10" width="300" height="90" rx="14" fill="#f43f5e" fill-opacity="0.12" stroke="#f43f5e" stroke-opacity="0.4"/>
      <path d="M80 72 L145 72 L175 44 L240 44" fill="none" stroke="#10b981" stroke-width="2.5" stroke-dasharray="4 4"/>
      <circle cx="155" cy="60" r="11" fill="#f43f5e" fill-opacity="0.3" stroke="#f43f5e" stroke-width="2"/>
      <path d="M210 34 L218 44 L232 28" fill="none" stroke="#10b981" stroke-width="3" stroke-linecap="round"/>
      <text x="160" y="92" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">Stop Trying / Quit a Habit</text>
    </svg>`;
  }
  if (p.includes('get up')) {
    return `<svg viewBox="0 0 320 110" style="width:100%;height:105px;">
      <rect x="10" y="10" width="300" height="90" rx="14" fill="#f59e0b" fill-opacity="0.12" stroke="#f59e0b" stroke-opacity="0.4"/>
      <circle cx="115" cy="48" r="16" fill="#f59e0b" fill-opacity="0.35" stroke="#f59e0b" stroke-width="2"/>
      <g><animateTransform attributeName="transform" type="translate" values="0,4; 0,-4; 0,4" dur="2s" repeatCount="indefinite"/>
        <path d="M195 66 L195 34 M185 44 L195 32 L205 44" fill="none" stroke="#10b981" stroke-width="3" stroke-linecap="round"/>
      </g>
      <text x="160" y="92" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">Wake Up &amp; Rise Early</text>
    </svg>`;
  }
  if (p.includes('figure out')) {
    return `<svg viewBox="0 0 320 110" style="width:100%;height:105px;">
      <rect x="10" y="10" width="300" height="90" rx="14" fill="#818cf8" fill-opacity="0.12" stroke="#818cf8" stroke-opacity="0.4"/>
      <circle cx="160" cy="45" r="16" fill="#fde047" fill-opacity="0.3" stroke="#eab308" stroke-width="2">
        <animate attributeName="r" values="14;18;14" dur="1.8s" repeatCount="indefinite"/>
      </circle>
      <text x="160" y="51" text-anchor="middle" font-size="16">💡</text>
      <text x="160" y="92" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">Solve Puzzle / Understand Clearly</text>
    </svg>`;
  }

  // Dynamic Meaning-Aware Animated Scene Engine for ALL 570+ idioms & newly fetched phrases
  const hay = `${p} ${String(meaning || '').toLowerCase()}`;
  const themes = [
    { rx: /\b(time|day|hour|soon|late|wait|delay|put off|postpone|forever|once|moon|night|morning|final|good)\b/, c1: '#38bdf8', c2: '#6366f1', icon: '⏳', tag: 'TIME & MOMENT', anim: 'spin' },
    { rx: /\b(weather|rain|storm|cloud|wind|snow|cold|freeze|ice|sick|ill)\b/, c1: '#06b6d4', c2: '#64748b', icon: '⛈️', tag: 'MOOD & WEATHER', anim: 'float' },
    { rx: /\b(fire|burn|hot|heat|spark|angry|fury|boil|flame|passionate)\b/, c1: '#f97316', c2: '#f43f5e', icon: '🔥', tag: 'ENERGY & HEAT', anim: 'pulse' },
    { rx: /\b(water|sea|wave|swim|dive|sink|sail|flow|tide|drink|liquid|flood)\b/, c1: '#0ea5e9', c2: '#14b8a6', icon: '🌊', tag: 'FLOW & TIDE', anim: 'sway' },
    { rx: /\b(money|pay|cost|price|buy|sell|rich|poor|bank|worth|cheap|gold|cash)\b/, c1: '#f59e0b', c2: '#10b981', icon: '💰', tag: 'VALUE & COST', anim: 'bounce' },
    { rx: /\b(heart|love|care|friend|feel|kind|happy|sad|cry|smile|hug|like|affection)\b/, c1: '#ec4899', c2: '#fb7185', icon: '💖', tag: 'HEART & EMOTION', anim: 'pulse' },
    { rx: /\b(mind|think|idea|know|learn|study|understand|smart|clever|memory|forget|remember)\b/, c1: '#a855f7', c2: '#6366f1', icon: '💡', tag: 'MIND & INSIGHT', anim: 'pulse' },
    { rx: /\b(say|tell|speak|talk|secret|spill|bean|mouth|word|whisper|argue|chat|call|ask|answer)\b/, c1: '#8b5cf6', c2: '#38bdf8', icon: '🗣️', tag: 'SPEECH & EXPRESSION', anim: 'bounce' },
    { rx: /\b(hit|nail|break|fight|push|pull|force|strong|power|win|beat|crash|strike|cut)\b/, c1: '#f43f5e', c2: '#f59e0b', icon: '⚡', tag: 'ACTION & IMPACT', anim: 'shake' },
    { rx: /\b(eye|see|watch|look|dark|light|bright|clear|blind|view|show|hide|appear|notice)\b/, c1: '#22d3ee', c2: '#a78bfa', icon: '👁️', tag: 'VISION & FOCUS', anim: 'float' },
    { rx: /\b(run|walk|step|road|path|move|go|come|turn|carry|bring|climb|travel|leave|arrive|back|out|away)\b/, c1: '#10b981', c2: '#38bdf8', icon: '🚀', tag: 'MOTION & PATH', anim: 'sway' },
    { rx: /\b(rule|law|agree|trust|judge|fair|abide|order|right|wrong|deal|promise|account|honor)\b/, c1: '#6366f1', c2: '#14b8a6', icon: '⚖️', tag: 'RULE & BALANCE', anim: 'float' },
    { rx: /\b(grow|start|begin|build|make|create|end|stop|finish|work|try|help|keep|hold|hang|set)\b/, c1: '#34d399', c2: '#f59e0b', icon: '🌱', tag: 'GROWTH & CRAFT', anim: 'bounce' }
  ];
  let theme = themes.find((t) => t.rx.test(hay));
  if (!theme) {
    const palettes = [
      { c1: '#6366f1', c2: '#22d3ee', icon: '✨', tag: 'IDIOMATIC SCENE', anim: 'float' },
      { c1: '#a855f7', c2: '#ec4899', icon: '🌟', tag: 'FIGURATIVE SPARK', anim: 'pulse' },
      { c1: '#10b981', c2: '#38bdf8', icon: '🧭', tag: 'LIVING PHRASE', anim: 'sway' },
      { c1: '#f59e0b', c2: '#fb7185', icon: '🎭', tag: 'EXPRESSION ART', anim: 'bounce' }
    ];
    let h = 0;
    for (let i = 0; i < p.length; i++) h = (h * 31 + p.charCodeAt(i)) >>> 0;
    theme = palettes[h % palettes.length];
  }

  const gid = `ig_${Math.abs(p.split('').reduce((a, c) => (a * 33 + c.charCodeAt(0)) | 0, 7))}`;
  const animTag = theme.anim === 'pulse'
    ? '<animateTransform attributeName="transform" type="scale" values="1;1.14;1" dur="2.1s" repeatCount="indefinite"/>'
    : theme.anim === 'sway'
      ? '<animateTransform attributeName="transform" type="translate" values="-8,0; 8,0; -8,0" dur="3.1s" repeatCount="indefinite"/>'
      : theme.anim === 'bounce'
        ? '<animateTransform attributeName="transform" type="translate" values="0,3; 0,-5; 0,3" dur="2s" repeatCount="indefinite"/>'
        : theme.anim === 'shake'
          ? '<animateTransform attributeName="transform" type="rotate" values="-6; 6; -6" dur="1.8s" repeatCount="indefinite"/>'
          : '<animateTransform attributeName="transform" type="translate" values="0,2; 0,-4; 0,2" dur="2.8s" repeatCount="indefinite"/>';

  return `<svg viewBox="0 0 320 116" style="width:100%;height:112px;border-radius:12px;display:block;">
    <defs>
      <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${theme.c1}" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="${theme.c2}" stop-opacity="0.22"/>
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="316" height="112" rx="14" fill="url(#${gid})" stroke="${theme.c1}" stroke-opacity="0.45" stroke-width="1.5"/>
    <circle cx="52" cy="34" r="22" fill="${theme.c1}" fill-opacity="0.16">
      <animate attributeName="r" values="18;28;18" dur="3.6s" repeatCount="indefinite"/>
    </circle>
    <circle cx="272" cy="82" r="26" fill="${theme.c2}" fill-opacity="0.16">
      <animate attributeName="r" values="22;32;22" dur="4.2s" repeatCount="indefinite"/>
    </circle>
    <path d="M18 92 Q160 66 302 92" fill="none" stroke="${theme.c2}" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="6 5">
      <animate attributeName="stroke-dashoffset" values="0;22" dur="2.4s" repeatCount="indefinite"/>
    </path>
    <rect x="14" y="12" width="112" height="18" rx="9" fill="#0b1020" fill-opacity="0.45"/>
    <text x="70" y="24" text-anchor="middle" fill="${theme.c1}" font-size="8.5" font-weight="800" letter-spacing="0.6">${theme.tag}</text>
    <g transform="translate(160, 48)">
      <g>${animTag}
        <text x="0" y="8" text-anchor="middle" font-size="28">${theme.icon}</text>
      </g>
    </g>
    <text x="160" y="82" text-anchor="middle" fill="currentColor" font-size="13.5" font-weight="800">${safePhrase}</text>
    ${shortMeaning ? `<text x="160" y="99" text-anchor="middle" fill="currentColor" fill-opacity="0.72" font-size="9.5" font-weight="600">${shortMeaning}${String(meaning || '').length > 52 ? '…' : ''}</text>` : ''}
  </svg>`;
}

const COLLOCATION_BANK = {
  get: ['get ready', 'get married', 'get lost', 'get better', 'get along with'],
  make: ['make a decision', 'make a mistake', 'make progress', 'make sense'],
  do: ['do homework', 'do your best', 'do business', 'do a favor'],
  depend: ['depend on (someone/something)', 'depend upon'],
  afraid: ['afraid of (something)', 'afraid to (do)'],
  good: ['good at (a skill)', 'good for (health)', 'good with (people)'],
  interested: ['interested in (a topic)'],
  prototype: ['working prototype', 'build a prototype', 'test a prototype', 'early prototype'],
  prompt: ['prompt reply', 'prompt action', 'prompt someone to act', 'command prompt'],
  author: ['author of (a book)', 'best-selling author', 'lead author'],
  authoritative: ['authoritative source', 'authoritative voice', 'authoritative guide'],
  resilient: ['resilient person', 'resilient economy', 'resilient spirit'],
  dog: ['walk the dog', 'train a dog', 'loyal dog', 'guard dog'],
  apple: ['take a bite of an apple', 'fresh apple', 'apple orchard'],
  learn: ['learn from (mistakes)', 'learn about', 'learn by heart', 'quick to learn']
};

export function getCollocations(word, entry) {
  const w = word.toLowerCase();
  if (COLLOCATION_BANK[w]) return COLLOCATION_BANK[w];
  const pos = entry?.p?.[0];
  if (pos === 'verb') return [`${w} carefully`, `${w} quickly`, `try to ${w}`, `hard to ${w}`];
  if (pos === 'adj') return [`very ${w}`, `feel ${w}`, `seem ${w}`];
  if (pos === 'noun') return [`a new ${w}`, `about the ${w}`, `${w} of`];
  return [];
}

export function getDifficultyTier(rankIndex) {
  if (rankIndex < 0) return { label: 'Phrase / Grammar', color: '#818cf8' };
  if (rankIndex < 2500) return { label: 'Core · A1–A2', color: '#10b981' };
  if (rankIndex < 12000) return { label: 'Intermediate · B1–B2', color: '#38bdf8' };
  return { label: 'Advanced · C1–C2', color: '#f59e0b' };
}
