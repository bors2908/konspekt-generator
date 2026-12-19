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
  files: ['core', 'cli'],
  dependencies: Object.fromEntries([
    '@mathjax/mathjax-newcm-font', '@mathjax/src', '@pdf-lib/fontkit', '@resvg/resvg-js',
    '@xmldom/xmldom', 'pdf-lib', 'pngjs', 'remark-math', 'remark-parse', 'svg-pathdata', 'unified',
  ].map(name => [name, dependencies[name]])),
};

await Promise.all([
  writeFile(new URL('package.json', output), `${JSON.stringify(manifest, null, 2)}\n`),
  copyFile(new URL('README.md', root), new URL('README.md', output)),
  chmod(new URL('cli/index.js', output), 0o755),
]);
