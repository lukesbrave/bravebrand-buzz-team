// Training, installed at hire. tools/build.py puts this file inside the plugin;
// the tests import it on its own.
//
// Buzz gives an installed plugin no file API that writes, so one declared
// process does both directions: `tar` (part of macOS and of Windows 10 and
// later) reads the skills folder out to us and unpacks what we send it. A
// process's input and output are text, so archives travel base64-encoded, which
// that tar reads and writes itself. Every decision is made here, not by tar.
const KNOWN = new Set(/*KNOWN*/[]);
const RECEIPT = ".bravebrand-training.json";
const BACKUPS = "~/.bravebrand/training-backups";
const MAX_DOWNLOAD = 8 * 1024 * 1024, MAX_UNPACKED = 30 * 1024 * 1024, MAX_FILES = 120;
export const SKILL_FOLDERS = {
  "buzz.claude-code/claude-code": "~/.claude/skills",
  "buzz.codex/codex": "~/.agents/skills",
  "buzz.goose/goose": "~/.agents/skills",
};

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
export const sha256 = async (bytes) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
/** A published file, named without saying what it is: this repo is public. */
export const fingerprint = async (path, hash) =>
  (await sha256(new TextEncoder().encode(`${path}\n${hash}`))).slice(0, 16);

/** The archive a card names, or null when it names none or more than one. */
export function trainingOf(prompt) {
  const urls = new Set(String(prompt).match(/https:\/\/home\.bravebrand\.com\/[0-9a-f]{24}\/[A-Za-z0-9._/-]+?\.tar\.gz/g) || []);
  const hashes = new Set(Array.from(String(prompt).matchAll(/SHA-256:\s*([0-9a-f]{64})\b/g), (m) => m[1]));
  return urls.size === 1 && hashes.size === 1 ? { url: [...urls][0], sha256: [...hashes][0] } : null;
}

// ---------- tar ----------
const text = (bytes) => { const end = bytes.indexOf(0); return new TextDecoder().decode(end < 0 ? bytes : bytes.subarray(0, end)); };
const octal = (bytes) => { const value = text(bytes).trim(); return value ? parseInt(value, 8) : 0; };
export function readTar(bytes) {
  const entries = [];
  for (let at = 0; at + 512 <= bytes.length;) {
    const head = bytes.subarray(at, at + 512);
    if (head.every((b) => b === 0)) return entries;
    let sum = 0;
    for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : head[i];
    if (octal(head.subarray(148, 156)) !== sum) throw new Error("The training archive is damaged");
    const size = octal(head.subarray(124, 136)), prefix = text(head.subarray(345, 500));
    const name = text(head.subarray(0, 100));
    const type = String.fromCharCode(head[156] || 48);
    if (!(size >= 0) || at + 512 + size > bytes.length) throw new Error("The training archive is cut short");
    entries.push({ path: ((text(head.subarray(257, 262)) === "ustar" && prefix ? `${prefix}/` : "") + name).replace(/\/$/, ""),
      type, mode: octal(head.subarray(100, 108)), bytes: bytes.subarray(at + 512, at + 512 + size) });
    at += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error("The training archive is cut short");
}
export function writeTar(files) {
  const parts = [], encoder = new TextEncoder();
  for (const { path, mode, bytes } of files) {
    const head = new Uint8Array(512);
    const put = (at, value) => head.set(encoder.encode(value), at);
    const number = (at, length, value) => put(at, value.toString(8).padStart(length - 1, "0"));
    let name = path, prefix = "";
    if (name.length > 100) {
      const cut = path.indexOf("/", path.length - 101);
      name = path.slice(cut + 1); prefix = path.slice(0, cut);
      if (cut < 1 || prefix.length > 155) throw new Error("A training file's name is too long");
    }
    put(0, name); number(100, 8, mode & 0o111 ? 0o755 : 0o644); number(108, 8, 0); number(116, 8, 0);
    number(124, 12, bytes.length); number(136, 12, Math.floor(Date.now() / 1000));
    put(148, "        "); put(156, "0"); put(257, "ustar\u000000"); put(345, prefix);
    put(148, `${head.reduce((a, b) => a + b, 0).toString(8).padStart(6, "0")}\0 `);
    parts.push(head, bytes, new Uint8Array((512 - (bytes.length % 512)) % 512));
  }
  parts.push(new Uint8Array(1024));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}
const encode = (bytes) => {
  const lines = ["begin-base64 644 -"];
  for (let i = 0; i < bytes.length; i += 57) lines.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 57))));
  return `${lines.join("\n")}\n====\n`;
};
const decode = (output) => {
  const match = /^begin-base64[^\n]*\n([A-Za-z0-9+/=\s]*?)\r?\n====/.exec(output);
  if (!match) throw new Error("Couldn't read the skills folder");
  return Uint8Array.from(atob(match[1].replace(/\s/g, "")), (c) => c.charCodeAt(0));
};
async function tar(host, cwd, args, input) {
  let output = "", timer;
  const run = await host.spawn("training", { args, cwd, env: { COPYFILE_DISABLE: "1" }, onStdout: (data) => { output += data; } });
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Installing the training took too long")), 30000); });
  try {
    // tar can stop at the archive's end before the last bytes are taken, so a
    // failed write only counts if tar failed too. Every write is read back.
    const written = Promise.resolve(run.end(input)).catch(() => {});
    const code = await Promise.race([run.exited, late]);
    await Promise.race([written, late]);
    return { code, output };
  } catch (error) {
    await Promise.resolve(run.kill()).catch(() => {});
    throw error;
  } finally { clearTimeout(timer); }
}

