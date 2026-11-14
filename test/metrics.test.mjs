/**
 * metrics.test.mjs — SolidityMetricsContainer analysis, per-file details and totals.
 *
 * Runs the real parser over small fixtures in test/fixtures/project. Doppelganger
 * is disabled: it fingerprints against a bundled corpus and adds nothing to what
 * these tests assert.
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SolidityMetricsContainer } from '../src/metrics/metrics.js';

const FIXTURES = path.join(import.meta.dirname, 'fixtures');
const TOKEN = path.join(FIXTURES, 'project', 'Token.sol');
const BASE = path.join(FIXTURES, 'project', 'Base.sol');

function container() {
  return new SolidityMetricsContainer('test', {
    basePath: '',
    disableDoppelGanger: true,
    repoInfo: {},
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('analyze', () => {
  it('skips files without a .sol extension', () => {
    const m = container();
    m.analyze(path.join(FIXTURES, 'project', 'scope.txt'));
    expect(m.seenFiles).toEqual([]);
    expect(m.metrics).toEqual([]);
  });

  it('reads the file from disk when no options are passed', () => {
    const m = container();
    m.analyze(TOKEN);
    expect(m.seenFiles).toEqual([TOKEN]);
    expect(m.details()[0].name).toBe(TOKEN);
  });

  it('parses options.content instead of reading the path', () => {
    const m = container();
    const readSpy = vi.spyOn(fs, 'readFileSync');
    m.analyzeFile('virtual/Only.sol', {
      content: 'pragma solidity ^0.8.0; contract Only {}',
    });
    expect(readSpy).not.toHaveBeenCalled();
    expect(m.details()[0].name).toBe('virtual/Only.sol');
    expect(m.details()[0].metrics.num.contracts).toBe(1);
  });

  it('forwards options from analyze() to analyzeFile()', () => {
    const m = container();
    m.analyze('virtual/Lib.sol', { content: 'pragma solidity ^0.8.0; library L {}' });
    expect(m.details()[0].metrics.num.libraries).toBe(1);
  });

  it('analyzes a file with syntax errors in tolerant mode without recording an error', () => {
    // SolidityFileMetrics.parse runs the parser with tolerant: true, so a broken
    // function head still yields a contract definition instead of a ParserError.
    const m = container();
    m.analyzeFile(path.join(FIXTURES, 'invalid.sol'));
    expect(m.errors).toEqual([]);
    expect(m.details()[0].metrics.num.contracts).toBe(1);
  });

  it('flags a source unit with identical content as a duplicate', () => {
    const m = container();
    const content = fs.readFileSync(BASE, 'utf-8');
    m.analyzeFile('a/Base.sol', { content });
    m.analyzeFile('b/Base.sol', { content });
    expect(m.seenDuplicates).toEqual(['b/Base.sol']);
    expect(m.totals().num.duplicates).toBe(1);
  });
});

describe('per-file counts', () => {
  it('counts each contract kind in a file', () => {
    const m = container();
    m.analyze(TOKEN);
    const { num } = m.details()[0].metrics;
    expect(num).toMatchObject({
      contractDefinitions: 3,
      contracts: 1,
      libraries: 1,
      interfaces: 1,
      abstract: 0,
      imports: 1,
      functionsPayable: 1,
      assemblyBlocks: 1,
      stateVars: 2,
      stateVarsPublic: 1,
    });
  });

  it('counts contracts, libraries and abstract contracts as logic contracts, not interfaces', () => {
    const m = container();
    m.analyze(TOKEN); // 1 contract, 1 library, 1 interface
    m.analyze(BASE); // 1 contract, 1 abstract
    const [token, base] = m.details();
    expect(token.metrics.num.logicContracts).toBe(2);
    expect(base.metrics.num.logicContracts).toBe(2);
  });
});

describe('capabilities', () => {
  // Everything.sol triggers each detector once; Plain.sol triggers none, so a
  // detector that always fires fails the second test.
  function capabilities(name) {
    const m = container();
    m.analyze(path.join(FIXTURES, 'capabilities', name));
    return m.details()[0].metrics.capabilities;
  }

  it('detects each capability', () => {
    const c = capabilities('Everything.sol');
    expect(c.solidityVersions).toEqual(['^0.8.0']);
    expect(c.experimental).toEqual(['ABIEncoderV2']);
    expect(c.assembly).toBe(true);
    expect(c.canReceiveFunds).toBe(true);
    expect(c.destroyable).toBe(true);
    // an || of AST counts, so it is the count of the first hit, not a boolean
    expect(c.explicitValueTransfer).toBeTruthy();
    expect(c.lowLevelCall).toBe(true);
    expect(c.delegateCall).toBe(true);
    expect(c.hashFuncs).toBe(true);
    expect(c.ecrecover).toBe(true);
    expect(c.deploysContract).toBe(true);
    expect(c.tryCatchBlocks).toBe(true);
    expect(c.uncheckedBlocks).toBe(true);
  });

  it('detects none of them in a contract that uses none', () => {
    const c = capabilities('Plain.sol');
    expect(c.solidityVersions).toEqual(['0.8.20']);
    expect(c.experimental).toEqual([]);
    for (const key of [
      'assembly',
      'canReceiveFunds',
      'destroyable',
      'explicitValueTransfer',
      'lowLevelCall',
      'delegateCall',
      'hashFuncs',
      'ecrecover',
      'deploysContract',
      'tryCatchBlocks',
      'uncheckedBlocks',
    ]) {
      expect(c[key], key).toBeFalsy();
    }
  });

  // Solidity >=0.6 call options parse as a NameValueExpression around the callee.
  function analyzeSnippet(body) {
    const m = container();
    m.analyzeFile('virtual/Snippet.sol', {
      content: `pragma solidity ^0.8.0; contract C {} contract P { function f(address t) external { ${body} } }`,
    });
    return m.metrics[0].metrics;
  }

  it('detects ETH sent with call{value: ...} as a low-level call and a value transfer', () => {
    const metrics = analyzeSnippet('(bool ok, ) = t.call{value: 1}(""); require(ok);');
    expect(metrics.capabilities.lowLevelCall).toBe(true);
    expect(metrics.capabilities.explicitValueTransfer).toBeTruthy();
    // same key as the pre-0.6 t.call.value(1)("") syntax
    expect(metrics.ast['FunctionCall:Name:call.value']).toBe(1);
  });

  it('detects ETH sent with the pre-0.6 call.value(...)() syntax', () => {
    const m = container();
    m.analyzeFile('virtual/Old.sol', {
      content: 'pragma solidity ^0.5.0; contract P { function f(address t) external { t.call.value(1)(""); } }',
    });
    const { capabilities } = m.metrics[0].metrics;
    expect(capabilities.lowLevelCall).toBe(true);
    expect(capabilities.explicitValueTransfer).toBeTruthy();
  });

  it('does not treat internal functions named like low-level calls as low-level calls', () => {
    const m = container();
    m.analyzeFile('virtual/Names.sol', {
      content: `pragma solidity ^0.8.0; contract C {
        function call(uint256 a) internal {}
        function delegatecall(uint256 a) internal {}
        function staticcall(uint256 a) internal {}
        function f() external { call(1); delegatecall(2); staticcall(3); }
      }`,
    });
    const { capabilities } = m.metrics[0].metrics;
    expect(capabilities.lowLevelCall).toBe(false);
    expect(capabilities.delegateCall).toBe(false);
  });

  it('detects low-level calls made from inline assembly', () => {
    const asm = (op) =>
      analyzeSnippet(`assembly { let ok := ${op}(gas(), t, 0, 0, 0, 0) }`).capabilities;
    expect(asm('staticcall')).toMatchObject({ lowLevelCall: true, delegateCall: false });
    expect(asm('delegatecall')).toMatchObject({ lowLevelCall: true, delegateCall: true });
  });

  it('keeps low-level calls in totals across files', () => {
    const m = container();
    m.analyzeFile('virtual/A.sol', {
      content: 'pragma solidity ^0.8.0; contract A { function f(address t) external { t.delegatecall(""); } }',
    });
    m.analyzeFile('virtual/B.sol', { content: 'pragma solidity ^0.8.0; contract B {}' });
    const { capabilities } = m.totals().totals;
    expect(capabilities.lowLevelCall).toBe(true);
    expect(capabilities.delegateCall).toBe(true);
  });

  it('detects call{gas: ...} as a low-level call but not a value transfer', () => {
    const metrics = analyzeSnippet('(bool ok, ) = t.call{gas: 5000}(""); require(ok);');
    expect(metrics.capabilities.lowLevelCall).toBe(true);
    expect(metrics.capabilities.explicitValueTransfer).toBeFalsy();
  });

  it('detects new C{salt: ...}() as a contract deployment', () => {
    const metrics = analyzeSnippet('new C{salt: bytes32(0)}();');
    expect(metrics.capabilities.deploysContract).toBe(true);
  });
});

describe('complexity', () => {
  it('scores a contract with branches, calls and assembly higher than a plain one', () => {
    const m = container();
    m.analyze(path.join(FIXTURES, 'capabilities', 'Everything.sol'));
    m.analyze(path.join(FIXTURES, 'capabilities', 'Plain.sol'));
    const [everything, plain] = m.details().map((d) => d.metrics.complexity.perceivedNaiveScore);
    expect(everything).toBe(48);
    expect(plain).toBe(4);
  });

  it('averages per file in totals()', () => {
    const m = container();
    m.analyze(path.join(FIXTURES, 'capabilities', 'Everything.sol'));
    m.analyze(path.join(FIXTURES, 'capabilities', 'Plain.sol'));
    const { totals, avg } = m.totals();
    expect(totals.complexity.perceivedNaiveScore).toBe(52);
    expect(avg.complexity.perceivedNaiveScore).toBe(26);
    expect(avg.num.contracts).toBe(1.5);
  });
});

describe('details', () => {
  it('returns one plain object per analyzed file, without the raw AST counters', () => {
    const m = container();
    m.analyze(TOKEN);
    m.analyze(BASE);
    const details = m.details();
    expect(details.map((d) => d.name)).toEqual([TOKEN, BASE]);
    expect(Object.keys(details[0].metrics).sort()).toEqual(
      ['capabilities', 'complexity', 'nsloc', 'num', 'other', 'sloc', 'summary'].sort()
    );
    expect(details[0].metrics.ast).toBeUndefined();
  });

  it('serializes to JSON', () => {
    const m = container();
    m.analyze(TOKEN);
    const roundTripped = JSON.parse(JSON.stringify(m.details()));
    expect(roundTripped[0].metrics.num.contracts).toBe(1);
    expect(roundTripped[0].metrics.capabilities.assembly).toBe(true);
  });
});

describe('totals', () => {
  it('sums counts across files, including logicContracts', () => {
    const m = container();
    m.analyze(TOKEN);
    m.analyze(BASE);
    const totals = m.totals();
    expect(totals.num).toMatchObject({ sourceUnits: 2, metrics: 2, duplicates: 0, errors: 0 });
    expect(totals.totals.num).toMatchObject({
      contracts: 2,
      libraries: 1,
      interfaces: 1,
      abstract: 1,
      logicContracts: 4,
    });
  });

  it('lists only contracts that nothing inherits from as deployable', () => {
    const m = container();
    m.analyze(TOKEN);
    m.analyze(BASE);
    expect(m.totals().other.deployableContracts.sort()).toEqual(['Helper', 'Token']);
  });
});
