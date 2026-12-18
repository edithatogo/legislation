import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_REPORT_BYTES = 10 * 1024 * 1024;
const SHA = /^[a-f0-9]{40}$/;

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function integer(value, positive = false) {
  requireValue(/^(0|[1-9][0-9]*)$/.test(value), 'invalid coverage count');
  const number = Number(value);
  requireValue(Number.isSafeInteger(number) && (!positive || number > 0), 'invalid coverage count');
  return number;
}

function sourcePath(path) {
  requireValue(
    /^src\/[A-Za-z0-9_./-]+\.(?:[cm]?[jt]s)$/.test(path) &&
      path.split('/').every(part => part !== '' && part !== '.' && part !== '..'),
    'invalid coverage source path'
  );
  return path;
}

function ordinaryFile(path, label) {
  const stat = lstatSync(path);
  requireValue(stat.isFile() && !stat.isSymbolicLink(), label + ' must be a regular file');
  requireValue(realpathSync(path) === resolve(path), label + ' must not follow a symlink');
  return stat;
}

export function sourceInventory(directory, commit) {
  requireValue(SHA.test(commit), 'invalid measured commit');
  const root = realpathSync(directory);
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  requireValue(resolve(git('rev-parse', '--show-toplevel').trim()) === root, 'wrong source root');
  requireValue(git('rev-parse', 'HEAD').trim() === commit, 'source commit does not match checkout');
  try {
    git('diff', '--quiet', 'HEAD', '--', 'src');
  } catch {
    throw new Error('source tree differs from measured commit');
  }
  const inventory = new Map();
  for (const entry of git('ls-tree', '-r', '-z', commit, '--', 'src').split('\0')) {
    if (!entry) continue;
    const [header, path] = entry.split('\t');
    const [mode, kind, blob] = header.split(' ');
    requireValue(['100644', '100755'].includes(mode) && kind === 'blob', 'unsupported source mode');
    if (!/\.(?:[cm]?[jt]s)$/.test(path)) continue;
    sourcePath(path);
    const filename = join(root, path);
    ordinaryFile(filename, 'source');
    const bytes = readFileSync(filename);
    const actual = createHash('sha1')
      .update('blob ' + bytes.length + '\0')
      .update(bytes)
      .digest('hex');
    requireValue(actual === blob, 'source bytes differ from measured commit');
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    requireValue(!text.includes('\0'), 'source is not supported text');
    const lineCount = text === '' ? 0 : text.split(/\r?\n/).length - Number(text.endsWith('\n'));
    inventory.set(path, { lineCount, blob });
  }
  requireValue(inventory.size > 0, 'empty source inventory');
  return inventory;
}

