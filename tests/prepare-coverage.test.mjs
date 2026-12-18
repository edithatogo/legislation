import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { normaliseLcov, prepareCoverage, sourceInventory } from '../scripts/prepare-coverage.mjs';

const source = 'export function answer(): number {\n  return 42;\n}\n';
const sources = new Map([['src/example.ts', { lineCount: 3 }]]);
const report = [
  'TN:fixture name is not published',
  'SF:src/example.ts',
  'FN:1,answer',
  'FNDA:3,answer',
  'FNF:1',
  'FNH:1',
  'DA:1,0',
  'DA:2,3',
  'LF:2',
  'LH:1',
  'BRDA:2,0,0,3',
  'BRDA:2,0,1,0',
  'BRF:2',
  'BRH:1',
  'end_of_record',
  '',
].join('\n');

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'legislation-coverage-fixture-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const root = join(directory, 'repo');
  const output = join(directory, 'output');
  mkdirSync(join(root, 'src'), { recursive: true });
  mkdirSync(join(root, 'coverage'));
  writeFileSync(join(root, 'src/example.ts'), source);
  writeFileSync(join(root, 'coverage/lcov.info'), report);
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  git('init', '--quiet', '--initial-branch=main');
  git('add', '--', 'src/example.ts');
  git(
    '-c',
    'user.name=Coverage Fixture',
    '-c',
    'user.email=fixture@example.invalid',
    'commit',
    '--quiet',
    '--no-gpg-sign',
    '-m',
    'Authored coverage fixture'
  );
  return { directory, root, output, git, commit: git('rev-parse', 'HEAD') };
}

test('normalisation preserves numeric line and branch coverage and removes names', () => {
  const result = normaliseLcov(report, sources);
  assert.deepEqual(result.totals, {
    source_files: 1,
    executable_lines: 2,
    covered_lines: 1,
  });
  assert.match(result.lcov, /^SF:src\/example.ts\n/);
  assert.match(result.lcov, /BRDA:2,0,0,3\nBRDA:2,0,1,0/);
  assert.doesNotMatch(result.lcov, /fixture name|answer|TN:|FN/);
});

test('empty and wholly unexecuted reports are rejected', () => {
  assert.throws(() => normaliseLcov('', sources), /empty|executed/);
  assert.throws(
    () => normaliseLcov(report.replace('DA:2,3', 'DA:2,0').replace('LH:1', 'LH:0'), sources),
    /empty|executed/
  );
});

test('empty individual source records preserve the producer scope', () => {
  const withTypes = new Map([...sources, ['src/types.ts', { lineCount: 1 }]]);
  const result = normaliseLcov(
    report + 'SF:src/types.ts\nLF:0\nLH:0\nBRF:0\nBRH:0\nend_of_record\n',
    withTypes
  );
  assert.equal(result.totals.source_files, 2);
  assert.equal(result.totals.executable_lines, 2);
});

test('duplicate source records and duplicate measured lines are rejected', () => {
  assert.throws(() => normaliseLcov(report + report, sources), /duplicate/);
  assert.throws(() => normaliseLcov(report.replace('DA:2,3', 'DA:1,3'), sources), /duplicate/);
});

test('source traversal, untracked paths and out-of-range lines are rejected', () => {
  for (const path of ['../example.ts', '/tmp/example.ts', 'src/../example.ts', 'src/missing.ts']) {
    assert.throws(
      () => normaliseLcov(report.replace('src/example.ts', path), sources),
      /source|path/
    );
  }
  assert.throws(() => normaliseLcov(report.replace('DA:2,3', 'DA:500,3'), sources), /line/);
});

test('malformed counts, inconsistent summaries and unfinished records are rejected', () => {
  for (const change of [
    ['DA:2,3', 'DA:2,-1'],
    ['DA:2,3', 'DA:2,9007199254740992'],
    ['LF:2', 'LF:3'],
    ['LH:1', 'LH:2'],
    ['BRF:2', 'BRF:3'],
    ['BRH:1', 'BRH:2'],
    ['end_of_record\n', ''],
  ]) {
    assert.throws(() => normaliseLcov(report.replace(...change), sources));
  }
  assert.throws(() => normaliseLcov(report.replace('LF:2', 'unknown:value\nLF:2'), sources));
});

