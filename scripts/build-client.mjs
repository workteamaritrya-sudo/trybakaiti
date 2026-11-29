import esbuild from 'esbuild';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';

const outDir = join(process.cwd(), 'public', 'assets');
mkdirSync(outDir, { recursive: true });

const entryPoints = [
  './src/client/public.ts',
  './src/client/checkout.ts',
  './src/client/passes.ts',
  './src/client/admin.ts',
  './src/client/customer-auth.ts',
  './src/client/scanner.ts',
];

const localResolvePlugin = {
  name: 'workspace-local-resolver',
  setup(build) {
    build.onResolve({ filter: /.*/ }, (args) => {
      if (args.path === 'qrcode') {
        return { path: join(process.cwd(), 'node_modules/qrcode/lib/browser.js'), namespace: 'workspace' };
      }
      if (args.path === 'jsqr') {
        return { path: join(process.cwd(), 'node_modules/jsqr/dist/jsQR.js'), namespace: 'workspace' };
      }
      if (args.path.startsWith('.') || args.path.startsWith('/')) {
        const base = resolve(args.resolveDir, args.path);
        const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.json`, join(base, 'index.ts'), join(base, 'index.js')];
        const file = candidates.find(existsSync);
        if (file) return { path: file, namespace: 'workspace' };
      }
      if (!args.path.startsWith('.') && !args.path.startsWith('/')) return { path: args.path, external: true };
      return undefined;
    });
    build.onLoad({ filter: /.*/, namespace: 'workspace' }, (args) => {
      const extension = extname(args.path);
      const loader = extension === '.json' ? 'json' : extension === '.tsx' ? 'tsx' : extension === '.ts' ? 'ts' : 'js';
      return { contents: readFileSync(args.path), loader, resolveDir: dirname(args.path) };
    });
  },
};

await Promise.all(entryPoints.map((sourcefile) => esbuild.build({
  stdin: {
    contents: readFileSync(sourcefile, 'utf8'),
    resolveDir: dirname(join(process.cwd(), sourcefile)),
    sourcefile: basename(sourcefile),
    loader: 'ts',
  },
  bundle: true,
  minify: true,
  sourcemap: false,
  format: 'iife',
  target: ['es2020'],
  outfile: join(outDir, `${basename(sourcefile, '.ts')}.js`),
  plugins: [localResolvePlugin],
  logLevel: 'info',
})));
