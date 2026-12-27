// KeyFlow 核心逻辑：键位/手指映射、训练内容生成、计分、等级、成就与弱点分析。
// 纯函数模块，不依赖 DOM / localStorage，可在 Node 中直接测试。

const KEY_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']', '\\'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'"],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/']
];

// Shift 组合键：符号 → 基准键
const SHIFT_MAP = {
  '!': '1', '@': '2', '#': '3', '$': '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0',
  '_': '-', '+': '=', '{': '[', '}': ']', '|': '\\', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/'
};
const SHIFTED = Object.fromEntries(Object.entries(SHIFT_MAP).map(([s, b]) => [b, s]));

const FINGERS = {
  lp: { id: 'lp', name: '左手小指', short: '小指', hand: 'L' },
  lr: { id: 'lr', name: '左手无名指', short: '无名指', hand: 'L' },
  lm: { id: 'lm', name: '左手中指', short: '中指', hand: 'L' },
  li: { id: 'li', name: '左手食指', short: '食指', hand: 'L' },
  ri: { id: 'ri', name: '右手食指', short: '食指', hand: 'R' },
  rm: { id: 'rm', name: '右手中指', short: '中指', hand: 'R' },
  rr: { id: 'rr', name: '右手无名指', short: '无名指', hand: 'R' },
  rp: { id: 'rp', name: '右手小指', short: '小指', hand: 'R' },
  th: { id: 'th', name: '拇指', short: '拇指', hand: 'T' }
};

const HAND_NAMES = { L: '左手', R: '右手', T: '拇指' };

// 标准指法分区（QWERTY）
const FINGER_KEYS = {
  lp: ['1', 'q', 'a', 'z'],
  lr: ['2', 'w', 's', 'x'],
  lm: ['3', 'e', 'd', 'c'],
  li: ['4', '5', 'r', 't', 'f', 'g', 'v', 'b'],
  ri: ['6', '7', 'y', 'u', 'h', 'j', 'n', 'm'],
  rm: ['8', 'i', 'k', ','],
  rr: ['9', 'o', 'l', '.'],
  rp: ['0', 'p', ';', '/', '-', '=', '[', ']', '\\', "'"],
  th: [' ']
};

// 基准键 → { finger, base, shifted }
const KEY_INFO = {};
for (const [fid, keys] of Object.entries(FINGER_KEYS)) {
  for (const k of keys) KEY_INFO[k] = { finger: FINGERS[fid], base: k, shifted: SHIFTED[k] || null };
}

/** 字符对应的物理基准键（大写字母归到小写，Shift 符号归到数字/符号键） */
function baseKey(ch) {
  if (typeof ch !== 'string' || !ch) return null;
  if (ch === ' ') return ' ';
  let k = ch;
  if (k >= 'A' && k <= 'Z') k = k.toLowerCase();
  if (SHIFT_MAP[k]) k = SHIFT_MAP[k];
  return KEY_INFO[k] ? k : null;
}

function fingerOf(ch) {
  const b = baseKey(ch);
  return b ? KEY_INFO[b].finger : null;
}

function handOf(ch) {
  const f = fingerOf(ch);
  return f ? f.hand : null;
}

function isShiftChar(ch) {
  return (ch >= 'A' && ch <= 'Z') || Object.prototype.hasOwnProperty.call(SHIFT_MAP, ch);
}

/** 需要 Shift 的符号由哪只手的 Shift 负责（与按键手相反） */
function shiftKeyFor(ch) {
  const f = fingerOf(ch);
  if (!f || (f.hand !== 'L' && f.hand !== 'R')) return null;
  return f.hand === 'L'
    ? { base: 'ShiftRight', finger: FINGERS.rp, label: '右 Shift' }
    : { base: 'ShiftLeft', finger: FINGERS.lp, label: '左 Shift' };
}

function keyDisplay(ch) {
  if (ch === ' ') return '空格';
  if (ch >= 'a' && ch <= 'z') return ch.toUpperCase();
  return ch;
}

/**
 * 失误分类：
 * - crossover：目标键属于一只手，却按到了另一只手的领地（越界）
 * - finger：同一只手，但用错了手指
 * - other：其他（例如目标为空格却按了字母）
 */
function classifyError(expected, actual) {
  const ef = fingerOf(expected);
  const af = fingerOf(actual);
  const out = { type: 'other', expectedFinger: ef, actualFinger: af };
  if (!ef) return out;
  // 同一个物理键，但大小写 / 上档状态不一致：属于 Shift 漏按或多按
  if (expected !== actual && baseKey(actual) === baseKey(expected)) {
    return { ...out, type: 'shift', needShift: isShiftChar(expected) };
  }
  const bothSides = ef && af && (ef.hand === 'L' || ef.hand === 'R') && (af.hand === 'L' || af.hand === 'R');
  if (bothSides && ef.hand !== af.hand) return { ...out, type: 'crossover', stealHand: af.hand };
  if (af && af.hand === ef.hand) return { ...out, type: 'finger' };
  return out;
}

// ---------------------------------------------------------------------------
// 模式配置
// ---------------------------------------------------------------------------

const MODES = {
  endless: {
    id: 'endless', name: '无尽训练', en: 'ENDLESS', icon: 'infinity', accent: 'green', tag: '不限时 · 新手友好',
    desc: '没有倒计时，按自己的节奏慢慢打。支持全拼、双拼、五笔与九键，随时可以结束并查看成绩。', duration: 0
  },
  flow: {
    id: 'flow', name: '双手狂飙', en: 'FLOW', icon: 'zap', accent: 'cyan', tag: '速度 · 交替',
    desc: '英文单词与短句连续冲刺。左右手交替越顺，节奏倍率越高。', duration: 30
  },
  territory: {
    id: 'territory', name: '领地守卫', en: 'TERRITORY', icon: 'shield', accent: 'pink', tag: '拼音 · 协调',
    desc: '看汉字、打编码。支持全拼、8 种双拼、五笔与九键，左手守左区、右手守右区，越界立即警报。', duration: 30
  },
  numbers: {
    id: 'numbers', name: '数字脉冲', en: 'NUMBERS', icon: 'hash', accent: 'amber', tag: '数字行',
    desc: '成组输入数字，练熟 1–5 归左手、6–0 归右手的数字行分工。', duration: 30
  },
  cipher: {
    id: 'cipher', name: '暗码破译', en: 'CIPHER', icon: 'code', accent: 'violet', tag: '符号 · Shift',
    desc: '字母、数字与符号混合暗码，补齐 Shift 组合键和符号键的掌控力。', duration: 30
  },
  blind: {
    id: 'blind', name: '盲打试炼', en: 'BLINDFOLD', icon: 'eyeoff', accent: 'mint', tag: '肌肉记忆',
    desc: '收起键盘提示，只凭手指记忆输入。触屏设备会保留屏幕键盘。', duration: 30
  },
  adaptive: {
    id: 'adaptive', name: '弱点特训', en: 'ADAPTIVE', icon: 'target', accent: 'coral', tag: '刻意练习',
    desc: '根据你的错键与反应延迟，自动生成专属加练内容，专打短板。', duration: 30
  }
};

