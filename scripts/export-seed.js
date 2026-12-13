// Writes the built-in library (src/db/seed.ts) as JSON for scripts/fitnotes-to-forge.py.
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const src = fs.readFileSync(path.join(__dirname, '../src/db/seed.ts'), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', 'require', js)(mod, mod.exports, () => ({}));
process.stdout.write(JSON.stringify({ categories: mod.exports.SEED_CATEGORIES, exercises: mod.exports.SEED_EXERCISES }));
