import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, transformWithOxc } from 'vite';
import react from '@vitejs/plugin-react';

const root = path.dirname(fileURLToPath(import.meta.url));
const srcDir = `${path.join(root, 'src')}${path.sep}`;
// `homepage` is https://rilaksekai.com/, so CRA resolved PUBLIC_URL to ''.
const PUBLIC_URL = '';
// Same floor as sekai-statics (Vite 7 defaults); covers browserslist's Chrome 109 / iOS 16.6.
const BUILD_TARGET = ['chrome107', 'edge107', 'firefox104', 'safari16'];

// CRA allowed JSX in .js files. Vite's Oxc transform only parses JSX in .jsx/.tsx,
// so compile src/**/*.js as JSX before it; the React plugin then adds Fast Refresh.
function jsxInJs() {
  let jsx;
  return {
    name: 'prsk-calc:jsx-in-js',
    enforce: 'pre',
    configResolved(config) {
      const development = !config.isProduction;
      jsx = { runtime: 'automatic', development, refresh: config.command === 'serve' && development && config.server.hmr !== false };
    },
    async transform(code, id) {
      const file = id.split('?')[0];
      if (!file.endsWith('.js') || !file.startsWith(srcDir)) return null;
      const result = await transformWithOxc(code, file, { lang: 'jsx', jsx, sourcemap: true });
      return { code: result.code, map: result.map, moduleType: 'js' };
    },
  };
}

// Keep public/index.html's CRA placeholders working after moving it to the project root.
function publicUrlHtml() {
  return {
    name: 'prsk-calc:public-url-html',
    transformIndexHtml: html => html.replaceAll('%PUBLIC_URL%', PUBLIC_URL),
  };
}

export default defineConfig(({ mode }) => {
  // Like CRA: .env, .env.local, .env.[mode] and shell variables, REACT_APP_* only.
  const env = loadEnv(mode, root, 'REACT_APP_');
  const define = { 'process.env.PUBLIC_URL': JSON.stringify(PUBLIC_URL) };
  for (const [key, value] of Object.entries(env)) define[`process.env.${key}`] = JSON.stringify(value);
  // Unset REACT_APP_* variables read as undefined instead of throwing on `process`.
  define['process.env'] = '{}';

  return {
    base: '/',
    envPrefix: 'REACT_APP_',
    plugins: [jsxInJs(), react(), publicUrlHtml()],
    define,
    optimizeDeps: { rolldownOptions: { moduleTypes: { '.js': 'jsx' } } },
    server: { port: 3000, host: '0.0.0.0' },
    preview: { port: 3000 },
    build: {
      outDir: 'build',
      // `/static/*` is the immutable-cache path in public/_headers.
      assetsDir: 'static',
      target: BUILD_TARGET,
      sourcemap: false,
    },
    test: {
      globals: true,
      environment: 'node',
      include: ['src/**/*.test.js'],
    },
  };
});
