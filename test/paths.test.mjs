/**
 * paths.test.mjs — path handling on Linux, macOS and Windows, simulated on any host.
 *
 * The CLI builds glob patterns with `path.join` and the report strips `basePath`
 * from file names. Both depend on the platform's separator. Each case runs the
 * real code with that platform's `path` implementation (`path.posix` or
 * `path.win32`) and matches with minimatch, the matcher glob uses, told which
 * platform to emulate. The filesystem itself cannot be simulated, so no case
 * here reads from disk.
 */

import path from 'node:path';
import { minimatch } from 'minimatch';
import { describe, expect, it } from 'vitest';
import { SolidityMetricsContainer } from '../src/metrics/metrics.js';
import { globOptions, scopeFileGlobs } from '../src/scope.js';

const PLATFORMS = [
  {
    platform: 'linux',
    path: path.posix,
    root: '/home/dev/audit/',
    file: '/home/dev/audit/contracts/Token.sol',
  },
  {
    // a space and parentheses, as in a copied Finder folder
    platform: 'darwin',
    path: path.posix,
    root: '/Users/dev/My Audit (v2)/',
    file: '/Users/dev/My Audit (v2)/contracts/Token.sol',
  },
  {
    platform: 'win32',
    path: path.win32,
    root: 'C:\\Users\\dev\\audit\\',
    file: 'C:\\Users\\dev\\audit\\contracts\\Token.sol',
  },
];

function container(basePath) {
  return new SolidityMetricsContainer('test', { basePath, disableDoppelGanger: true, repoInfo: {} });
}

describe.each(PLATFORMS)('on $platform', ({ platform, path: p, root, file }) => {
  const scopeFile = p.join(root, 'scope.txt');
  const matches = (pattern) => minimatch(file, pattern, { platform, ...globOptions(platform) });

  it('a scope file entry with / matches the file', () => {
    const [pattern] = scopeFileGlobs(scopeFile, 'contracts/*.sol\n', p);
    expect(matches(pattern)).toBe(true);
  });

  it('a scope file entry naming the file exactly matches it', () => {
    const [pattern] = scopeFileGlobs(scopeFile, 'contracts/Token.sol\n', p);
    expect(matches(pattern)).toBe(true);
  });

  it('a scope file entry does not match files outside its directory', () => {
    const [pattern] = scopeFileGlobs(scopeFile, 'lib/*.sol\n', p);
    expect(matches(pattern)).toBe(false);
  });

  it('reads a scope file with CRLF line endings and blank lines', () => {
    const globs = scopeFileGlobs(scopeFile, 'contracts/*.sol\r\n\r\nlib/*.sol\r\n', p);
    expect(globs).toEqual([p.join(root, 'contracts', '*.sol'), p.join(root, 'lib', '*.sol')]);
  });

  it('a glob argument written with the native separator matches the file', () => {
    expect(matches(p.join(root, 'contracts', '*.sol'))).toBe(true);
  });

  it('strips basePath from surya output', () => {
    const m = container(root);
    expect(`| ${file} | 0123abcd |`.replace(m.basePathRegex, '')).toBe(
      `| ${p.join('contracts', 'Token.sol')} | 0123abcd |`
    );
  });
});

describe('basePath', () => {
  it('without a basePath, leaves file names unchanged', () => {
    const m = container('');
    expect('contracts/Token.sol'.replace(m.basePathRegex, '')).toBe('contracts/Token.sol');
  });

  it('treats regex characters in basePath literally', () => {
    const m = container('/a.c/');
    expect('/abc/Token.sol'.replace(m.basePathRegex, '')).toBe('/abc/Token.sol');
    expect('/a.c/Token.sol'.replace(m.basePathRegex, '')).toBe('Token.sol');
  });
});

// vscode-solidity-metrics passes `workspaceFolder.uri.fsPath + "/"` as basePath, so on
// Windows it mixes separators, while the files it hands to analyze() use `\` (issue #19).
describe('basePath as passed by the VS Code extension on Windows', () => {
  const basePath = 'c:\\Users\\dev\\audit' + '/';
  const file = 'c:\\Users\\dev\\audit\\contracts\\Token.sol';
  const folder = 'c:\\Users\\dev\\audit\\contracts';
  const root = 'c:\\Users\\dev\\audit';

  it('leaves basePath as passed', () => {
    expect(container(basePath).basePath).toBe(basePath);
  });

  it('strips the mixed-separator basePath from surya output', () => {
    const m = container(basePath);
    expect(`| ${file} | 0123abcd |`.replace(m.basePathRegex, '')).toBe(
      '| contracts\\Token.sol | 0123abcd |'
    );
  });

  it('relativePath() strips it from a backslash file path', () => {
    expect(container(basePath).relativePath(file)).toBe('contracts\\Token.sol');
  });

  it('toRelativeGlob() returns a forward-slash glob for a file', () => {
    expect(container(basePath).toRelativeGlob(file)).toBe('contracts/Token.sol');
  });

  it('toRelativeGlob() returns a forward-slash glob for a folder', () => {
    expect(container(basePath).toRelativeGlob(folder)).toBe('contracts');
  });

  it('toRelativeGlob() returns an empty string for the base folder itself', () => {
    const m = container(basePath);
    expect(m.toRelativeGlob(root)).toBe('');
    expect(m.toRelativeGlob(basePath)).toBe('');
  });

  it('a toRelativeGlob() result matches the file with minimatch', () => {
    const m = container(basePath);
    expect(minimatch('contracts/Token.sol', m.toRelativeGlob(folder) + '/**/*.sol')).toBe(true);
    expect(minimatch('contracts/Token.sol', m.toRelativeGlob(file))).toBe(true);
  });
});

describe('relativePath() / toRelativeGlob() on posix (backwards compatible)', () => {
  const basePath = '/Users/dev/My Audit (v2)/';

  it('relativePath() matches the old basePath string replace', () => {
    const m = container(basePath);
    for (const f of [
      '/Users/dev/My Audit (v2)/contracts/Token.sol',
      '/elsewhere/Token.sol',
      'contracts/Token.sol',
    ]) {
      expect(m.relativePath(f)).toBe(f.replace(basePath, ''));
    }
  });

  it('toRelativeGlob() returns the path relative to basePath', () => {
    const m = container(basePath);
    expect(m.toRelativeGlob('/Users/dev/My Audit (v2)/contracts/Token.sol')).toBe('contracts/Token.sol');
    expect(m.toRelativeGlob('/Users/dev/My Audit (v2)')).toBe('');
  });

  it('without a basePath, relativePath() leaves paths unchanged', () => {
    expect(container('').relativePath('contracts/Token.sol')).toBe('contracts/Token.sol');
  });
});

describe('globOptions', () => {
  it('keeps \\ as the glob escape character on posix', () => {
    // escaped * matches a literal "*", which is how a posix user targets such a file
    expect(minimatch('contracts/*.sol', 'contracts/\\*.sol', globOptions('linux'))).toBe(true);
    expect(minimatch('contracts/Token.sol', 'contracts/\\*.sol', globOptions('linux'))).toBe(false);
  });
});
