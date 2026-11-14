/**
 * report.test.mjs — generateReportMarkdown() content, run in process.
 *
 * The fixture project is copied into a temp directory named like a real macOS
 * folder (space, parentheses) and that directory is the basePath, so every
 * path in the report must come out relative. Numbers in the asserted rows are
 * the fixture's real counts; a change to sloc, nsloc or complexity scoring
 * shows up here as a diff in one row.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SolidityMetricsContainer } from '../src/metrics/metrics.js';

const FIXTURES = path.join(import.meta.dirname, 'fixtures');

let tmp;
let basePath;
let report;

function section(id) {
  const start = report.indexOf(`<span id=${id}>`);
  expect(start, `section ${id}`).toBeGreaterThan(-1);
  const next = report.indexOf('<span id=', start + 1);
  return report.slice(start, next === -1 ? undefined : next);
}

beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'solidity-metrics-'));
  basePath = path.join(tmp, 'My Audit (v2)') + path.sep;
  fs.cpSync(path.join(FIXTURES, 'project'), basePath, { recursive: true });

  const m = new SolidityMetricsContainer('fixture', {
    basePath,
    disableDoppelGanger: true,
    repoInfo: {},
  });
  m.analyze(path.join(basePath, 'Token.sol'));
  m.analyze(path.join(basePath, 'Base.sol'));
  report = await m.generateReportMarkdown();
});

afterAll(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('generateReportMarkdown', () => {
  it('titles the report with the container name', () => {
    expect(report).toContain('# Solidity Metrics for fixture');
  });

  it('never prints the basePath', () => {
    expect(report).not.toContain(basePath);
    expect(report).not.toContain(tmp);
  });

  it('lists each source unit with its counts, and the totals', () => {
    const scope = section('t-source-Units-in-Scope');
    expect(scope).toContain('| 📝📚🔍 | Token.sol | 2 | 1 | 35 | 32 | 25 | 1 | 25 |');
    expect(scope).toContain('| 📝🎨 | Base.sol | 2 | **** | 14 | 11 | 8 | 1 | 7 |');
    expect(scope).toContain('| 📝📚🔍🎨 | **Totals** | **4** | **1** | **49**  | **43** | **33** | **2** | **32** |');
  });

  it('lists the contracts nothing inherits from as deployable', () => {
    const deployable = section('t-deployable-contracts');
    expect(deployable).toContain('Total: 2');
    expect(deployable).toContain('`Token`');
    expect(deployable).toContain('`Helper`');
    expect(deployable).not.toContain('`Base`');
  });

  it('reports no excluded or duplicate source units', () => {
    expect(section('t-out-of-scope-excluded-source-units')).toContain('| None |');
    expect(section('t-out-of-scope-duplicate-source-units')).toContain('| None |');
  });

  it('counts components by kind', () => {
    expect(section('t-components')).toContain('| 2 | 1  | 1  | 1 |');
  });

  it('reports observed capabilities', () => {
    expect(section('t-capabilities')).toContain('| `^0.8.0` |  | `yes` | `yes` <br/>(1 asm blocks) |');
  });

  it('prints the SHA-1 of each source unit', () => {
    for (const name of ['Token.sol', 'Base.sol']) {
      const sha1 = crypto.createHash('sha1').update(fs.readFileSync(path.join(basePath, name))).digest('hex');
      expect(report).toContain(`| ${name} | ${sha1} |`);
    }
  });

  it('includes the surya contract summary with inheritance', () => {
    expect(report).toContain('| **Token** | Implementation | Base, IToken |||');
    expect(report).toContain('| **SafeMath** | Library |  |||');
    expect(report).toContain('| └ | deposit | Public ❗️ |  💵 |NO❗️ |');
  });
});
