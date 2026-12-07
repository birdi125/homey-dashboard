import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const AUTH = path.resolve('../ext/lasne_aula-mcp/packages/aula-auth/src');
const alias = {
  name: 'alias',
  setup(b) {
    b.onResolve({ filter: /^node:buffer$/ }, () => ({ path: path.resolve('src/shims/buffer.ts') }));
    b.onResolve({ filter: /^node:(fs\/promises|path|os|child_process)$/ }, () => ({ path: path.resolve('src/shims/empty.ts') }));
    b.onResolve({ filter: /^@aula-mcp\/aula-auth$/ }, () => ({ path: AUTH + '/index.ts' }));
    b.onResolve({ filter: /^cheerio$/ }, () => ({ path: path.resolve('node_modules/cheerio/dist/esm/slim.js') }));
    b.onResolve({ filter: /\/crypto\.ts$/ }, (a) => (a.resolveDir === AUTH ? { path: path.resolve('src/shims/crypto.ts') } : undefined));
  },
};
const r = await esbuild.build({
  entryPoints: ['src/aula-homey.ts'],
  bundle: true,
  format: 'iife',
  globalName: '__aula',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  conditions: ['import', 'default'],
  target: 'es2020',
  minify: true,
  legalComments: 'none',
  nodePaths: [path.resolve('node_modules')],
  inject: ['src/shims/inject.ts'],
  plugins: [alias],
  write: false,
  logLevel: 'warning',
});
const banner = '/* Aula til Homey. Indeholder kode fra aula-mcp (MIT), tough-cookie (BSD-3), cheerio (MIT), @noble/hashes + @noble/ciphers (MIT), core-js (MIT). */\n';
const code = banner + r.outputFiles[0].text + '\nreturn __aula;\n';
fs.writeFileSync('dist/aula-homey.js', code);
console.log('bytes', code.length, 'sha256', crypto.createHash('sha256').update(code).digest('hex'));
