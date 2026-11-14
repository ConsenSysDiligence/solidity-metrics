/**
 * report-states.test.mjs — report sections that only render in specific states:
 * excluded and duplicate source units, files that fail to analyze, external
 * imports, doppelganger matches, and the compiler risk ratings.
 *
 * Each test writes its sources to a fresh temp directory (surya reads files
 * from disk) and uses that directory as basePath.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SolidityMetricsContainer } from '../src/metrics/metrics.js';

const FIXTURES = path.join(import.meta.dirname, 'fixtures');
const dirs = [];

/** Writes `files` ({name: source}) to a temp dir and returns a container that analyzed them in order. */
function project(files, { doppelganger = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'solidity-metrics-states-'));
  dirs.push(dir);
  const m = new SolidityMetricsContainer('states', {
    basePath: dir + path.sep,
    disableDoppelGanger: !doppelganger,
    repoInfo: {},
  });
  for (const [name, source] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), source);
    m.analyze(path.join(dir, name));
  }
  return { m, dir };
}

function section(report, id) {
  const start = report.indexOf(`<span id=${id}>`);
  expect(start, `section ${id}`).toBeGreaterThan(-1);
  const next = report.indexOf('<span id=', start + 1);
  return report.slice(start, next === -1 ? undefined : next);
}

// the parser and surya report failures on the console and carry on
function silenceConsole() {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const OK = 'pragma solidity ^0.8.0; contract Ok { function f() external {} }';

describe('excluded and duplicate source units', () => {
  it('lists excluded files relative to basePath', async () => {
    const { m, dir } = project({ 'Ok.sol': OK });
    m.addExcludedFile(path.join(dir, 'mocks', 'Mock.sol'));
    const excluded = section(await m.generateReportMarkdown(), 't-out-of-scope-excluded-source-units');
    expect(excluded).toContain('Source Units Excluded: **`1`**');
    expect(excluded).toContain(`|${path.join('mocks', 'Mock.sol')}|`);
  });

  it('lists a duplicate by the path it was seen under second', async () => {
    const { m } = project({ 'A.sol': OK, 'B.sol': OK });
    const duplicates = section(await m.generateReportMarkdown(), 't-out-of-scope-duplicate-source-units');
    expect(duplicates).toContain('Duplicate Source Units Excluded: **`1`**');
    expect(duplicates).toContain('|B.sol|');
    expect(duplicates).not.toContain('|A.sol|');
  });
});

describe('files that fail to analyze', () => {
  const BROKEN = {
    'Ok.sol': OK,
    'BadAsm.sol': 'pragma solidity ^0.8.0; contract C { function f() public { assembly { let x := } } }',
    'BadImport.sol': 'import',
  };

  it('records them as errors and still analyzes the rest', () => {
    silenceConsole();
    const { m, dir } = project(BROKEN);
    expect(m.errors).toEqual([path.join(dir, 'BadAsm.sol'), path.join(dir, 'BadImport.sol')]);
    expect(m.details().map((d) => path.basename(d.name))).toEqual(['Ok.sol']);
    expect(m.totals().num.errors).toBe(2);
  });

  it('lists every failed file as a bullet in the report overview', async () => {
    silenceConsole();
    const { m, dir } = project(BROKEN);
    const report = await m.generateReportMarkdown();
    expect(report).toContain('The analysis finished with **`2`** errors');
    expect(report).toContain(`**Errors:**\n\n* ${path.join(dir, 'BadAsm.sol')}\n* ${path.join(dir, 'BadImport.sol')}`);
  });
});

describe('in-memory content', () => {
  it('analyzes an empty buffer instead of reading the path from disk', () => {
    const m = new SolidityMetricsContainer('t', { disableDoppelGanger: true, repoInfo: {} });
    m.analyzeFile('unsaved/Empty.sol', { content: '' });
    expect(m.details()[0].metrics.num.contractDefinitions).toBe(0);
  });
});

describe('external imports', () => {
  it('counts package imports per path and skips relative imports', async () => {
    const { m } = project({
      'A.sol':
        'pragma solidity ^0.8.0; import "@openzeppelin/contracts/access/Ownable.sol"; import "./B.sol"; contract A {}',
      'B.sol':
        'pragma solidity ^0.8.0; import "@openzeppelin/contracts/access/Ownable.sol"; import {X} from "solmate/src/X.sol"; contract B {}',
    });
    const imports = section(await m.generateReportMarkdown(), 't-package-imports');
    expect(imports).toContain('| @openzeppelin/contracts/access/Ownable.sol | 2 |');
    expect(imports).toContain('| solmate/src/X.sol | 1 |');
    expect(imports).not.toContain('B.sol');
  });
});

describe('doppelganger', () => {
  // test/fixtures/doppelganger/Context.sol is OpenZeppelin v3.0.0 Context, which the corpus knows
  const context = fs.readFileSync(path.join(FIXTURES, 'doppelganger', 'Context.sol'), 'utf-8');

  it('reports a known library contract as an exact doppelganger', async () => {
    const { m } = project({ 'Context.sol': context, 'Ok.sol': OK }, { doppelganger: true });
    const report = await m.generateReportMarkdown();
    const doppelgangers = section(report, 't-out-of-scope-doppelganger-contracts');
    expect(doppelgangers).toContain('Doppelganger Contracts: **`1`**');
    expect(doppelgangers).toMatch(
      /\| Context\.sol \| Context \| \(exact\) \[0\]\(https:\/\/github\.com\/OpenZeppelin\/openzeppelin-contracts\/blob\/v3\.0\.0\/contracts\/GSN\/Context\.sol\)/
    );
    expect(doppelgangers).not.toContain('| Ok.sol |');
  });

  it('marks the matching source unit in the scope table', async () => {
    const { m } = project({ 'Context.sol': context, 'Ok.sol': OK }, { doppelganger: true });
    const scope = section(await m.generateReportMarkdown(), 't-source-Units-in-Scope');
    const row = (name) => scope.split('\n').find((line) => line.includes(`| ${name} |`));
    expect(row('Context.sol')).toContain("<abbr title='doppelganger(Context)'>🔆</abbr>");
    expect(row('Ok.sol')).not.toContain('🔆');
  });
});

describe('compiler risk ratings', () => {
  // 1 = SMALL ... 6 = XXXXXX_LARGE; these feed the report's risk chart
  function summary(source) {
    const m = new SolidityMetricsContainer('t', { disableDoppelGanger: true, repoInfo: {} });
    m.analyzeFile('virtual/R.sol', { content: source });
    return m.details()[0].metrics.summary;
  }

  it('rates pre-0.5 compiler versions higher', () => {
    expect(summary('pragma solidity ^0.4.24; contract C {}').compilerVersion).toBe(2);
    expect(summary('pragma solidity 0.4.26; contract C {}').compilerVersion).toBe(2);
    expect(summary('pragma solidity ^0.8.0; contract C {}').compilerVersion).toBe(1);
  });

  it('rates compiler features by the number of experimental pragmas, lowest with none', () => {
    const ratings = [
      'pragma solidity ^0.8.0;',
      'pragma experimental ABIEncoderV2;',
      'pragma experimental ABIEncoderV2; pragma experimental SMTChecker;',
      'pragma experimental ABIEncoderV2; pragma experimental SMTChecker; pragma experimental "v0.5.0";',
    ].map((pragmas) => summary(`${pragmas} contract C {}`).compilerFeatures);
    expect(ratings[0]).toBe(1);
    // each additional experimental feature must not lower the rating
    for (let i = 1; i < ratings.length; i++) expect(ratings[i]).toBeGreaterThan(ratings[i - 1]);
  });
});
