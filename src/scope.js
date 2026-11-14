'use strict';
/**
 * @author github.com/tintinweb
 * @license MIT
 *
 * Resolves CLI input (scope files, glob patterns) to glob calls. Takes the
 * platform's `path` implementation as a parameter so tests can exercise the
 * win32 and posix behavior on any host.
 * */

const path = require('path');

/** The glob patterns listed in a scope file, one per line, resolved relative to the scope file. */
function scopeFileGlobs(scopeFile, content, pathImpl = path) {
  const dir = pathImpl.dirname(scopeFile);
  return content
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((globPattern) => pathImpl.join(dir, globPattern));
}

/**
 * Options for glob.sync() on the given platform. glob treats `\` as an escape
 * character on every platform, so on Windows the patterns `path.join` builds
 * (and globs typed with native separators) would match nothing.
 */
function globOptions(platform = process.platform) {
  return { windowsPathsNoEscape: platform === 'win32' };
}

module.exports = { scopeFileGlobs, globOptions };
