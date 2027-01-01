import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const stage = path.join(root, '.production-package');
const bundleRoot = path.join(stage, '2027-greet');
const output = path.join(root, '2027-greet-production.zip');
await rm(stage, { recursive: true, force: true });
await mkdir(bundleRoot, { recursive: true });

// Include all project-owned source and operational files, but not git history,
// installed dependencies, caches, or the generated archive itself.
for (const item of [
  'src', 'scripts', '.github', 'deploy', 'index.html', 'package.json',
  'package-lock.json', 'tsconfig.json', 'vite.config.ts', 'README.md',
  'LICENSE', '.gitignore', 'netlify.toml',
]) {
  await cp(path.join(root, item), path.join(bundleRoot, item), { recursive: true });
}
await mkdir(path.join(bundleRoot, 'dist'), { recursive: true });
await writeFile(path.join(bundleRoot, 'dist/index.html'), await readFile(path.join(root, 'dist/index.html')));
await writeFile(path.join(bundleRoot, 'DEPLOY.txt'), `2027 Greet — full source and production bundle\n\nThis archive includes the complete project source, MIT license, npm lockfile, CI/dependency-update workflows, deployment configuration, scripts, documentation, and built single-file site at dist/index.html.\n\nTo develop: install Node.js 22, extract this archive, run npm ci, then npm run dev.\nTo verify: run npm run check and npm audit --audit-level=high.\nTo rebuild the deployable site: run npm run build.\n\nFor static hosting, publish the dist/ directory. The prebuilt dist/index.html is ready to upload as-is.\n`);
await rm(output, { force: true });
execFileSync('zip', ['-q', '-r', output, '2027-greet'], { cwd: stage });
await rm(stage, { recursive: true, force: true });
console.log(`Created full source package ${path.basename(output)}`);