const MODE_ORDER = ['endless', 'flow', 'territory', 'numbers', 'cipher', 'blind', 'adaptive'];

const DAILY = {
  id: 'daily', name: '今日挑战', en: 'DAILY', icon: 'calendar', accent: 'lime', tag: '每日更新',
  desc: '每天一套固定题目的交替冲刺，完成后获得 1.5 倍经验。', duration: 30, xpBoost: 1.5
};

const GAME_MODES = {
  adventure: {
    id: 'adventure', name: '打字大冒险', en: 'ADVENTURE', icon: 'sword', accent: 'green', tag: '打怪 · 闯关',
    desc: '把每个词变成一次攻击！挑战 3 大世界 15 只怪物，四档难度随你选。', duration: 0
  },
  rain: {
    id: 'rain', name: '词语雨', en: 'WORD RAIN', icon: 'cloud', accent: 'sky', tag: '反应 · 英文',
    desc: '单词从天空落下，在落地前把它们全部打掉，守住三颗爱心。', duration: 0
  },
  bubble: {
    id: 'bubble', name: '泡泡爆破', en: 'BUBBLE POP', icon: 'droplet', accent: 'ocean', tag: '编码 · 连击',
    desc: '海底泡泡不断上浮，按你的输入方案敲出编码，在 45 秒内戳破更多泡泡。', duration: 45
  },
  quest: {
    id: 'quest', name: '打字闯关', en: 'TYPING QUEST', icon: 'flag', accent: 'amber', tag: '关卡 · 精准',
    desc: '8 个关卡逐级解锁，把整句英文准确敲完，按速度与准确率赢取三星。', duration: 0
  }
};

function modeMeta(id) {
  return MODES[id] || GAME_MODES[id] || (id === 'daily' ? DAILY : MODES.flow);
}

// ---------------------------------------------------------------------------
// 训练内容词库
// ---------------------------------------------------------------------------

const WORDS_EASY = [
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was', 'one', 'our', 'out', 'day',
  'get', 'has', 'him', 'his', 'how', 'man', 'new', 'now', 'old', 'see', 'two', 'way', 'who', 'boy', 'did', 'its',
  'let', 'put', 'say', 'she', 'too', 'use', 'cat', 'dog', 'sun', 'run', 'map', 'key', 'tap', 'top', 'pen', 'ink',
  'red', 'sky', 'sea', 'ice', 'box', 'cup', 'hat', 'joy', 'win', 'zip', 'owl', 'fox', 'as', 'add', 'ask', 'dad',
  'fall', 'gas', 'glad', 'half', 'hall', 'lad', 'last', 'sad', 'flag', 'flash', 'glass', 'class', 'small', 'salad', 'flask', 'shall'
];

const WORDS_MEDIUM = [
  'about', 'above', 'after', 'again', 'along', 'apple', 'basic', 'begin', 'black', 'blend', 'board', 'brain', 'bread', 'break',
  'bring', 'build', 'clear', 'click', 'cloud', 'craft', 'dance', 'dream', 'drift', 'earth', 'enjoy', 'every', 'faith', 'field',
  'flame', 'flash', 'float', 'focus', 'force', 'frame', 'fresh', 'front', 'fruit', 'giant', 'glass', 'grace', 'grain', 'great',
  'green', 'happy', 'heart', 'house', 'human', 'ideal', 'image', 'joint', 'judge', 'known', 'large', 'laser', 'laugh', 'learn',
  'light', 'limit', 'lucky', 'magic', 'major', 'march', 'match', 'metal', 'might', 'money', 'month', 'mount', 'music', 'night',
  'noble', 'north', 'ocean', 'often', 'order', 'other', 'paint', 'paper', 'peace', 'phase', 'phone', 'piano', 'piece', 'pilot',
  'place', 'plant', 'plate', 'point', 'power', 'press', 'pride', 'prime', 'print', 'prize', 'proud', 'quick', 'quiet', 'radio',
  'rapid', 'reach', 'ready', 'right', 'river', 'round', 'scale', 'scene', 'scope', 'score', 'sense', 'serve', 'seven', 'sharp',
  'shine', 'short', 'sight', 'skill', 'sleep', 'small', 'smart', 'smile', 'solid', 'sound', 'south', 'space', 'spark', 'speak',
  'speed', 'spend', 'spice', 'split', 'sport', 'staff', 'stage', 'stand', 'start', 'state', 'steam', 'steel', 'stick', 'still',
  'stone', 'store', 'storm', 'story', 'study', 'style', 'sugar', 'sunny', 'super', 'sweet', 'table', 'teach', 'thank', 'their',
  'there', 'these', 'thick', 'thing', 'think', 'third', 'those', 'three', 'throw', 'tight', 'title', 'today', 'topic', 'total',
  'touch', 'tough', 'tower', 'track', 'trade', 'train', 'treat', 'trend', 'trial', 'trick', 'trust', 'truth', 'twice', 'under',
  'union', 'unity', 'until', 'upper', 'urban', 'value', 'video', 'visit', 'vital', 'voice', 'watch', 'water', 'wheel', 'where',
  'which', 'while', 'white', 'whole', 'woman', 'world', 'worry', 'worth', 'would', 'write', 'wrong', 'young', 'youth'
];

