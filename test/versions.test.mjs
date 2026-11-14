/**
 * versions.test.mjs — metrics across Solidity language versions, 0.4 to 0.8.29.
 *
 * Each fixture in test/fixtures/versions uses the syntax its version introduced
 * or still allowed (0.4 named constructors and suicide, 0.6 try/catch and call
 * options, 0.8 custom errors and file-level functions, ...). The parser runs in
 * tolerant mode and never throws, so each fixture is first checked for syntax
 * errors directly; without that, a version the parser does not understand would
 * pass with silently wrong counts.
 *
 * The surya sections of the report (inheritance graph, call graph, contract
 * summary) go through surya's own bundled parser. Where that fails on newer
 * syntax, the test is marked `it.fails` and names the cause: it turns red once
 * surya handles the syntax, so the marker can be dropped.
 */

import fs from 'node:fs';
import path from 'node:path';
import parser from '@solidity-parser/parser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SolidityMetricsContainer } from '../src/metrics/metrics.js';

const DIR = path.join(import.meta.dirname, 'fixtures', 'versions');

const CAPABILITY_FLAGS = [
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
];

const VERSIONS = [
  {
    file: 'v0.4.sol',
    pragma: '^0.4.24',
    contracts: ['Legacy'],
    num: { contracts: 1, libraries: 0, interfaces: 0, abstract: 0, functionsPublic: 5, functionsPayable: 1, stateVars: 2 },
    // suicide, sha3, msg.sender.call.value(x)()
    capabilities: ['canReceiveFunds', 'destroyable', 'explicitValueTransfer', 'lowLevelCall', 'hashFuncs'],
    deployable: ['Legacy'],
  },
  {
    file: 'v0.5.sol',
    pragma: '^0.5.17',
    contracts: ['IVault', 'Math', 'Vault'],
    num: { contracts: 1, libraries: 1, interfaces: 1, abstract: 0, functionsPublic: 6, functionsPayable: 0, stateVars: 1 },
    // to.send(), keccak256, staticcall
    capabilities: ['explicitValueTransfer', 'lowLevelCall', 'hashFuncs'],
    experimental: ['ABIEncoderV2'],
    deployable: ['Vault'],
  },
  {
    file: 'v0.6.sol',
    pragma: '^0.6.12',
    contracts: ['Ownable', 'Child', 'Wallet'],
    num: { contracts: 2, libraries: 0, interfaces: 0, abstract: 1, functionsPublic: 8, functionsPayable: 2, stateVars: 1 },
    // receive/fallback, call{value: ...}, new Child{salt: ...}(), try/catch
    capabilities: ['canReceiveFunds', 'explicitValueTransfer', 'lowLevelCall', 'deploysContract', 'tryCatchBlocks'],
    deployable: ['Child', 'Wallet'],
  },
  {
    file: 'v0.7.sol',
    pragma: '^0.7.6',
    contracts: ['Proxy'],
    num: { contracts: 1, libraries: 0, interfaces: 0, abstract: 0, functionsPublic: 2, functionsPayable: 1, stateVars: 2, stateVarsPublic: 2 },
    // delegatecall{gas: ...}(...) without value, ecrecover
    capabilities: ['canReceiveFunds', 'lowLevelCall', 'delegateCall', 'ecrecover'],
    deployable: ['Proxy'],
  },
  {
    file: 'v0.8.sol',
    pragma: '^0.8.26',
    contracts: ['IReceiver', 'Modern'],
    num: { contracts: 1, libraries: 0, interfaces: 1, abstract: 0, functionsPublic: 5, functionsPayable: 0, stateVars: 2, assemblyBlocks: 1 },
    // memory-safe assembly, unchecked, call(abi.encodeCall(...))
    capabilities: ['assembly', 'lowLevelCall', 'uncheckedBlocks'],
    deployable: ['Modern'],
    suryaGaps: { callGraph: 'file-level functions crash surya.graph (reading addNode of null)' },
  },
  {
    file: 'v0.8.29.sol',
    pragma: '^0.8.29',
    contracts: ['Guarded'],
    num: { contracts: 1, libraries: 0, interfaces: 0, abstract: 0, functionsPublic: 1, functionsPayable: 0, stateVars: 2, stateVarsPublic: 1 },
    capabilities: [],
    deployable: ['Guarded'],
    suryaGaps: {
      inheritance: 'surya bundles @solidity-parser/parser 0.16, which rejects transient and layout at',
      callGraph: 'surya bundles @solidity-parser/parser 0.16, which rejects transient and layout at',
      summary: 'surya bundles @solidity-parser/parser 0.16, which rejects transient and layout at',
    },
  },
];