test('report preparation binds the artifact bytes and measured source commit', t => {
  const f = fixture(t);
  const receipt = prepareCoverage(f);
  const payload = readFileSync(join(f.output, 'coverage.lcov'));
  assert.equal(receipt.source_sha, f.commit);
  assert.equal(receipt.report_bytes, payload.length);
  assert.equal(receipt.report_sha256, createHash('sha256').update(payload).digest('hex'));
  assert.equal(receipt.source_files, 1);
  assert.equal(receipt.executable_lines, 2);
  assert.equal(receipt.covered_lines, 1);
  assert.deepEqual(JSON.parse(readFileSync(join(f.output, 'receipt.json'), 'utf8')), receipt);
});

test('wrong commits and changed source bytes are rejected', t => {
  const f = fixture(t);
  assert.throws(() => prepareCoverage({ ...f, commit: '0'.repeat(40) }), /commit/);
  appendFileSync(join(f.root, 'src/example.ts'), '// changed\n');
  assert.throws(() => prepareCoverage(f), /source/);
});

test('source lines exclude the final newline sentinel and empty files have no lines', t => {
  const f = fixture(t);
  for (const [text, expected] of [
    ['', 0],
    ['x', 1],
    ['x\n', 1],
    ['x\r\n', 1],
    ['\n', 1],
    [source, 3],
  ]) {
    writeFileSync(join(f.root, 'src/example.ts'), text);
    f.git('add', '--', 'src/example.ts');
    f.git(
      '-c',
      'user.name=Coverage Fixture',
      '-c',
      'user.email=fixture@example.invalid',
      'commit',
      '--quiet',
      '--no-gpg-sign',
      '--allow-empty',
      '-m',
      'Authored physical-line fixture'
    );
    const inventory = sourceInventory(f.root, f.git('rev-parse', 'HEAD'));
    assert.equal(inventory.get('src/example.ts').lineCount, expected);
  }
});

test('measured lines and branch lines immediately after source EOF are rejected', t => {
  const f = fixture(t);
  const inventory = sourceInventory(f.root, f.commit);
  assert.throws(() => normaliseLcov(report.replace('DA:2,3', 'DA:4,3'), inventory), /line/);
  assert.throws(
    () => normaliseLcov(report.replace('BRDA:2,0,0,3', 'BRDA:4,0,0,3'), inventory),
    /line/
  );
});

test('committed symlinks cannot enter the source inventory', t => {
  const f = fixture(t);
  unlinkSync(join(f.root, 'src/example.ts'));
  writeFileSync(join(f.directory, 'outside.ts'), source);
  symlinkSync(join(f.directory, 'outside.ts'), join(f.root, 'src/example.ts'));
  f.git('add', '--', 'src/example.ts');
  f.git(
    '-c',
    'user.name=Coverage Fixture',
    '-c',
    'user.email=fixture@example.invalid',
    'commit',
    '--quiet',
    '--no-gpg-sign',
    '-m',
    'Authored symlink boundary fixture'
  );
  assert.throws(() => sourceInventory(f.root, f.git('rev-parse', 'HEAD')), /source|symlink/);
});

test('report symlinks and output inside the checkout are rejected', t => {
  const f = fixture(t);
  assert.throws(
    () => prepareCoverage({ ...f, output: join(f.root, 'published-coverage') }),
    /outside/
  );
  writeFileSync(join(f.directory, 'outside.lcov'), report);
  unlinkSync(join(f.root, 'coverage/lcov.info'));
  symlinkSync(join(f.directory, 'outside.lcov'), join(f.root, 'coverage/lcov.info'));
  assert.throws(() => prepareCoverage(f), /report|symlink/);
});

