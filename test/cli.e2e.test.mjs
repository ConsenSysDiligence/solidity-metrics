/**
 * cli.e2e.test.mjs — the solidity-code-metrics CLI, run as a real child process.
 *
 * Each test spawns `node src/cli.js` exactly as the published bin would run, and
 * asserts on exit code and output. No stubs: the parser, surya graphs and the
 * report template all run.
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.join(import.meta.dirname, '..');
const CLI = path.join(ROOT, 'src', 'cli.js');
const PROJECT = path.join(import.meta.dirname, 'fixtures', 'project');

function runCli(...args) {
  const res = spawnSync(process.execPath, [CLI, ...args], {
    cwd: ROOT,
    encoding: 'utf-8',
    // The --html report inlines its assets and is several MB.
    maxBuffer: 64 * 1024 * 1024,
  });
  return { code: res.status, stdout: res.stdout, stderr: res.stderr };
}

describe('solidity-code-metrics CLI', () => {
  it('prints usage and exits 0 with --help', () => {
    const { code, stdout } = runCli('--help');
    expect(code).toBe(0);
    expect(stdout).toContain('Usage: solidity-code-metrics');
  });

  it('exits 1 when no files match', () => {
    const { code, stderr } = runCli(path.join(PROJECT, 'does-not-exist', '*.sol'));
    expect(code).toBe(1);
    expect(stderr).toContain('No files found');
  });

  it('renders a markdown report for the matched files', () => {
    const { code, stdout } = runCli(path.join(PROJECT, '*.sol'));
    expect(code).toBe(0);
    expect(stdout).toContain("# Solidity Metrics for 'CLI'");
    expect(stdout).toContain('Token.sol');
    expect(stdout).toContain('Base.sol');
  });

  it('renders a standalone HTML report with --html', () => {
    const { code, stdout } = runCli('--html', path.join(PROJECT, '*.sol'));
    expect(code).toBe(0);
    expect(stdout).toMatch(/<html/i);
    expect(stdout).toContain('Token.sol');
  });

  it('resolves --scope-file globs relative to the scope file', () => {
    const { code, stdout } = runCli('--scope-file', path.join(PROJECT, 'scope.txt'));
    expect(code).toBe(0);
    expect(stdout).toContain('Token.sol');
    expect(stdout).toContain('Base.sol');
  });

  it('exits 1 naming the scope file when it cannot be read', () => {
    const missing = path.join(PROJECT, 'missing-scope.txt');
    const { code, stderr } = runCli('--scope-file', missing);
    expect(code).toBe(1);
    expect(stderr).toContain(`Error reading scope file '${missing}'`);
  });

  it('exits 1 when --scope-file has no path', () => {
    const { code, stderr } = runCli('--scope-file');
    expect(code).toBe(1);
    expect(stderr).toContain('--scope-file option requires a path argument');
  });

  it('ignores matched files that are not .sol', () => {
    const { code, stderr } = runCli(path.join(PROJECT, '*.txt'));
    expect(code).toBe(1);
    expect(stderr).toContain('No files found');
  });

  it('rejects a scope file combined with glob arguments', () => {
    const { code, stderr } = runCli('--scope-file', path.join(PROJECT, 'scope.txt'), '*.sol');
    expect(code).toBe(1);
    expect(stderr).toContain('Cannot specify both');
  });
});