const WORDS_LONG = [
  'absolute', 'abstract', 'activity', 'actually', 'adventure', 'algorithm', 'anything', 'approach', 'argument', 'attention',
  'audience', 'balanced', 'beautiful', 'beginning', 'behavior', 'boundary', 'brilliant', 'building', 'calendar', 'campaign',
  'capacity', 'carefully', 'category', 'challenge', 'champion', 'character', 'children', 'classic', 'comfort', 'command',
  'comment', 'compare', 'compete', 'complete', 'complex', 'concept', 'concert', 'confirm', 'connect', 'consider', 'constant',
  'contact', 'contain', 'content', 'context', 'continue', 'contract', 'control', 'convert', 'correct', 'courage', 'creative',
  'critical', 'culture', 'current', 'customer', 'database', 'decision', 'default', 'deliver', 'describe', 'design', 'detail',
  'develop', 'device', 'diagram', 'digital', 'discover', 'display', 'distance', 'document', 'dominant', 'download', 'dynamic',
  'economy', 'educate', 'element', 'emotion', 'employee', 'encourage', 'energy', 'engine', 'enhance', 'enormous', 'enterprise',
  'entrance', 'episode', 'equation', 'equipment', 'essential', 'estimate', 'evaluate', 'evidence', 'example', 'excellent',
  'exchange', 'exercise', 'expand', 'expect', 'experience', 'experiment', 'explain', 'explore', 'express', 'extend', 'external',
  'extreme', 'familiar', 'fantasy', 'favorite', 'feature', 'festival', 'fiction', 'figure', 'finance', 'finally', 'finger',
  'finish', 'flower', 'follow', 'foreign', 'forest', 'forever', 'forget', 'format', 'forward', 'freedom', 'frequent', 'friendly',
  'function', 'future', 'gallery', 'general', 'generate', 'genuine', 'gesture', 'glorious', 'gradual', 'graphic', 'gravity',
  'greater', 'grocery', 'hardware', 'harmony', 'hearing', 'heaven', 'helpful', 'history', 'holiday', 'horizon', 'hospital',
  'however', 'hundred', 'identity', 'imagine', 'impact', 'improve', 'include', 'increase', 'indicate', 'industry', 'influence',
  'inform', 'initial', 'innocent', 'inquiry', 'inside', 'insight', 'inspire', 'install', 'instance', 'instant', 'instead',
  'instruct', 'interest', 'internal', 'internet', 'interval', 'introduce', 'invent', 'invest', 'island', 'journal', 'journey',
  'judgment', 'justice', 'keyboard', 'kindness', 'kingdom', 'kitchen', 'knowledge', 'language', 'largest', 'laughter', 'launch',
  'leader', 'learning', 'leather', 'lecture', 'legend', 'leisure', 'length', 'lesson', 'letter', 'library', 'license', 'lifetime',
  'lighting', 'limited', 'liquid', 'listen', 'little', 'living', 'locate', 'location', 'logical', 'machine', 'magazine', 'magical',
  'maintain', 'majority', 'manage', 'manager', 'manner', 'manual', 'mapping', 'margin', 'market', 'marriage', 'master',
  'material', 'matter', 'maximum', 'meaning', 'measure', 'medical', 'medium', 'meeting', 'member', 'memory', 'mental', 'mention',
  'merchant', 'message', 'method', 'middle', 'military', 'million', 'mineral', 'minimum', 'minister', 'minute', 'mirror',
  'mission', 'mistake', 'mixture', 'mobile', 'modern', 'modest', 'moment', 'monitor', 'monster', 'monthly', 'morning',
  'mostly', 'motion', 'mountain', 'movement', 'multiple', 'muscle', 'museum', 'mystery', 'narrow', 'nation', 'native', 'natural',
  'nature', 'nearby', 'nearly', 'necessary', 'negative', 'neighbor', 'neither', 'nervous', 'network', 'neutral', 'newspaper',
  'normal', 'notable', 'notice', 'number', 'object', 'observe', 'obtain', 'obvious', 'occasion', 'occupy', 'ocean', 'offer',
  'office', 'officer', 'official', 'online', 'opening', 'operate', 'opinion', 'opposite', 'option', 'orange', 'ordinary',
  'organize', 'origin', 'outcome', 'outdoor', 'outline', 'output', 'outside', 'overall', 'overcome', 'oxygen', 'package',
  'painting', 'palace', 'parent', 'parking', 'partial', 'particle', 'partner', 'passage', 'passion', 'passive', 'pattern',
  'patient', 'payment', 'peaceful', 'people', 'percent', 'perfect', 'perform', 'perhaps', 'period', 'permanent', 'permit',
  'person', 'personal', 'persuade', 'picture', 'pioneer', 'plastic', 'pleasure', 'pocket', 'poetry', 'police', 'policy',
  'polish', 'popular', 'portion', 'position', 'positive', 'possible', 'posture', 'potato', 'powder', 'powerful', 'practice',
  'praise', 'precious', 'predict', 'prefer', 'prepare', 'presence', 'present', 'preserve', 'president', 'pressure', 'prevent',
  'primary', 'princess', 'principle', 'printer', 'priority', 'private', 'problem', 'proceed', 'process', 'produce', 'product',
  'profile', 'program', 'project', 'promise', 'promote', 'prompt', 'proper', 'property', 'propose', 'protect', 'provide',
  'public', 'publish', 'purpose', 'pursue', 'quality', 'quarter', 'question', 'quickly', 'quietly'
];

const PHRASES = [
  'keep your hands in their own zone',
  'left hand owns the left side',
  'speed follows accuracy',
  'type with rhythm not force',
  'every finger knows its home',
  'small steps build real speed',
  'stay calm and keep the flow',
  'practice makes the pattern clear',
  'eyes on the screen hands on the keys',
  'the quick brown fox jumps over the lazy dog',
  'pack my box with five dozen liquor jugs',
  'how vexingly quick daft zebras jump',
  'sphinx of black quartz judge my vow',
  'bright stars guide steady hands',
  'slow is smooth and smooth is fast',
  'trust your fingers and breathe'
];