export function normaliseLcov(text, sources) {
  requireValue(
    typeof text === 'string' && Buffer.byteLength(text) <= MAX_REPORT_BYTES && !text.includes('\0'),
    'invalid coverage report'
  );
  const records = new Map();
  let current = null;
  const finish = () => {
    requireValue(current !== null, 'coverage record has no source');
    const hit = [...current.lines.values()].filter(count => count > 0).length;
    requireValue(
      current.lf === current.lines.size && current.lh === hit,
      'inconsistent line counts'
    );
    if (current.branches.size || current.brf !== null || current.brh !== null) {
      const hitBranches = [...current.branches.values()].filter(value => value.taken > 0).length;
      requireValue(
        current.brf === current.branches.size && current.brh === hitBranches,
        'inconsistent branch counts'
      );
    }
    records.set(current.path, current);
    current = null;
  };
  for (const line of text.split(/\r?\n/)) {
    if (line === '') continue;
    if (line.startsWith('TN:')) {
      requireValue(current === null, 'test name within an unfinished record');
      continue;
    }
    if (line.startsWith('SF:')) {
      requireValue(current === null, 'unfinished coverage record');
      const path = sourcePath(line.slice(3));
      requireValue(sources.has(path), 'coverage source is not tracked');
      requireValue(!records.has(path), 'duplicate coverage source');
      current = {
        path,
        lines: new Map(),
        branches: new Map(),
        lf: null,
        lh: null,
        brf: null,
        brh: null,
      };
      continue;
    }
    if (line === 'end_of_record') {
      finish();
      continue;
    }
    requireValue(current !== null, 'coverage field has no source');
    if (/^(?:FN|FNDA|FNF|FNH):/.test(line)) continue;
    if (line.startsWith('DA:')) {
      const match = /^DA:([0-9]+),([0-9]+)(?:,[a-fA-F0-9]{32})?$/.exec(line);
      requireValue(match, 'invalid measured line');
      const number = integer(match[1], true);
      const count = integer(match[2]);
      requireValue(number <= sources.get(current.path).lineCount, 'measured line outside source');
      requireValue(!current.lines.has(number), 'duplicate measured line');
      current.lines.set(number, count);
      continue;
    }
    if (line.startsWith('BRDA:')) {
      const match = /^BRDA:([0-9]+),([0-9]+),([0-9]+),(-|[0-9]+)$/.exec(line);
      requireValue(match, 'invalid branch count');
      const number = integer(match[1], true);
      requireValue(number <= sources.get(current.path).lineCount, 'branch line outside source');
      const block = integer(match[2]);
      const branch = integer(match[3]);
      const taken = match[4] === '-' ? null : integer(match[4]);
      const key = [number, block, branch].join(',');
      requireValue(!current.branches.has(key), 'duplicate branch');
      current.branches.set(key, { number, block, branch, taken });
      continue;
    }
    const summary = /^(LF|LH|BRF|BRH):([0-9]+)$/.exec(line);
    requireValue(summary, 'unsupported coverage field');
    const key = summary[1].toLowerCase();
    requireValue(current[key] === null, 'duplicate coverage summary');
    current[key] = integer(summary[2]);
  }
  requireValue(current === null, 'unfinished coverage record');
  const totals = { source_files: records.size, executable_lines: 0, covered_lines: 0 };
  const output = [];
  for (const path of [...records.keys()].sort()) {
    const record = records.get(path);
    totals.executable_lines += record.lf;
    totals.covered_lines += record.lh;
    output.push('SF:' + path);
    for (const [number, count] of [...record.lines.entries()].sort((a, b) => a[0] - b[0])) {
      output.push('DA:' + number + ',' + count);
    }
    output.push('LF:' + record.lf, 'LH:' + record.lh);
    if (record.brf !== null) {
      const branches = [...record.branches.values()].sort(
        (a, b) => a.number - b.number || a.block - b.block || a.branch - b.branch
      );
      for (const branch of branches) {
        output.push(
          'BRDA:' +
            [
              branch.number,
              branch.block,
              branch.branch,
              branch.taken === null ? '-' : branch.taken,
            ].join(',')
        );
      }
      output.push('BRF:' + record.brf, 'BRH:' + record.brh);
    }
    output.push('end_of_record');
  }
  requireValue(
    Object.values(totals).every(Number.isSafeInteger) &&
      totals.source_files > 0 &&
      totals.executable_lines > 0 &&
      totals.covered_lines > 0,
    'empty or wholly unexecuted coverage report'
  );
  return { lcov: output.join('\n') + '\n', totals };
}

export function prepareCoverage({
  root: directory,
  commit,
  output: destination,
  runId = null,
  runAttempt = null,
}) {
  requireValue((runId === null) === (runAttempt === null), 'incomplete workflow identity');
  const workflowRunId = runId === null ? null : integer(runId, true);
  const workflowRunAttempt = runAttempt === null ? null : integer(runAttempt, true);
  const root = realpathSync(directory);
  const output = resolve(destination);
  const relativeOutput = relative(root, output);
  requireValue(
    relativeOutput !== '' && (isAbsolute(relativeOutput) || relativeOutput.startsWith('..' + '/')),
    'coverage output must be outside the checkout'
  );
  for (let ancestor = output; ; ancestor = dirname(ancestor)) {
    if (existsSync(ancestor)) {
      requireValue(!lstatSync(ancestor).isSymbolicLink(), 'output must not follow a symlink');
    }
    if (dirname(ancestor) === ancestor) break;
  }
  const sources = sourceInventory(root, commit);
  const report = join(root, 'coverage/lcov.info');
  const stat = ordinaryFile(report, 'report');
  requireValue(stat.size <= MAX_REPORT_BYTES, 'coverage report is too large');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(report));
  const prepared = normaliseLcov(text, sources);
  mkdirSync(output, { recursive: true, mode: 0o700 });
  requireValue(
    lstatSync(output).isDirectory() && readdirSync(output).length === 0,
    'output is not empty'
  );
  const bytes = Buffer.from(prepared.lcov, 'utf8');
  const receipt = {
    schema_version: 1,
    source_sha: commit,
    report_sha256: createHash('sha256').update(bytes).digest('hex'),
    report_bytes: bytes.length,
    workflow_run_id: workflowRunId,
    workflow_run_attempt: workflowRunAttempt,
    ...prepared.totals,
  };
  writeFileSync(join(output, 'coverage.lcov'), bytes, { flag: 'wx', mode: 0o600 });
  writeFileSync(join(output, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n', {
    flag: 'wx',
    mode: 0o600,
  });
  return receipt;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  requireValue(
    process.argv.length === 4,
    'usage: prepare-coverage.mjs <commit> <output-directory>'
  );
  const receipt = prepareCoverage({
    root: process.cwd(),
    commit: process.argv[2],
    output: process.argv[3],
    runId: process.env.GITHUB_RUN_ID ?? null,
    runAttempt: process.env.GITHUB_RUN_ATTEMPT ?? null,
  });
  process.stdout.write(JSON.stringify(receipt) + '\n');
}
