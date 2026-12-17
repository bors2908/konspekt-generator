import { chmod, copyFile, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const { name, version, engines, dependencies } = JSON.parse(
  await readFile(new URL('package.json', root), 'utf8'),
);
const output = new URL('dist-node/', root);
const manifest = {
  name,
  version,
  private: true,
  type: 'module',
  engines,
  exports: { '.': { types: './core/index.d.ts', import: './core/index.js' } },
  bin: { konspekt: './cli/index.js' },
  files: ['core', 'cli/index.js'],
  dependencies: {
    '@pdf-lib/fontkit': dependencies['@pdf-lib/fontkit'],
    'pdf-lib': dependencies['pdf-lib'],
  },
};

await Promise.all([
  writeFile(new URL('package.json', output), `${JSON.stringify(manifest, null, 2)}\n`),
  copyFile(new URL('README.md', root), new URL('README.md', output)),
  chmod(new URL('cli/index.js', output), 0o755),
]);
