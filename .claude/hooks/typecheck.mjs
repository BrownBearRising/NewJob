// PostToolUse-Hook: nach Änderungen an .ts/.tsx (ohne Tests) die Typprüfung laufen lassen.
// Fehler gehen per Exit-Code 2 an Claude zurück; ohne Fehler bleibt der Hook still.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const file = JSON.parse(readFileSync(0, 'utf8')).tool_input?.file_path ?? '';
if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) process.exit(0);

const root = join(import.meta.dirname, '..', '..');
const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc');
if (!existsSync(tsc)) process.exit(0); // Abhängigkeiten noch nicht installiert (npm ci)

try {
  execFileSync(process.execPath, [tsc, '--noEmit', '-p', root], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
} catch (e) {
  const out = `${e.stdout ?? ''}${e.stderr ?? ''}`.trim().split('\n').slice(0, 20).join('\n');
  process.stderr.write(`Typprüfung fehlgeschlagen (tsc --noEmit):\n${out}\n`);
  process.exit(2);
}
