import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const root = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
if (process.argv.length !== 3) throw Error('Supply a new output directory.');
if (git('status', '--porcelain', '--', '.') !== '') throw Error('Commit the Scenario Coach source before packaging.');
const output = resolve(process.argv[2]);
const frontend = join(output, 'frontend');
const commit = git('rev-parse', 'HEAD');
const archiveTime = new Date(1980, 0, 1);
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
await mkdir(output);
execFileSync(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'build',
  '--base=./', '--outDir', frontend], { cwd: root, stdio: 'inherit' });

async function paths(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    result.push(...(entry.isDirectory() ? await paths(path) : [path]));
  }
  return result.sort();
}

for (const path of await paths(frontend)) {
  if (!/\.(html|js|css|png)$/.test(path)) throw Error('Unexpected frontend asset: ' + relative(frontend, path));
  if (/\.(html|js)$/.test(path) && /OPENAI_API_KEY|\/api\/scenario\/management-perspective|localhost|127\.0\.0\.1/.test(await readFile(path, 'utf8'))) {
    throw Error('Runtime JS contains a local-only integration: ' + relative(frontend, path));
  }
}
await mkdir(join(output, 'release'));
for (const name of ['readiness.md', 'runbook.md', 'backend-contract.json']) {
  await copyFile(join(root, 'release', name), join(output, 'release', name));
}
for (const name of ['package.json', 'package-lock.json']) await copyFile(join(root, name), join(output, name));
const artifacts = {};
const contents = {};
for (const path of await paths(output)) {
  const name = relative(output, path).replaceAll('\\', '/');
  const bytes = await readFile(path);
  artifacts[name] = { sha256: sha256(bytes), bytes: bytes.length };
  contents[name] = bytes;
}
const manifest = { version: '0.9.0', sourceCommit: commit, proposedTag: 'scenario-v0.9.0-rc.1', node: process.version,
  build: 'vite build --base=./', advisor: { availability: 'disabled', backend: 'unimplemented hosted contract' }, artifacts };
const metadata = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');
await writeFile(join(output, 'manifest.json'), metadata);
contents['manifest.json'] = metadata;
const zip = zipSync(contents, { mtime: archiveTime });
await writeFile(join(output, 'scenario-v0.9.0-rc.1.zip'), zip);
await writeFile(join(output, 'SHA256SUMS'), sha256(zip) + '  scenario-v0.9.0-rc.1.zip\n');
console.log(output, commit, sha256(zip));
