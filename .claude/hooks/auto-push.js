// Stop hook: commit and push whatever changed, unless something looks like a secret.
// Never force pushes. A line containing "secret-scan:allow" is not checked.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '..');
const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' };

function git(...args) {
  const r = spawnSync('git', args, { cwd: root, env, encoding: 'utf8', maxBuffer: 1 << 29 });
  if (r.error || r.status !== 0) {
    const detail = (r.stderr || r.stdout || String(r.error)).trim();
    throw new Error(`git ${args[0]} failed: ${detail}`);
  }
  return r.stdout;
}

function finish(message) {
  if (message) console.log(JSON.stringify({ systemMessage: `Auto-push: ${message}` }));
  process.exit(0);
}

const SECRET_FILES = /(^|\/)(\.env(\.(?!example$)[^/]*)?|id_(rsa|ed25519|ecdsa)|credentials[^/]*\.json|service-account[^/]*\.json|[^/]+\.(pem|key|p12|pfx|keystore))$/i;
const SECRETS = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ['AWS key', /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
  ['Google API key', /\bAIza[\w-]{35}/],
  ['GitHub token', /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_\w{50,})/],
  ['Slack token', /\bxox[abeoprs]-[\w-]{10,}/],
  ['Stripe key', /\b[sr]k_(live|test)_[A-Za-z0-9]{16,}/],
  ['API key', /\bsk-[\w-]{20,}/],
  ['Mapbox token', /\b[ps]k\.eyJ[\w-]{20,}/],
  ['Databricks token', /\bdapi[0-9a-f]{32}/],
  ['JWT', /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/],
  ['password in URL', /\b[a-z][a-z0-9+.-]*:\/\/[^\s:\/@'"]*:[^\s\/@'"$<{]{3,}@/i],
  ['hardcoded secret', /(api[_-]?key|secret|token|passw(or)?d|access[_-]?key)\w*['"]?\s*[:=]\s*['"][^'"\s]{12,}['"]/i],
  ['hardcoded secret', /^\s*(export\s+)?[A-Z0-9_]*(API_?KEY|SECRET|TOKEN|PASSWORD|ACCESS_KEY)[A-Z0-9_]*\s*=\s*[^\s'"$<{(]{12,}\s*$/],
];

function secretIn(line) {
  if (line.includes('secret-scan:allow')) return null;
  const hit = SECRETS.find(([, re]) => re.test(line));
  return hit && hit[0];
}

// Files that `git add -A` would commit.
function scanWorkingTree(files) {
  const found = [];
  for (const file of files) {
    const full = path.join(root, file);
    const stat = fs.lstatSync(full, { throwIfNoEntry: false });
    if (!stat || !stat.isFile()) continue;
    if (SECRET_FILES.test(file)) { found.push(`${file} (secret file type)`); continue; }
    fs.readFileSync(full, 'utf8').split(/\r?\n/).some((line, i) => {
      const kind = secretIn(line);
      if (kind) found.push(`${file}:${i + 1} (${kind})`);
      return kind;
    });
  }
  return found;
}

// Commits already made but not pushed, including ones made by hand.
function scanUnpushed() {
  const found = new Set();
  let file = '';
  const log = git('-c', 'core.quotePath=false', 'log', '-p', '--no-color', '--no-ext-diff', '--text',
    '--src-prefix=a/', '--dst-prefix=b/', '--format=', 'HEAD', '--not', '--remotes=origin');
  for (const line of log.split(/\r?\n/)) {
    if (line.startsWith('diff --git ')) {
      file = line.slice(line.lastIndexOf(' b/') + 3).replace(/"$/, '');
      if (SECRET_FILES.test(file)) found.add(`${file} (secret file type, in an unpushed commit)`);
    } else if (line.startsWith('+')) {
      const kind = secretIn(line.slice(1));
      if (kind) found.add(`${file} (${kind}, in an unpushed commit)`);
    }
  }
  return [...found];
}

try {
  const branch = git('symbolic-ref', '--short', 'HEAD').trim();
  const gitDir = path.resolve(root, git('rev-parse', '--git-dir').trim());
  if (['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'rebase-merge', 'rebase-apply'].some(f => fs.existsSync(path.join(gitDir, f)))) {
    finish('skipped, a merge or rebase is in progress.');
  }

  const list = (...args) => git(...args).split('\0').filter(Boolean);
  const files = [...new Set([
    ...list('ls-files', '-z', '-m', '-o', '--exclude-standard'),
    ...list('diff', '--cached', '--name-only', '-z'),
  ])];

  const inFiles = scanWorkingTree(files);
  if (inFiles.length) finish(`NOTHING COMMITTED OR PUSHED. Possible secret in: ${inFiles.join(', ')}`);

  if (files.length) {
    git('add', '-A');
    const staged = list('diff', '--cached', '--name-only', '-z');
    if (staged.length) {
      const names = staged.slice(0, 3).join(', ') + (staged.length > 3 ? ` and ${staged.length - 3} more` : '');
      git('commit', '-m', `Update ${names}`, '-m', 'Co-Authored-By: Claude <noreply@anthropic.com>');
    }
  }

  if (git('rev-list', '--count', 'HEAD', '--not', '--remotes=origin').trim() === '0') finish();
  const inCommits = scanUnpushed();
  if (inCommits.length) finish(`NOT PUSHED. Possible secret in: ${inCommits.join(', ')}`);

  git('push', '-u', 'origin', branch);
  finish(`pushed ${git('rev-parse', '--short', 'HEAD').trim()} to origin/${branch}.`);
} catch (e) {
  finish(`${e.message}\nYour files are unchanged; nothing was force pushed.`);
}
