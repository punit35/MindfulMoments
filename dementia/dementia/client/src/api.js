const TOKEN_KEY = 'mindful_moments_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`/api${path}`, {
    ...options,
    headers
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const COGNITIVE_DOMAINS = [
  { key: 'memory', label: 'Memory', desc: 'Recall accuracy & memory game performance' },
  { key: 'attention', label: 'Attention', desc: 'Correct responses, missed targets & response time' },
  { key: 'recognition', label: 'Recognition', desc: 'Object and image recognition performance' },
  { key: 'problem_solving', label: 'Problem Solving', desc: 'Puzzle accuracy and completion' },
  { key: 'language', label: 'Language', desc: 'Word recognition and language activities' },
  { key: 'processing_speed', label: 'Processing Speed', desc: 'Time taken to complete tasks' }
];

export const GAMES_CATALOG = [
  {
    key: 'memory_match',
    title: 'Memory Match',
    domain: 'memory',
    domainLabel: 'Memory',
    defaultDuration: 10,
    shortInstructions: 'Turn over two calm cards at a time to find matching pairs.'
  },
  {
    key: 'focus_finder',
    title: 'Focus Finder',
    domain: 'attention',
    domainLabel: 'Attention',
    defaultDuration: 5,
    shortInstructions: 'Tap only the target symbol gently shown at the top of the screen.'
  },
  {
    key: 'pattern_recognition',
    title: 'Pattern Recognition',
    domain: 'problem_solving',
    domainLabel: 'Problem Solving',
    defaultDuration: 5,
    shortInstructions: 'Look at the sequence of shapes and choose the one that completes the pattern.'
  },
  {
    key: 'picture_recognition',
    title: 'Picture Recognition',
    domain: 'recognition',
    domainLabel: 'Recognition',
    defaultDuration: 5,
    shortInstructions: 'Look at the everyday picture and pick its matching name.'
  },
  {
    key: 'word_match',
    title: 'Word Match',
    domain: 'language',
    domainLabel: 'Language',
    defaultDuration: 6,
    shortInstructions: 'Match each warm everyday word with its friendly clue or pair.'
  },
  {
    key: 'recall_challenge',
    title: 'Recall Challenge',
    domain: 'memory',
    domainLabel: 'Memory & Processing',
    defaultDuration: 8,
    shortInstructions: 'Remember 3 gentle items shown briefly, then tap them when asked.'
  }
];

export const ALL_LANGUAGES = [
  'English',
  'Kannada',
  'Hindi',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Bengali',
  'Marathi',
  'Gujarati',
  'Punjabi',
  'Odia',
  'Assamese'
];

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
}