// 中文词 → 拼音（只取小写字母，字母逐个按指法分区输入）
const PINYIN_SINGLE_RAW = [
  ['草', 'cao'], ['春', 'chun'], ['花', 'hua'], ['梦', 'meng'], ['光', 'guang'], ['风', 'feng'], ['雨', 'yu'], ['山', 'shan'],
  ['水', 'shui'], ['火', 'huo'], ['星', 'xing'], ['月', 'yue'], ['云', 'yun'], ['天', 'tian'], ['地', 'di'], ['人', 'ren'],
  ['心', 'xin'], ['手', 'shou'], ['眼', 'yan'], ['口', 'kou'], ['鸟', 'niao'], ['鱼', 'yu'], ['猫', 'mao'], ['狗', 'gou'],
  ['树', 'shu'], ['叶', 'ye'], ['果', 'guo'], ['茶', 'cha'], ['书', 'shu'], ['字', 'zi'], ['诗', 'shi'], ['歌', 'ge'],
  ['舞', 'wu'], ['剑', 'jian'], ['琴', 'qin'], ['棋', 'qi'], ['画', 'hua'], ['灯', 'deng'], ['门', 'men'], ['窗', 'chuang'],
  ['桥', 'qiao'], ['海', 'hai'], ['河', 'he'], ['湖', 'hu'], ['泉', 'quan'], ['雪', 'xue'], ['雷', 'lei'], ['电', 'dian'],
  ['虹', 'hong'], ['雾', 'wu'], ['冰', 'bing'], ['玉', 'yu'], ['金', 'jin'], ['银', 'yin'], ['铁', 'tie'], ['木', 'mu'],
  ['土', 'tu'], ['石', 'shi'], ['沙', 'sha'], ['烟', 'yan'], ['林', 'lin'], ['森', 'sen'], ['岩', 'yan'], ['谷', 'gu'],
  ['峰', 'feng'], ['岛', 'dao'], ['船', 'chuan'], ['帆', 'fan'], ['舟', 'zhou'], ['岸', 'an'], ['潮', 'chao'], ['浪', 'lang'],
  ['波', 'bo'], ['溪', 'xi'], ['潭', 'tan'], ['崖', 'ya'], ['原', 'yuan'], ['野', 'ye'], ['禾', 'he'], ['苗', 'miao'],
  ['麦', 'mai'], ['豆', 'dou'], ['瓜', 'gua'], ['桃', 'tao'], ['梨', 'li'], ['橙', 'cheng'], ['荷', 'he'], ['莲', 'lian'],
  ['菊', 'ju'], ['梅', 'mei'], ['兰', 'lan'], ['竹', 'zhu'], ['松', 'song'], ['枫', 'feng'], ['柳', 'liu'], ['燕', 'yan'],
  ['鹤', 'he'], ['鹰', 'ying'], ['雀', 'que'], ['蝶', 'die'], ['蜂', 'feng'], ['蛙', 'wa'], ['鲸', 'jing'], ['鹿', 'lu'],
  ['马', 'ma'], ['牛', 'niu'], ['羊', 'yang'], ['虎', 'hu'], ['龙', 'long'], ['兔', 'tu'], ['猴', 'hou'], ['鸡', 'ji'],
  ['鸭', 'ya'], ['鹅', 'e']
];

const PINYIN_DOUBLE_RAW = [
  ['打字', 'da zi'], ['键盘', 'jian pan'], ['速度', 'su du'], ['准确', 'zhun que'], ['协调', 'xie tiao'], ['左右', 'zuo you'],
  ['双手', 'shuang shou'], ['练习', 'lian xi'], ['专注', 'zhuan zhu'], ['节奏', 'jie zou'], ['盲打', 'mang da'], ['指尖', 'zhi jian'],
  ['春风', 'chun feng'], ['夏雨', 'xia yu'], ['秋月', 'qiu yue'], ['冬雪', 'dong xue'], ['青山', 'qing shan'], ['碧水', 'bi shui'],
  ['明月', 'ming yue'], ['清风', 'qing feng'], ['白云', 'bai yun'], ['星河', 'xing he'], ['大海', 'da hai'], ['长河', 'chang he'],
  ['飞鸟', 'fei niao'], ['游鱼', 'you yu'], ['花开', 'hua kai'], ['落叶', 'luo ye'], ['晨光', 'chen guang'], ['晚霞', 'wan xia'],
  ['灯火', 'deng huo'], ['书香', 'shu xiang'], ['琴声', 'qin sheng'], ['画笔', 'hua bi'], ['远方', 'yuan fang'], ['归途', 'gui tu'],
  ['静夜', 'jing ye'], ['心跳', 'xin tiao'], ['呼吸', 'hu xi'], ['灵感', 'ling gan'], ['创造', 'chuang zao'], ['坚持', 'jian chi'],
  ['进步', 'jin bu'], ['成长', 'cheng zhang'], ['勇气', 'yong qi'], ['平静', 'ping jing'], ['自由', 'zi you'], ['热爱', 're ai'],
  ['时间', 'shi jian'], ['空间', 'kong jian'], ['梦想', 'meng xiang'], ['希望', 'xi wang'], ['未来', 'wei lai']
];

const PINYIN_IDIOM_RAW = [
  ['左右开弓', 'zuo you kai gong'], ['行云流水', 'xing yun liu shui'], ['心手相应', 'xin shou xiang ying'], ['熟能生巧', 'shu neng sheng qiao'],
  ['全神贯注', 'quan shen guan zhu'], ['一气呵成', 'yi qi he cheng'], ['得心应手', 'de xin ying shou'], ['游刃有余', 'you ren you yu']
];

const asPinyin = (rows) => rows.map(([hanzi, pinyin]) => ({ hanzi, pinyin }));
const PINYIN_SINGLE = asPinyin(PINYIN_SINGLE_RAW);
const PINYIN_DOUBLE = asPinyin(PINYIN_DOUBLE_RAW);
const PINYIN_IDIOMS = asPinyin(PINYIN_IDIOM_RAW);

// 输入方案数据（schemes.js 需先于 core.js 加载；Node 环境下自动 require）
function getSchemes() {
  if (typeof window !== 'undefined' && window.KeyFlowSchemes) return window.KeyFlowSchemes;
  if (typeof globalThis !== 'undefined' && globalThis.KeyFlowSchemes) return globalThis.KeyFlowSchemes;
  if (typeof require === 'function') {
    try { return require('./schemes.js'); } catch (err) { return null; }
  }
  return null;
}

// 暗码字符池
const CIPHER_SYMBOLS = '!@#$%^&*()-_=+[]{};:\'\",.<>/?'.split('');
const CIPHER_LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
const CIPHER_DIGITS = '0123456789'.split('');

// ---------------------------------------------------------------------------
// 随机数与内容生成器
// ---------------------------------------------------------------------------

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];

