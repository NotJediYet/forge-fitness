// Cross-platform wrapper: `npm run fitnotes -- <FitNotes_Backup.fitnotes> <output.json>`
// Exports the built-in library to a temp file, then runs the Python converter (Python 3 needed).
const { spawnSync, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('Usage: npm run fitnotes -- <FitNotes_Backup.fitnotes> <Forge_Backup.json>');
  process.exit(1);
}
const seedFile = path.join(os.tmpdir(), 'forge-seed.json');
fs.writeFileSync(seedFile, execFileSync(process.execPath, [path.join(__dirname, 'export-seed.js')]));

const candidates = process.platform === 'win32' ? ['py', 'python', 'python3'] : ['python3', 'python'];
for (const python of candidates) {
  const args = [...(python === 'py' ? ['-3'] : []), '-I', path.join(__dirname, 'fitnotes-to-forge.py'), input, seedFile, output];
  const result = spawnSync(python, args, { stdio: 'inherit' });
  if (result.error && result.error.code === 'ENOENT') continue;
  process.exit(result.status ?? 1);
}
console.error('Python 3 was not found. Install it from https://www.python.org/ and try again.');
process.exit(1);