test('existing output files cannot be overwritten', t => {
  const f = fixture(t);
  mkdirSync(f.output);
  writeFileSync(join(f.output, 'coverage.lcov'), 'existing');
  assert.throws(() => prepareCoverage(f), /output|empty/);
  assert.equal(readFileSync(join(f.output, 'coverage.lcov'), 'utf8'), 'existing');
});

test('workflow identity is explicit and local calls do not invent hosted runs', t => {
  const f = fixture(t);
  const local = prepareCoverage(f);
  assert.equal(local.workflow_run_id, null);
  assert.equal(local.workflow_run_attempt, null);
  const hosted = prepareCoverage({
    ...f,
    output: join(f.directory, 'hosted'),
    runId: '11',
    runAttempt: '2',
  });
  assert.equal(hosted.workflow_run_id, 11);
  assert.equal(hosted.workflow_run_attempt, 2);
});

test('workflow identity rejects missing pairs and unsafe numeric values', t => {
  const f = fixture(t);
  for (const identity of [
    { runId: '11', runAttempt: null },
    { runId: null, runAttempt: '2' },
    { runId: '9007199254740992', runAttempt: '1' },
    { runId: '11', runAttempt: '0' },
  ]) {
    assert.throws(() => prepareCoverage({ ...f, ...identity }), /workflow|count/);
  }
});

function uploadFixture(t) {
  const f = fixture(t);
  prepareCoverage({ ...f, runId: '11', runAttempt: '2' });
  const workflow = readFileSync(
    new URL('../.github/workflows/performance-monitor.yml', import.meta.url),
    'utf8'
  );
  const body = workflow.split("          node <<'NODE'\n")[1]?.split('\n          NODE')[0];
  assert.ok(body, 'actual workflow validation block must exist');
  const code = body
    .split('\n')
    .map(line => line.slice(10))
    .join('\n');
  const emptyDirectory = join(f.directory, 'uploader-without-checkout');
  mkdirSync(emptyDirectory);
  const run = overrides =>
    spawnSync(process.execPath, ['-e', code], {
      cwd: emptyDirectory,
      encoding: 'utf8',
      env: {
        ...process.env,
        EXPECTED_SHA: f.commit,
        MEASURED_SHA: f.commit,
        COVERAGE_DIRECTORY: f.output,
        GITHUB_RUN_ID: '11',
        GITHUB_RUN_ATTEMPT: '2',
        ...overrides,
      },
    });
  return { ...f, run };
}

test('job-level coverage environments do not require a runner before allocation', () => {
  const workflow = readFileSync(
    new URL('../.github/workflows/performance-monitor.yml', import.meta.url),
    'utf8'
  );
  const environments = [...workflow.matchAll(/^    env:\n((?:      .*\n)+)/gm)];
  assert.ok(environments.length > 0);
  for (const [, environment] of environments) {
    for (const expression of environment.match(/\$\{\{[^}]*\}\}/g) ?? []) {
      assert.doesNotMatch(
        expression,
        /\brunner\./,
        'runner context is unavailable in job-level env'
      );
    }
  }
});