function* genFlow(rng) {
  let count = 0;
  for (;;) {
    count++;
    if (count <= 5) {
      yield { text: pick(rng, WORDS_EASY), label: null };
      continue;
    }
    if (count % 7 === 0) {
      const words = pick(rng, PHRASES).split(' ');
      for (const w of words) yield { text: w, label: null };
      continue;
    }
    const r = rng();
    const word = r < 0.4 ? pick(rng, WORDS_MEDIUM) : r < 0.68 ? pick(rng, WORDS_EASY) : r < 0.86 ? pick(rng, WORDS_LONG) : pick(rng, WORDS_MEDIUM);
    yield { text: word, label: null };
  }
}

function* genTerritory(rng, schemeId = 'quanpin') {
  const S = getSchemes();
  let i = 0;
  for (;;) {
    i++;
    let item;
    const r = rng();
    if (i <= 4) item = pick(rng, PINYIN_SINGLE);
    else if (i % 9 === 0) item = pick(rng, PINYIN_IDIOMS);
    else if (r < 0.55) item = pick(rng, PINYIN_DOUBLE);
    else item = pick(rng, PINYIN_SINGLE);
    const syls = item.pinyin.split(' ');
    const enc = S ? S.encodeWord(item, schemeId) : { groups: syls, layout: '26', scheme: 'quanpin' };
    const groups = enc.groups && enc.groups.length ? enc.groups : syls;
    const family = S ? S.schemeMeta(schemeId).family : 'pinyin';
    for (let idx = 0; idx < groups.length; idx++) {
      const isLast = idx === groups.length - 1;
      const hint = family === 'wubi' ? item.pinyin : (syls[idx] || item.pinyin);
      yield {
        text: groups[idx], label: item.hanzi, popup: isLast ? item.hanzi : null, pinyin: item.pinyin,
        hint, part: idx, partCount: groups.length, scheme: schemeId, layout: enc.layout || '26'
      };
    }
  }
}

/** 打字闯关：把整句英文拆成单词 token，最后一个词不带尾随空格 */
function* genQuest(rng, text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    yield { text: words[i], label: null, last: i === words.length - 1 };
  }
}

function* genNumbers(rng) {
  for (;;) {
    const len = 2 + Math.floor(rng() * 4); // 2–5 位一组
    let s = '';
    for (let i = 0; i < len; i++) s += CIPHER_DIGITS[Math.floor(rng() * 10)];
    yield { text: s, label: null };
  }
}

function* genCipher(rng) {
  for (;;) {
    const len = 3 + Math.floor(rng() * 3); // 3–5 位一组
    let s = '';
    for (let i = 0; i < len; i++) {
      const r = rng();
      if (r < 0.34) s += pick(rng, CIPHER_LETTERS);
      else if (r < 0.52) s += pick(rng, CIPHER_LETTERS).toUpperCase();
      else if (r < 0.7) s += pick(rng, CIPHER_DIGITS);
      else s += pick(rng, CIPHER_SYMBOLS);
    }
    if (/^[a-zA-Z]+$/.test(s)) s = s.slice(0, -1) + pick(rng, CIPHER_SYMBOLS); // 避免整组纯字母
    yield { text: s, label: null };
  }
}

function* genBlind(rng) {
  for (;;) {
    const r = rng();
    const word = r < 0.45 ? pick(rng, WORDS_EASY) : r < 0.9 ? pick(rng, WORDS_MEDIUM) : pick(rng, WORDS_LONG);
    yield { text: word, label: null };
  }
}

// 与自己相反的“手”的常用字母池（用于交替型弱点组合）
const OPPOSITE_POOL = {
  L: ['y', 'u', 'i', 'o', 'p', 'h', 'j', 'k', 'l', 'n', 'm', 'a', 'e', 'i', 'o', 'u'],
  R: ['q', 'w', 'e', 'r', 't', 'a', 's', 'd', 'f', 'g', 'z', 'x', 'c', 'v', 'b', 'a', 'e', 'i', 'o', 'u']
};
// OPPOSITE_POOL[hand] 存放“与 hand 相反那只手”的常用字母
const DEFAULT_ADAPTIVE_KEYS = ['f', 'j', 'd', 'k', 's', 'l'];

/** 从弱点列表得到用于特训的字母键；没有数据时用主行交替热身键 */
function adaptivePool(weakKeys = []) {
  const pool = weakKeys
    .map((item) => (typeof item === 'string' ? item : item && item.key))
    .filter((k) => typeof k === 'string' && /^[a-z]$/.test(k));
  const out = [...new Set(pool)];
  // 弱点键不足 6 个时用主行热身键补足，避免特训内容过于单一
  for (const k of DEFAULT_ADAPTIVE_KEYS) {
    if (out.length >= 6) break;
    if (!out.includes(k)) out.push(k);
  }
  return out;
}

function* genAdaptive(rng, weakKeys = []) {
  const pool = adaptivePool(weakKeys);
  const candidates = [...WORDS_EASY, ...WORDS_MEDIUM].filter(
    (w) => w.length >= 3 && w.length <= 7 && pool.some((k) => w.includes(k))
  );
  let i = 0;
  for (;;) {
    i++;
    if (candidates.length && i % 3 === 0) {
      yield { text: pick(rng, candidates), label: null };
      continue;
    }
    const k = pick(rng, pool);
    const partnerHand = handOf(k) === 'R' ? 'L' : 'R';
    const other = pick(rng, OPPOSITE_POOL[partnerHand]);
    const pat = pick(rng, [
      [k, other], [other, k], [k, other, k], [other, k, other],
      [k, other, k, other], [k, other, other, k], [other, k, k, other]
    ]);
    yield { text: pat.join(''), label: null };
  }
}

/** 创建一个训练流生成器；返回 { tokens: 迭代器, keys: 特训键列表 } */
function createGenerator(modeId, { rng = Math.random, weakKeys = [], scheme = 'quanpin', text = '' } = {}) {
  switch (modeId) {
    case 'flow':
    case 'daily':
      return { tokens: genFlow(rng), keys: [] };
    case 'territory':
    case 'endless':
      return { tokens: genTerritory(rng, scheme), keys: [], scheme };
    case 'numbers':
      return { tokens: genNumbers(rng), keys: [] };
    case 'cipher':
      return { tokens: genCipher(rng), keys: [] };
    case 'blind':
      return { tokens: genBlind(rng), keys: [] };
    case 'adaptive':
      return { tokens: genAdaptive(rng, weakKeys), keys: adaptivePool(weakKeys) };
    case 'quest':
      return { tokens: genQuest(rng, text), keys: [] };
    default:
      throw new Error('未知训练模式: ' + modeId);
  }
}

