[<img width="200" alt="get in touch with Consensys Diligence" src="https://user-images.githubusercontent.com/2865694/56826101-91dcf380-685b-11e9-937c-af49c2510aa0.png">](https://diligence.consensys.net)<br/>
<sup>
[[  🌐  ](https://diligence.consensys.net)  [  📩  ](https://github.com/ConsenSys/vscode-solidity-metrics/blob/master/mailto:diligence@consensys.net)  [  🔥  ](https://consensys.github.io/diligence/)]
</sup><br/><br/>


# Solidity Code Metrics

[🌐](https://www.npmjs.com/package/solidity-code-metrics) `npm install solidity-code-metrics` 

The number-crunching enginge behind 📊[tintinweb.solidity-metrics](https://marketplace.visualstudio.com/items?itemName=tintinweb.solidity-metrics).

![vscode-solidity-metrics3](https://user-images.githubusercontent.com/2865694/78451004-0252de00-7683-11ea-93d7-4c5dc436a14b.gif)

## Example

### CLI

To use the CLI from the compiled sources you can do:

```sh
node ./src/cli.js <path to solidity file(s)>
``` 

It is however more useful to install solidity-metrics globally and call it from any directory:

```sh
npm install -g solidity-code-metrics
solidity-code-metrics myfile1.sol myfile2.sol
```

By default, the cli outputs to the console, you can however store the output in a file rather easily (both markdown and html are supported):

```sh
solidity-code-metrics myfile.sol > metrics.md
solidity-code-metrics myfile.sol --html > metrics.html
```


### Library

Requires Node.js 20 or >=22.

```js

const {SolidityMetricsContainer} = require('solidity-code-metrics');

let options = {
    basePath:"",
    inputFileGlobExclusions:undefined,
    inputFileGlob: undefined,
    inputFileGlobLimit: undefined,
    debug:false,
    disableDoppelGanger: false, // true skips matching contracts against known libraries (faster)
    repoInfo: {
        branch: undefined,
        commit: undefined,
        remote: undefined
    }    
}

let metrics = new SolidityMetricsContainer("metricsContainerName", options);


// analyze files
metrics.analyze(path_to_solidity_file);
// ...
metrics.analyze(path_to_solidity_file_N);
// analyze a source string instead of reading the file (e.g. an unsaved editor buffer).
// totals() and details() use the string; generateReportMarkdown() and getDotGraphs()
// still read the path from disk for their surya sections.
metrics.analyze("contracts/Token.sol", { content: solidity_source_string });

// output
console.log(metrics.totals());
// per-file metrics: [{ name, metrics: { sloc, nsloc, complexity, summary, num, capabilities, other } }]
// other.doppelganger holds pending Promises unless disableDoppelGanger is set
console.log(metrics.details());
metrics.generateReportMarkdown().then(text => console.log(text));
// or let text = await metrics.generateReportMarkdown();

// paths relative to basePath; both accept `\` and `/` separators
metrics.relativePath("/project/contracts/Token.sol");   // "contracts/Token.sol" (basePath "/project/")
metrics.toRelativeGlob("C:\\project\\contracts");      // "contracts" (basePath "C:\\project/"), always `/`-separated
```

## Development

```sh
npm ci
npm test        # vitest: library tests and CLI end-to-end tests
```