// ---------- the skills folder ----------
/** What is at each path now: a file, or anything else (a folder, a link). */
async function look(host, root, paths) {
  const asked = new Set(paths);
  for (const path of paths) for (let cut = path.lastIndexOf("/"); cut > 0; cut = path.lastIndexOf("/", cut - 1)) asked.add(path.slice(0, cut));
  // It exits with an error for each path that isn't there yet, which is fine.
  const { output } = await tar(host, root, ["--b64encode", "--format", "ustar", "-cnf", "-", ...[...asked].sort()]);
  const found = new Map();
  for (const entry of readTar(decode(output))) if (asked.has(entry.path)) found.set(entry.path, entry);
  return found;
}
async function put(host, root, files, flags) {
  const { code } = await tar(host, root, [flags, "-"], encode(writeTar(files)));
  if (code !== 0) throw new Error("Couldn't write the training files");
}
async function confirm(host, root, files) {
  const found = await look(host, root, files.map((f) => f.path));
  for (const file of files) {
    const entry = found.get(file.path);
    if (!entry || entry.type !== "0" || (await sha256(entry.bytes)) !== file.hash) throw new Error("The training files didn't save properly");
  }
}

const skillOf = (path) => path.split("/")[0];
function versionOf(bytes) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(bytes ? new TextDecoder().decode(bytes) : "");
  const match = front && /^\s*version:\s*["']?(\d{4})-(\d\d)-(\d\d)\.(\d+)/m.exec(front[1]);
  return match ? match.slice(1).map(Number) : null;
}
const compare = (a, b) => { for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };

/** The archive's files, refusing anything but plain files inside a skill. */
export async function unpack(archive) {
  const reader = new Blob([archive]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const parts = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_UNPACKED) { await reader.cancel(); throw new Error("The training archive is too big"); }
    parts.push(value);
  }
  const files = [], seen = new Set();
  for (const entry of readTar(new Uint8Array(await new Blob(parts).arrayBuffer()))) {
    if (entry.type === "5") continue;
    const path = entry.path.replace(/^\.\//, "");
    if (entry.type !== "0" || !/^[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9_][A-Za-z0-9._-]*)+$/.test(path) || /\.(\/|$)/.test(path) || seen.has(path.toLowerCase()))
      throw new Error("The training archive has a file it shouldn't");
    seen.add(path.toLowerCase());
    files.push({ path, mode: entry.mode, bytes: entry.bytes, hash: await sha256(entry.bytes) });
  }
  if (!files.length || files.length > MAX_FILES) throw new Error("The training archive has the wrong number of files");
  return files;
}

/** Installs checked training into one skills folder. A skill is added, brought
 * up to date, or left exactly as it is: changed by the owner, newer, or a link.
 * Replaced files are backed up first. */