// ---------------------------------------------------------------------------
// 冒险模式与小游戏配置
// ---------------------------------------------------------------------------

// 四档难度：怪物速度以 WPM 为参考（5 秒一个词 = 12 WPM）
const DIFFICULTIES = {
  beginner: { id: 'beginner', name: '初学者', en: 'ROOKIE', wpm: 12, hpMul: 0.85, dmgMul: 0.8, desc: '怪物约 12 WPM，5 秒才打一个词，适合刚上手。' },
  normal: { id: 'normal', name: '普通', en: 'NORMAL', wpm: 19, hpMul: 1.0, dmgMul: 1.0, desc: '怪物约 19 WPM，节奏稳定就能赢。' },
  hard: { id: 'hard', name: '困难', en: 'HARD', wpm: 30, hpMul: 1.05, dmgMul: 1.0, desc: '怪物约 30 WPM，需要熟练指法与盲打。' },
  extreme: { id: 'extreme', name: '极限', en: 'EXTREME', wpm: 67, hpMul: 1.0, dmgMul: 1.0, desc: '按快手的打字速度校准，怪物约 67 WPM 起。' }
};
const DIFFICULTY_ORDER = ['beginner', 'normal', 'hard', 'extreme'];

// 极限难度会结合玩家历史最佳速度动态校准（至少 67 WPM）
function extremeWpm(bestWpm = 0) {
  const b = Number(bestWpm) || 0;
  return Math.max(DIFFICULTIES.extreme.wpm, Math.round(b * 1.05));
}

function difficultyWpm(id, bestWpm = 0) {
  if (id === 'extreme') return extremeWpm(bestWpm);
  const d = DIFFICULTIES[id] || DIFFICULTIES.normal;
  return d.wpm;
}

const WORLDS = {
  forest: {
    id: 'forest', name: '翠绿森林', en: 'FOREST', tag: '青草 · 蘑菇 · 小动物', accent: 'green',
    desc: '阳光穿过树叶，森林里的小怪物正在等你落键。', hpMul: 1.0, dmgAdd: 0,
    stages: [
      { id: 1, name: '苔藓史莱姆', kind: 'slime', color: '#6ee7a8', hp: 50, dmg: 5, taunt: '咕噜咕噜～别踩我呀！' },
      { id: 2, name: '蘑菇小妖', kind: 'mushroom', color: '#fb7185', hp: 65, dmg: 6, taunt: '我的伞盖可是很硬的！' },
      { id: 3, name: '藤蔓怪', kind: 'vine', color: '#4ade80', hp: 85, dmg: 7, taunt: '看我用藤蔓缠住你的手指！' },
      { id: 4, name: '野猪先锋', kind: 'boar', color: '#d97706', hp: 110, dmg: 8, taunt: '哼哼！我要冲过来啦！' },
      { id: 5, name: '森林熊王', kind: 'bear', color: '#b45309', hp: 140, dmg: 9, taunt: '这片森林，由我来守护！', boss: true }
    ]
  },
  ocean: {
    id: 'ocean', name: '蔚蓝海洋', en: 'OCEAN', tag: '海浪 · 珊瑚 · 海洋生物', accent: 'ocean',
    desc: '浪花拍打礁石，深海里的怪物随着泡泡一起浮上来。', hpMul: 1.08, dmgAdd: 1,
    stages: [
      { id: 1, name: '小螃蟹', kind: 'crab', color: '#fb7185', hp: 50, dmg: 5, taunt: '横着走也能赢你！' },
      { id: 2, name: '水母精灵', kind: 'jellyfish', color: '#c084fc', hp: 65, dmg: 6, taunt: '一闪一闪，小心我的触须～' },
      { id: 3, name: '章鱼怪', kind: 'octopus', color: '#f472b6', hp: 85, dmg: 7, taunt: '八只手可不怕你！' },
      { id: 4, name: '鲨鱼先锋', kind: 'shark', color: '#38bdf8', hp: 110, dmg: 8, taunt: '这片海域我说了算！' },
      { id: 5, name: '深海鲸王', kind: 'whale', color: '#2563eb', hp: 140, dmg: 9, taunt: '让海浪吞没你的节奏！', boss: true }
    ]
  },
  sky: {
    id: 'sky', name: '云端天空', en: 'SKY', tag: '彩虹 · 飞鸟 · 巨龙', accent: 'sky',
    desc: '穿过云层与彩虹，在云端之巅迎战最后的巨龙。', hpMul: 1.15, dmgAdd: 1,
    stages: [
      { id: 1, name: '云朵精灵', kind: 'cloud', color: '#93c5fd', hp: 50, dmg: 5, taunt: '软绵绵的云也会生气哦！' },
      { id: 2, name: '旋风小鸟', kind: 'bird', color: '#fbbf24', hp: 65, dmg: 6, taunt: '叽叽！我飞得比你的手指快！' },
      { id: 3, name: '雷电精灵', kind: 'thunder', color: '#facc15', hp: 85, dmg: 7, taunt: '小心被电到哦～' },
      { id: 4, name: '风暴飞龙', kind: 'dragon', color: '#a78bfa', hp: 110, dmg: 8, taunt: '风暴要来了，准备好了吗？' },
      { id: 5, name: '云端巨龙', kind: 'dragon', color: '#f97316', hp: 140, dmg: 9, taunt: '云端之巅，只有最快的指尖才能通过！', boss: true }
    ]
  }
};
const WORLD_ORDER = ['forest', 'ocean', 'sky'];

// 计算某关怪物属性
function battleEnemyStats(worldId, stageId, difficultyId = 'normal', bestWpm = 0) {
  const world = WORLDS[worldId] || WORLDS.forest;
  const stage = world.stages.find((s) => s.id === Number(stageId)) || world.stages[0];
  const diff = DIFFICULTIES[difficultyId] || DIFFICULTIES.normal;
  const wpm = difficultyWpm(diff.id, bestWpm);
  const hp = Math.round(stage.hp * world.hpMul * diff.hpMul);
  const dmg = Math.round((stage.dmg + world.dmgAdd) * diff.dmgMul);
  const intervalMs = Math.round(60000 / wpm);
  return { world, stage, diff, wpm, hp, dmg, intervalMs };
}

