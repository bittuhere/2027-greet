import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
assert.match(html, /<title>Happy New Year from Anurag<\/title>/, 'page title is present');
assert.match(html, /<div id="root"><\/div>/, 'React mount point is present');
assert.match(html, /Happy New Year to everyone, everywhere/, 'no-script fallback is present');
assert.match(html, /<script type="module"[^>]*>[\s\S]*?<\/script>/, 'application JavaScript is inlined');
assert.match(html, /<style>/, 'application styles are inlined');
assert.doesNotMatch(html, /(?:src|href)="\/src\//, 'source files are not referenced in production');
console.log('Production bundle smoke test passed.');