test('the artifact path initializer appends the quoted runtime path before verification', t => {
  const f = fixture(t);
  const workflow = readFileSync(
    new URL('../.github/workflows/performance-monitor.yml', import.meta.url),
    'utf8'
  );
  const block = workflow.match(
    /- name: Initialize coverage artifact path\n        run: \|\n((?:          .*\n)+)/
  );
  assert.ok(block, 'the actual runtime path initialization step must exist');
  assert.ok(
    block.index < workflow.indexOf('- name: Verify artifact and source binding without a checkout')
  );
  const temporary = join(f.directory, 'runner temp with spaces');
  mkdirSync(temporary);
  const environmentFile = join(f.directory, 'github env');
  writeFileSync(environmentFile, 'EXISTING_FIXTURE=preserved\n');
  const script = block[1]
    .split('\n')
    .map(line => line.slice(10))
    .join('\n');
  const result = spawnSync('bash', ['-eu', '-c', script], {
    cwd: f.directory,
    env: { ...process.env, RUNNER_TEMP: temporary, GITHUB_ENV: environmentFile },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    readFileSync(environmentFile, 'utf8'),
    `EXISTING_FIXTURE=preserved\nCOVERAGE_DIRECTORY=${join(temporary, 'legislation-codecov-upload')}\n`
  );
});

test('the uploader network root excludes artifacts and refuses an existing directory', t => {
  const f = fixture(t);
  const workflow = readFileSync(
    new URL('../.github/workflows/performance-monitor.yml', import.meta.url),
    'utf8'
  );
  const temporary = join(f.directory, 'runner temp');
  mkdirSync(temporary);
  const resolveRunnerPath = value => {
    assert.ok(value.startsWith('${{ runner.temp }}/'));
    return join(temporary, value.slice('${{ runner.temp }}/'.length));
  };
  const download = workflow
    .split("- name: Download the producing job's exact artifact\n")[1]
    .split('\n      - name:')[0];
  const artifact = resolveRunnerPath(download.match(/path: (.+)/)[1]);
  const network = resolveRunnerPath(workflow.match(/root_dir: (.+)/)[1]);
  prepareCoverage({ ...f, output: artifact, runId: '11', runAttempt: '2' });
  const block = workflow.match(
    /- name: Prepare an empty Codecov network root\n        run: \|\n((?:          .*\n)+)/
  );
  const script = block?.[1]
    .split('\n')
    .map(line => line.slice(10))
    .join('\n');
  const run = () =>
    spawnSync('bash', ['-eu', '-c', script], {
      cwd: f.directory,
      env: { ...process.env, RUNNER_TEMP: temporary },
      encoding: 'utf8',
    });
  if (script) assert.equal(run().status, 0);
  assert.deepEqual(readdirSync(network), []);
  assert.notEqual(network, artifact);
  assert.equal(resolveRunnerPath(workflow.match(/working-directory: (.+)/)[1]), network);
  assert.ok(
    workflow.includes('files: ${{ runner.temp }}/legislation-codecov-upload/coverage.lcov')
  );
  assert.deepEqual(readdirSync(artifact).sort(), ['coverage.lcov', 'receipt.json']);
  assert.ok(script, 'the actual isolated-directory preparation step must exist');
  assert.notEqual(run().status, 0);
  writeFileSync(join(network, 'unapproved.txt'), 'authored fixture');
  assert.notEqual(run().status, 0);
  assert.equal(readFileSync(join(network, 'unapproved.txt'), 'utf8'), 'authored fixture');
});

test('the actual uploader validation accepts the bound artifact without a checkout', t => {
  const f = uploadFixture(t);
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
});

test('the actual uploader rejects a wrong source commit or run attempt', t => {
  const f = uploadFixture(t);
  assert.notEqual(f.run({ EXPECTED_SHA: '0'.repeat(40) }).status, 0);
  assert.notEqual(f.run({ GITHUB_RUN_ID: '12' }).status, 0);
  assert.notEqual(f.run({ GITHUB_RUN_ATTEMPT: '3' }).status, 0);
});

test('the actual uploader rejects extra files and changed artifact bytes', t => {
  const f = uploadFixture(t);
  writeFileSync(join(f.output, 'unapproved.txt'), 'fixture');
  assert.notEqual(f.run().status, 0);
  unlinkSync(join(f.output, 'unapproved.txt'));
  appendFileSync(join(f.output, 'coverage.lcov'), '\n');
  assert.notEqual(f.run().status, 0);
});

test('the actual uploader rejects malformed coverage even with a matching digest', t => {
  const f = uploadFixture(t);
  const filename = join(f.output, 'coverage.lcov');
  const bytes = Buffer.from(readFileSync(filename, 'utf8').replace('DA:2,3', 'DA:0,3'));
  writeFileSync(filename, bytes);
  const receiptPath = join(f.output, 'receipt.json');
  const receipt = JSON.parse(readFileSync(receiptPath, 'utf8'));
  receipt.report_bytes = bytes.length;
  receipt.report_sha256 = createHash('sha256').update(bytes).digest('hex');
  writeFileSync(receiptPath, JSON.stringify(receipt));
  assert.notEqual(f.run().status, 0);
});