// 玩家完成一个词造成的伤害
function playerAttackDamage(codeLen, combo = 0) {
  return Math.round(12 + Math.max(1, codeLen) * 1.5 + Math.min(12, Math.max(0, combo) * 0.6));
}

const PLAYER_MAX_HP = 120;
const SELF_DAMAGE = 2;

// 打字闯关 8 个关卡
const QUEST_LEVELS = [
  { id: 1, name: '晨间热身', text: 'keep your hands on the home row', time: 30, scene: 'meadow' },
  { id: 2, name: '稳中求快', text: 'speed follows accuracy', time: 28, scene: 'beach' },
  { id: 3, name: '经典全字母', text: 'the quick brown fox jumps over the lazy dog', time: 34, scene: 'forest' },
  { id: 4, name: '酒壶装箱', text: 'pack my box with five dozen liquor jugs', time: 32, scene: 'sky' },
  { id: 5, name: '日积月累', text: 'small steps build real speed every day', time: 32, scene: 'meadow' },
  { id: 6, name: '星夜引路', text: 'bright stars guide steady hands tonight', time: 30, scene: 'forest' },
  { id: 7, name: '黑石英誓言', text: 'sphinx of black quartz judge my vow', time: 30, scene: 'beach' },
  { id: 8, name: '呼吸与节奏', text: 'trust your fingers and breathe slowly', time: 28, scene: 'sky' }
];

// ---------------------------------------------------------------------------
// 计分、经验与等级
// ---------------------------------------------------------------------------

function summarizeRun(run) {
  const elapsedMs = Math.max(run.elapsedMs || 0, 1000);
  const elapsedMin = elapsedMs / 60000;
  const wpm = run.correct > 0 ? (run.correct / 5) / elapsedMin : 0;
  const attempts = run.correct + run.errors;
  const accuracy = attempts > 0 ? (run.correct / attempts) * 100 : 100;
  let xp = run.correct * 1 + (run.maxCombo || 0) * 0.4 + (run.altMax || 0) * 1.5 - (run.crossovers || 0) * 4;
  xp *= 0.55 + 0.45 * (accuracy / 100);
  if (run.xpBoost) xp *= run.xpBoost;
  xp = Math.max(5, Math.round(xp));
  return {
    wpm: Math.round(wpm * 10) / 10,
    accuracy: Math.round(accuracy * 10) / 10,
    xp
  };
}

/** 升到第 level 级所需的累计经验（level 从 1 开始） */
function xpForLevel(level) {
  if (level <= 1) return 0;
  let total = 0;
  for (let l = 2; l <= level; l++) total += 150 + (l - 2) * 80;
  return total;
}

const LEVEL_TITLES = [
  [1, '初触键盘'], [3, '节奏学徒'], [5, '指尖行者'], [8, '盲打骑士'],
  [12, '键流大师'], [17, '双手宗师'], [25, '键界传说']
];

function levelInfo(xp) {
  xp = Math.max(0, Math.floor(xp || 0));
  let level = 1;
  while (level < 99 && xp >= xpForLevel(level + 1)) level++;
  const cur = xpForLevel(level);
  const next = xpForLevel(level + 1);
  let title = LEVEL_TITLES[0][1];
  for (const [lv, t] of LEVEL_TITLES) if (level >= lv) title = t;
  return {
    level, title, cur, next,
    into: xp - cur,
    need: next - cur,
    progress: Math.min(1, Math.max(0, (xp - cur) / (next - cur)))
  };
}

// ---------------------------------------------------------------------------
// 日期与每日目标
// ---------------------------------------------------------------------------

function dateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function prevDateKey(d = new Date()) {
  const p = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  p.setDate(p.getDate() - 1);
  return dateKey(p);
}

function dailySeed(d = new Date()) {
  return hashString('keyflow-' + dateKey(d));
}

const DAILY_GOAL = 300;

/** 连续完成每日目标的天数（今天未完成时从昨天往前数） */
function calcStreak(daily = {}, today = dateKey(), goal = DAILY_GOAL) {
  const d = new Date(today + 'T00:00:00');
  if (!((daily[today] || 0) >= goal)) d.setDate(d.getDate() - 1);
  let count = 0;
  for (;;) {
    const k = dateKey(d);
    if ((daily[k] || 0) >= goal) { count++; d.setDate(d.getDate() - 1); }
    else break;
  }
  return count;
}

// ---------------------------------------------------------------------------
// 弱点分析
// ---------------------------------------------------------------------------

/** 根据每键统计给出最需要加练的字母键（错误率为主，反应延迟为辅） */
function weakKeysFromStats(perKey = {}, limit = 5) {
  const list = [];
  for (let i = 0; i < 26; i++) {
    const k = String.fromCharCode(97 + i);
    const s = perKey[k];
    if (!s || s.attempts < 3) continue;
    const errRate = s.errors / s.attempts;
    const ok = Math.max(1, s.attempts - s.errors);
    const avgMs = s.ms > 0 ? s.ms / ok : 0;
    const score = errRate * 100 + Math.max(0, avgMs - 220) / 8;
    if (score <= 0) continue;
    list.push({ key: k, attempts: s.attempts, errors: s.errors, accuracy: 1 - errRate, avgMs, score });
  }
  list.sort((a, b) => b.score - a.score || b.errors - a.errors);
  return list.slice(0, limit);
}

/** 单键掌握度 0–100（越高越好），用于键位热力图 */
function keyMastery(stat) {
  if (!stat || stat.attempts < 2) return null;
  const errRate = stat.errors / stat.attempts;
  const ok = Math.max(1, stat.attempts - stat.errors);
  const avgMs = stat.ms > 0 ? stat.ms / ok : 300;
  const accScore = (1 - errRate) * 100;
  const speedPenalty = Math.max(0, avgMs - 260) / 10;
  return Math.max(5, Math.min(100, accScore - speedPenalty));
}

// ---------------------------------------------------------------------------
// 成就
// ---------------------------------------------------------------------------