function analyze(...files) {
  const m = new SolidityMetricsContainer('versions', {
    basePath: DIR + path.sep,
    disableDoppelGanger: true,
    repoInfo: {},
  });
  for (const file of files) m.analyze(path.join(DIR, file));
  return m;
}

// surya reports its failures with console.error and returns nothing
function quietly(fn) {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  return fn();
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe.each(VERSIONS)('Solidity $pragma ($file)', (v) => {
  const suryaIt = (gap) => (gap ? it.fails : it);

  it('parses without syntax errors', () => {
    const ast = parser.parse(fs.readFileSync(path.join(DIR, v.file), 'utf-8'), { loc: false, tolerant: true });
    expect(ast.errors ?? []).toEqual([]);
  });

  it('records the pragma and experimental features', () => {
    const { capabilities } = analyze(v.file).details()[0].metrics;
    expect(capabilities.solidityVersions).toEqual([v.pragma]);
    expect(capabilities.experimental).toEqual(v.experimental ?? []);
  });

  it('counts contracts, functions and state variables', () => {
    expect(analyze(v.file).details()[0].metrics.num).toMatchObject(v.num);
  });

  it('detects exactly the capabilities the source uses', () => {
    const { capabilities } = analyze(v.file).details()[0].metrics;
    const detected = CAPABILITY_FLAGS.filter((flag) => capabilities[flag]);
    expect(detected.sort()).toEqual([...v.capabilities].sort());
  });

  it('lists the deployable contracts', () => {
    expect(analyze(v.file).totals().other.deployableContracts.sort()).toEqual([...v.deployable].sort());
  });

  suryaIt(v.suryaGaps?.inheritance)('renders the surya inheritance graph', () => {
    const graph = quietly(() => analyze(v.file).getDotGraphs()['#surya-inheritance']);
    for (const name of v.contracts) expect(graph).toContain(`"${name}"`);
  });

  suryaIt(v.suryaGaps?.callGraph)('renders the surya call graph', () => {
    const graph = quietly(() => analyze(v.file).getDotGraphs()['#surya-callgraph']);
    expect(graph).toContain('digraph');
    for (const name of v.contracts) expect(graph).toContain(name);
  });

  suryaIt(v.suryaGaps?.summary)('lists every contract in the surya contract summary', async () => {
    const report = await quietly(() => analyze(v.file).generateReportMarkdown());
    for (const name of v.contracts) expect(report).toContain(`| **${name}** |`);
  });
});

describe('a project mixing all versions', () => {
  const files = VERSIONS.map((v) => v.file);

  it('collects every pragma in totals', () => {
    const versions = analyze(...files).totals().totals.capabilities.solidityVersions;
    expect([...versions].sort()).toEqual(VERSIONS.map((v) => v.pragma).sort());
  });

  it('sums contracts of every kind across versions', () => {
    const { num } = analyze(...files).totals().totals;
    const sum = (key) => VERSIONS.reduce((acc, v) => acc + v.num[key], 0);
    expect(num).toMatchObject({
      contracts: sum('contracts'),
      libraries: sum('libraries'),
      interfaces: sum('interfaces'),
      abstract: sum('abstract'),
      logicContracts: sum('contracts') + sum('libraries') + sum('abstract'),
    });
  });

  it('renders the report for the mixed project', async () => {
    const report = await quietly(() => analyze(...files).generateReportMarkdown());
    for (const v of VERSIONS) expect(report).toContain(`| ${v.file} |`);
    expect(report).toContain('Total: 7');
  });
});