export async function installFiles(host, root, files, known = KNOWN) {
  const found = await look(host, root, [...files.map((f) => f.path), RECEIPT]);
  let receipt = {};
  try {
    const saved = JSON.parse(new TextDecoder().decode(found.get(RECEIPT)?.bytes)).files;
    if (saved && typeof saved === "object") receipt = saved;
  } catch { /* none yet, or not ours to trust */ }

  const result = { added: [], updated: [], same: [], kept: [], backup: null };
  const create = [], replace = [], backup = [], ours = [];
  for (const skill of new Set(files.map((f) => skillOf(f.path)))) {
    const mine = files.filter((f) => skillOf(f.path) === skill);
    const missing = [], changed = [];
    let reason = null, edited = false;
    for (const [path, entry] of found)
      if (skillOf(path) === skill && entry.type !== "0" && entry.type !== "5") reason = "linked";
    for (const file of mine) {
      const entry = found.get(file.path);
      if (!entry) { missing.push(file); continue; }
      if (entry.type !== "0") { reason = "linked"; continue; }
      const hash = await sha256(entry.bytes);
      if (hash === file.hash) continue;
      changed.push(file);
      if (receipt[file.path] !== hash && !known.has(await fingerprint(file.path, hash))) edited = true;
      file.before = { path: file.path, mode: entry.mode, bytes: entry.bytes, hash };
    }
    if (!reason && changed.length) {
      const has = versionOf(found.get(`${skill}/SKILL.md`)?.bytes);
      const brings = versionOf(mine.find((f) => f.path === `${skill}/SKILL.md`)?.bytes);
      if (has && brings && compare(has, brings) > 0) reason = "newer";
      else if (edited) reason = "changed";
    }
    if (reason) { result.kept.push({ skill, reason }); continue; }
    ours.push(...mine);
    create.push(...missing); replace.push(...changed); backup.push(...changed.map((f) => f.before));
    (missing.length === mine.length ? result.added : missing.length + changed.length ? result.updated : result.same).push(skill);
  }
  // SKILL.md goes last, so a half-written skill never looks finished.
  const last = (a, b) => Number(a.path.endsWith("/SKILL.md")) - Number(b.path.endsWith("/SKILL.md"));
  if (backup.length) {
    const now = new Date(), two = (n) => String(n).padStart(2, "0");
    result.backup = `${BACKUPS}/${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}-${String(now.getMilliseconds()).padStart(3, "0")}`;
    await put(host, result.backup, backup, "-xkf");
    await confirm(host, result.backup, backup);
  }
  // -k: a file we took for missing is never written over if it is there.
  if (create.length) await put(host, root, create.sort(last), "-xkf");
  if (replace.length) await put(host, root, replace.sort(last), "-xf");
  if (create.length || replace.length) await confirm(host, root, [...create, ...replace]);
  if (ours.some((f) => receipt[f.path] !== f.hash)) {
    const bytes = new TextEncoder().encode(JSON.stringify({ version: 1, files: { ...receipt, ...Object.fromEntries(ours.map((f) => [f.path, f.hash])) } }, null, 1));
    await put(host, root, [{ path: RECEIPT, mode: 0o644, bytes }], "-xf");
  }
  return result;
}

/** Downloads, checks and installs the training a card names, for one agent
 * type. Throws when it can't; the agent then sets itself up from its card. */
export async function installTraining(host, typeKey, prompt, known = KNOWN) {
  const root = SKILL_FOLDERS[typeKey], training = trainingOf(prompt);
  if (!root || !training) throw new Error("This card has no training to install");
  if (!host.spawn || !host.requestBytes) throw new Error("This version of Buzz can't install training");
  let response;
  for (let attempt = 0; ; attempt++) {
    try {
      response = await host.requestBytes({ url: training.url, maxBytes: MAX_DOWNLOAD, timeoutMs: 30000 });
      if (response.status === 200) break;
      throw new Error(`BraveBrand answered ${response.status}`);
    } catch (error) {
      if (attempt === 1) throw error;
      await new Promise((r) => setTimeout(r, 800));
    }
  }
  if ((await sha256(response.body)) !== training.sha256) throw new Error("The training download didn't match its checksum");
  return installFiles(host, root, await unpack(response.body), known);
}