const ACHIEVEMENTS = [
  { id: 'first', name: '初次落键', desc: '完成第一次训练', icon: 'spark', check: (c) => c.total.runs >= 1 },
  { id: 'combo100', name: '百连击', desc: '单局最高连击达到 100', icon: 'zap', check: (c) => !!c.run && c.run.maxCombo >= 100 },
  { id: 'speed60', name: '疾风之手', desc: '准确率 ≥ 90% 时，单局速度突破 60 WPM', icon: 'gauge', check: (c) => !!c.run && c.run.accuracy >= 90 && c.run.wpm >= 60 },
  { id: 'speed90', name: '键流宗师', desc: '准确率 ≥ 90% 时，单局速度突破 90 WPM', icon: 'crown', check: (c) => !!c.run && c.run.accuracy >= 90 && c.run.wpm >= 90 },
  { id: 'clean', name: '零越界', desc: '单局完成 ≥ 60 键，越界 0 次且准确率 ≥ 95%', icon: 'shield', check: (c) => !!c.run && c.run.correct >= 60 && c.run.crossovers === 0 && c.run.accuracy >= 95 },
  {
    id: 'balance', name: '左右均衡', desc: '单局双手击键 ≥ 80 次，左右手各占 45%–55%', icon: 'scale',
    check: (c) => {
      if (!c.run) return false;
      const l = c.run.hands.L, r = c.run.hands.R;
      const total = l + r;
      if (total < 80) return false;
      const share = l / total;
      return share >= 0.45 && share <= 0.55;
    }
  },
  { id: 'territory', name: '领地守卫者', desc: '领地守卫模式：准确率 ≥ 95% 且 0 次越界（≥ 40 键）', icon: 'flag', check: (c) => !!c.run && c.run.mode === 'territory' && c.run.correct >= 40 && c.run.crossovers === 0 && c.run.accuracy >= 95 },
  { id: 'numbers', name: '数字脉冲', desc: '数字脉冲模式：准确率 ≥ 95%（≥ 40 键）', icon: 'hash', check: (c) => !!c.run && c.run.mode === 'numbers' && c.run.correct >= 40 && c.run.accuracy >= 95 },
  { id: 'cipher', name: '暗码破译者', desc: '暗码破译模式：准确率 ≥ 90%（≥ 30 键）', icon: 'code', check: (c) => !!c.run && c.run.mode === 'cipher' && c.run.correct >= 30 && c.run.accuracy >= 90 },
  { id: 'blind', name: '闭眼也稳', desc: '盲打试炼模式：准确率 ≥ 95%（≥ 40 键）', icon: 'eyeoff', check: (c) => !!c.run && c.run.mode === 'blind' && c.run.correct >= 40 && c.run.accuracy >= 95 },
  { id: 'streak3', name: '三日不断', desc: '连续 3 天完成每日目标', icon: 'calendar', check: (c) => c.streak >= 3 },
  { id: 'daily', name: '今日挑战', desc: '完成一次今日挑战', icon: 'star', check: (c) => !!c.run && c.run.mode === 'daily' },
  { id: 'adv_first', name: '初次冒险', desc: '在打字大冒险中击败第一只怪物', icon: 'sword', check: (c) => !!c.run && c.run.mode === 'adventure' && c.run.result === 'win' },
  { id: 'adv_forest', name: '森林守护者', desc: '通关翠绿森林全部 5 关', icon: 'leaf', check: (c) => !!c.adventure && (c.adventure.progress.forest || 0) >= 5 },
  { id: 'adv_ocean', name: '海洋征服者', desc: '通关蔚蓝海洋全部 5 关', icon: 'wave', check: (c) => !!c.adventure && (c.adventure.progress.ocean || 0) >= 5 },
  { id: 'adv_sky', name: '天空制霸者', desc: '通关云端天空全部 5 关', icon: 'cloud', check: (c) => !!c.adventure && (c.adventure.progress.sky || 0) >= 5 },
  { id: 'adv_extreme', name: '极限挑战者', desc: '在极限难度下赢得一场战斗', icon: 'flame', check: (c) => !!c.run && c.run.mode === 'adventure' && c.run.result === 'win' && c.run.difficulty === 'extreme' },
  { id: 'rain_300', name: '词语雨达人', desc: '词语雨单局得分达到 300', icon: 'cloud', check: (c) => !!c.run && c.run.mode === 'rain' && (c.run.score || 0) >= 300 },
  { id: 'bubble_200', name: '泡泡爆破手', desc: '泡泡爆破单局得分达到 200', icon: 'droplet', check: (c) => !!c.run && c.run.mode === 'bubble' && (c.run.score || 0) >= 200 },
  { id: 'quest_all', name: '闯关英雄', desc: '通关打字闯关全部 8 关', icon: 'flag', check: (c) => !!c.arcade && c.arcade.quest && (c.arcade.quest.cleared || 0) >= 8 },
  { id: 'scheme_master', name: '多面键手', desc: '使用双拼、五笔或九键完成一局领地守卫', icon: 'keyboard', check: (c) => !!c.run && c.run.mode === 'territory' && ['xiaohe', 'sogou', 'mspy', 'ziran', 'abc', 'pyjj', 'ziguang', 'st', 'wubi', '9key'].includes(c.run.scheme) },
  { id: 'endless_100', name: '慢即是快', desc: '在无尽训练中完成 100 次正确击键', icon: 'infinity', check: (c) => !!c.run && c.run.mode === 'endless' && c.run.correct >= 100 }
];

// 同时支持浏览器全局脚本与 Node require（便于直接双击打开与运行测试）
const KeyFlowCore = { KEY_ROWS, SHIFT_MAP, SHIFTED, FINGERS, HAND_NAMES, KEY_INFO, baseKey, fingerOf, handOf, isShiftChar, shiftKeyFor, keyDisplay, classifyError, MODES, MODE_ORDER, DAILY, GAME_MODES, modeMeta, WORDS_EASY, WORDS_MEDIUM, WORDS_LONG, PHRASES, PINYIN_SINGLE, PINYIN_DOUBLE, PINYIN_IDIOMS, CIPHER_SYMBOLS, DIFFICULTIES, DIFFICULTY_ORDER, WORLDS, WORLD_ORDER, QUEST_LEVELS, PLAYER_MAX_HP, SELF_DAMAGE, extremeWpm, difficultyWpm, battleEnemyStats, playerAttackDamage, mulberry32, hashString, adaptivePool, createGenerator, summarizeRun, xpForLevel, levelInfo, dateKey, prevDateKey, dailySeed, DAILY_GOAL, calcStreak, weakKeysFromStats, keyMastery, ACHIEVEMENTS };
if (typeof module !== 'undefined' && module.exports) module.exports = KeyFlowCore;
if (typeof window !== 'undefined') window.KeyFlowCore = KeyFlowCore;
