import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** Returns the github-script source of a named step in a workflow file. */
export const inlineScript = (workflow: string, step: string) => {
  const source = readFileSync(new URL(`../workflows/${workflow}`, import.meta.url), 'utf8');
  const start = source.indexOf(`      - name: ${step}\n`);
  assert.notEqual(start, -1, `${workflow} must have a "${step}" step`);
  const block = source.slice(start).match(/^          script: \|\n((?: {12}[^\n]*\n|\n)+)/m)?.[1];
  assert.ok(block, `"${step}" in ${workflow} must have an inline script`);
  return block.replace(/^ {12}/gm, '');
};
