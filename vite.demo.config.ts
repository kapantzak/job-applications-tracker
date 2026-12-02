// The website demo build (SOW-0067): the real UI served under /demo/, with src/ui/demo/client.ts in place of
// the API client. It writes demo-dist/, which package.json `files` never lists, so npm cannot ship it
// (decision 6A); `npm run build:demo` then records the demo data into it.
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig, normalizePath, type Plugin } from 'vite';
import app from './vite.config.js';

// Vite ids use forward slashes on every platform.
const realClient = normalizePath(fileURLToPath(new URL('./src/ui/api/client.ts', import.meta.url)));
const demoClient = normalizePath(fileURLToPath(new URL('./src/ui/demo/client.ts', import.meta.url)));

// Every import that resolves to the real client gets the demo client, except the demo client's own
// import of it (for ApiError and the types). A build where no import was swapped fails, because the
// demo would then call an API that does not exist.
function swapClient(): Plugin {
  let swapped = 0;
  return {
    name: 'demo-client',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || normalizePath(importer) === demoClient) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!resolved || normalizePath(resolved.id) !== realClient) return null;
      swapped++;
      return demoClient;
    },
    buildEnd(error) {
      if (!error && swapped === 0) this.error('demo-client: no import of src/ui/api/client.ts was replaced');
    },
  };
}

const DESCRIPTION =
  'Try Job Applications Tracker in your browser with invented data: profiles, jobs, applications, Gmail proposals and runs.';

function demoHead(): Plugin {
  return {
    name: 'demo-head',
    transformIndexHtml(html) {
      const title = '<title>Job Applications Tracker</title>';
      if (!html.includes(title)) throw new Error(`demo-head: src/ui/index.html has no ${title}`);
      return html.replace(
        title,
        `<title>Demo · Job Applications Tracker</title>\n    <meta name="description" content="${DESCRIPTION}" />`,
      );
    },
  };
}

export default mergeConfig(
  app,
  defineConfig({
    mode: 'demo',
    base: '/demo/',
    plugins: [swapClient(), demoHead()],
    build: { outDir: '../../demo-dist', emptyOutDir: true },
  }),
);
