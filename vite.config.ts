import { defineConfig, type Plugin } from 'vite';

/** Puts the script and styles inside the HTML, so it opens with a double-click. */
function singleFile(name: string): Plugin {
  return {
    name: 'single-file',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = Object.values(bundle).find((f) => f.fileName.endsWith('.html'));
      if (!page || page.type !== 'asset') return;
      let html = String(page.source);
      let script = '';
      for (const [name, file] of Object.entries(bundle)) {
        if (file === page) continue;
        if (file.type === 'chunk') script += file.code;
        else if (name.endsWith('.css')) html = html.replace('</head>', () => `<style>${file.source}</style></head>`);
        delete bundle[name];
      }
      html = html.replace(/<script type="module"[^>]*><\/script>/, '').replace(/<link rel="stylesheet"[^>]*>/, '');
      html = html.replace('</body>', () => `<script>${script.replaceAll('</script', '<\\/script')}</script></body>`);
      page.source = html;
      page.fileName = name;
    },
  };
}

// `npm run standalone` makes the pixel version, `npm run standalone:3d` the 3D one.
export default defineConfig(({ mode }) => {
  const alone = mode.startsWith('standalone');
  const old = mode.endsWith('3d');
  return {
    base: './',
    build: alone
      ? {
          outDir: 'standalone',
          emptyOutDir: false,
          assetsInlineLimit: () => true,
          cssCodeSplit: false,
          modulePreload: false,
          chunkSizeWarningLimit: 3000,
          rollupOptions: { input: old ? '3d.html' : 'index.html', output: { format: 'iife' } },
        }
      : { chunkSizeWarningLimit: 1200 },
    plugins: alone ? [singleFile(old ? 'play.html' : 'play-pixel.html')] : [],
  };
});
