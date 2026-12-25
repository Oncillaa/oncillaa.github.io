export const LIMIT = Object.freeze({ bytes: 2 * 1024 * 1024, notes: 200, title: 160, body: 60_000, tags: 16, tag: 40, blocks: 1600, tokens: 10_000 });
export const FORMAT = 'noteweave.v1';
export const STORAGE_KEY = 'noteweave-vault-v1';
const enc = new TextEncoder();
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const time = value => Number.isSafeInteger(value) && value >= 0 && value <= 8_640_000_000_000_000;
export class VaultError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const reject = code => { throw new VaultError(code); };
export function canonicalTags(list) {
  const clean = new Set(), output = [];
  if (!Array.isArray(list)) reject('tag-invalid');
  for (const raw of list) {
    if (typeof raw !== 'string') reject('tag-invalid');
    const tag = raw.trim();
    if (!tag) continue;
    if (tag.length > LIMIT.tag || /[,\r\n\u0000-\u001f]/.test(tag)) reject('tag-invalid');
    const key = tag.toLowerCase();
    if (!clean.has(key)) { clean.add(key); output.push(tag); }
    if (output.length > LIMIT.tags) reject('tag-limit');
  }
  return output;
}
export function normalizeVault(raw) {
  if (!raw || typeof raw !== 'object' || raw.format !== FORMAT || !Array.isArray(raw.notes)) reject('format-invalid');
  if (raw.notes.length > LIMIT.notes) reject('note-limit');
  const ids = new Set();
  const notes = raw.notes.map(item => {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !ID.test(item.id)) reject('note-invalid');
    if (ids.has(item.id)) reject('duplicate-id');
    ids.add(item.id);
    if (typeof item.title !== 'string' || typeof item.markdown !== 'string' || !time(item.created) || !time(item.updated) || item.updated < item.created) reject('note-invalid');
    if (item.title.length > LIMIT.title || /[\r\n\u0000]/.test(item.title)) reject('title-limit');
    if (item.markdown.length > LIMIT.body) reject('body-limit');
    return {
      id: item.id, title: item.title, markdown: item.markdown, tags: canonicalTags(item.tags),
      created: item.created, updated: item.updated,
    };
  });
  const result = { format: FORMAT, notes };
  if (enc.encode(JSON.stringify(result)).length > LIMIT.bytes) reject('vault-limit');
  return result;
}
export function parseVault(text) {
  if (typeof text !== 'string' || text.length > LIMIT.bytes || enc.encode(text).length > LIMIT.bytes) reject('vault-limit');
  let value;
  try { value = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { reject('json-invalid'); }
  return normalizeVault(value);
}
export function serializeVault(vault) {
  // Compact JSON stays within the same byte ceiling that import enforces.
  return JSON.stringify(normalizeVault(vault));
}
export function makeNote(id, now = Date.now()) {
  return { id, title: '', tags: [], markdown: '', created: now, updated: now };
}
export function mergeVaults(current, incoming, freshId) {
  const notes = normalizeVault(current).notes;
  const before = new Map(notes.map(n => [n.id, n]));
  const summary = { added: 0, skipped: 0, conflicts: 0 };
  const incomingNotes = normalizeVault(incoming).notes;
  const reserved = new Set([...before.keys(), ...incomingNotes.map(n => n.id)]);
  for (const note of incomingNotes) {
    const found = before.get(note.id);
    if (found && JSON.stringify(found) === JSON.stringify(note)) {
      summary.skipped++;
      continue;
    }
    const candidate = { ...note, tags: [...note.tags] };
    if (found) {
      candidate.id = freshId(new Set(reserved));
      if (typeof candidate.id !== 'string' || !ID.test(candidate.id) || reserved.has(candidate.id)) reject('duplicate-id');
      reserved.add(candidate.id);
      summary.conflicts++;
    }
    summary.added++;
    before.set(candidate.id, candidate);
    notes.push(candidate);
  }
  return { vault: normalizeVault({ format: FORMAT, notes }), ...summary };
}
export function matchingNotes(notes, { query = '', tag = '', ordering = 'updated' } = {}) {
  const q = query.trim().toLowerCase(), f = tag.toLowerCase();
  const found = notes.filter(n => (
    (!f || n.tags.some(t => t.toLowerCase() === f))
    && (!q || [n.title, n.markdown, ...n.tags].some(s => s.toLowerCase().includes(q)))
  ));
  const byTime = (a, b) => b.updated - a.updated || a.id.localeCompare(b.id);
  return found.sort(ordering === 'title' ? (a, b) => a.title.localeCompare(b.title) || byTime(a, b) : byTime);
}
export function tagCounts(notes) {
  const result = new Map();
  for (const note of notes) for (const tag of note.tags) {
    const key = tag.toLowerCase();
    const record = result.get(key) ?? { key, label: tag, count: 0 };
    record.count++;
    result.set(key, record);
  }
  return [...result.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
export function safeLink(raw) {
  if (!/^https?:\/\//i.test(raw) || /[\s\u0000-\u001f\u007f-\u009f]/.test(raw)) return null;
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
  return url.href;
}

const inlinePattern = /\\([\\`*_[\]()!])|!\[([^\]\n]{0,400})\]\(([^)\n]{1,2048})\)|`([^`\n]{1,4096})`|\*\*([^*\n]{1,2048})\*\*|\*([^*\n]{1,2048})\*|\[([^\]\n]{1,400})\]\(([^)\n]{1,2048})\)/g;
export function inline(text, allowance = LIMIT.tokens) {
  if (!allowance) return { tokens: [], cut: Boolean(text) };
  const tokens = [];
  let end = 0, cut = false;
  function add(token) {
    if (tokens.length >= allowance) { cut = true; return false; }
    tokens.push(token);
    return true;
  }
  for (const m of text.matchAll(inlinePattern)) {
    if (m.index > end && !add({ kind: 'text', text: text.slice(end, m.index) })) break;
    let token;
    if (m[1]) token = { kind: 'text', text: m[1] };
    else if (m[2] !== undefined) token = { kind: 'text', text: m[0] }; // Image syntax stays inert.
    else if (m[4]) token = { kind: 'code', text: m[4] };
    else if (m[5]) token = { kind: 'strong', text: m[5] };
    else if (m[6]) token = { kind: 'em', text: m[6] };
    else {
      const url = safeLink(m[8]);
      token = url ? { kind: 'link', url, text: m[7] } : { kind: 'text', text: m[0] };
    }
    if (!add(token)) break;
    end = m.index + m[0].length;
  }
  if (!cut && end < text.length) add({ kind: 'text', text: text.slice(end) });
  return { tokens, cut };
}

const heading = /^ {0,3}(#{1,6})[ \t]+(.+)$/;
const rule = /^ {0,3}(?:-{3,}|\*{3,}|_{3,})[ \t]*$/;
const fence = /^ {0,3}(`{3,}|~{3,})([^\n]*)$/;
const quote = /^ {0,3}>[ \t]?(.*)$/;
const list = /^ {0,3}([-+*]|\d{1,8}\.)[ \t]+(.*)$/;
const task = /^\[([ xX])\][ \t]+(.*)$/;
const special = text => heading.test(text) || rule.test(text) || fence.test(text) || quote.test(text) || list.test(text);
export function parseMarkdown(raw) {
  const source = typeof raw === 'string' ? raw : '';
  const limited = source.slice(0, LIMIT.body);
  let shortened = limited.length !== source.length;
  const lines = limited.replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let allowance = LIMIT.tokens, itemBudget = LIMIT.blocks;
  function tokens(text) {
    const result = inline(text, allowance);
    shortened ||= result.cut;
    allowance -= result.tokens.length;
    return result.tokens;
  }
  for (let i = 0; i < lines.length;) {
    if (blocks.length >= LIMIT.blocks || allowance <= 0 || itemBudget <= 0) { shortened = true; break; }
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = fence.exec(line))) {
      i++;
      const char = m[1][0], length = m[1].length;
      const language = m[2].trim().slice(0, 40);
      const closing = new RegExp('^ {0,3}' + char + '{' + length + ',}[ \\t]*$');
      const code = [];
      while (i < lines.length && !closing.test(lines[i])) code.push(lines[i++]);
      if (i < lines.length) i++;
      blocks.push({ kind: 'codeblock', language, text: code.join('\n') });
    } else if ((m = heading.exec(line))) {
      blocks.push({ kind: 'heading', level: m[1].length, tokens: tokens(m[2].replace(/[ \t]+#+[ \t]*$/, '')) });
      i++;
    } else if (rule.test(line)) {
      blocks.push({ kind: 'rule' });
      i++;
    } else if ((m = quote.exec(line))) {
      const parts = [];
      while (i < lines.length && (m = quote.exec(lines[i]))) { parts.push(m[1]); i++; }
      blocks.push({ kind: 'quote', tokens: tokens(parts.join('\n')) });
    } else if ((m = list.exec(line))) {
      const ordered = m[1].endsWith('.');
      const start = ordered ? Number(m[1].slice(0, -1)) : 1;
      const items = [];
      while (i < lines.length && (m = list.exec(lines[i])) && m[1].endsWith('.') === ordered && allowance > 0 && itemBudget > 0) {
        const check = !ordered && task.exec(m[2]);
        items.push(check ? { done: check[1].toLowerCase() === 'x', tokens: tokens(check[2]) } : { done: null, tokens: tokens(m[2]) });
        i++;
        itemBudget--;
        if (itemBudget<=0) { shortened ||= i < lines.length; break; }
      }
      blocks.push({ kind: 'list', ordered, start, items });
    } else {
      const parts = [lines[i++]];
      while (i < lines.length && lines[i].trim() && !special(lines[i])) parts.push(lines[i++]);
      blocks.push({ kind: 'paragraph', tokens: tokens(parts.join('\n')) });
    }
  }
  return { blocks, shortened };
}
