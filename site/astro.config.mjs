import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { Features } from 'lightningcss';
import { satteri, satteriHeadingIdsPlugin } from '@astrojs/markdown-satteri';
import { monacoStyleAliases } from './lib/monaco-styles.mjs';
import preact from '@astrojs/preact';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import astroExpressiveCode from 'astro-expressive-code';
import siteBuild from './integrations/site-build.mjs';
import themeFromUrl from './integrations/theme-from-url.mjs';
import { unwrapImages, unwrapJsxParagraphs, headingLinks, wrapTables } from './lib/satteri-plugins.mjs';

export default defineConfig({
  site: 'https://anta.design',
  compressHTML: true,
  devToolbar: { enabled: false },
  vite: {
    optimizeDeps: { exclude: ['@hegeldev/hegel', '@hegeldev/hegel/generators'] },
    // Keep grouped ::part() selectors out of :is(), where browsers discard them.
    css: { lightningcss: { exclude: Features.IsSelector } },
    build: { target: 'es2022' },
    resolve: { alias: {
      ...monacoStyleAliases,
      // Root-level fixtures use the site's Plot dependency without a root/Plot cycle.
      '@antadesign/plot': fileURLToPath(new URL('../plot/dist', import.meta.url)),
    } },
    server: {
      proxy: {
        '/api/search-answer': {
          target: `http://127.0.0.1:${process.env.ANTA_SEARCH_DEV_PORT || '8788'}`,
          configure(proxy) {
            proxy.on('proxyReq', (proxyRequest, request) => {
              // Wrangler changes the request host to its own port. Validate the
              // browser origin here before omitting it from the local hop.
              if (request.headers.origin === `http://${request.headers.host}`) {
                proxyRequest.removeHeader('Origin')
              }
            })
          },
        },
      },
    },
  },
  // ClientRouter enables this implicitly. Keep the policy explicit: hovering
  // or focusing an internal link downloads its document before activation.
  // public/_headers requires revalidation before cached documents are reused,
  // so navigation can pick up deployments without a stale freshness window.
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  // Stickers moved from the "Sticker" component page to the Packages section
  // (route /sticker/ → /stickers/). Keep the old URL resolving for external links.
  // The per-tone colors pages collapsed into the single /colors/ page (tone is
  // client state, mirrored as ?tone=); keep the old sub-page URLs resolving.
  redirects: {
    '/sticker': '/stickers',
    '/colors/brand': '/colors/?tone=brand',
    '/colors/info': '/colors/?tone=info',
    '/colors/success': '/colors/?tone=success',
    '/colors/critical': '/colors/?tone=critical',
    '/colors/warning': '/colors/?tone=warning',
  },
  // Never inline component styles into the page `<head>`. Astro's default
  // (`'auto'`) inlines small scoped style sets — but for a component used
  // inside MDX that wraps a hydrated island (e.g. <Disclosure> around the
  // <Playground>), that inline <style> can land present-but-inert in the
  // production build (the rule is in `<head>` but the browser never parses it
  // into CSSOM), so the styles silently don't apply on the deployed site while
  // dev looks fine. Forcing every component's CSS into the linked, always-
  // parsed bundle makes dev and prod render identically.
  build: { inlineStylesheets: 'never' },
  integrations: [
    // The theme configurator's "From website" endpoint on the dev server; deployments use a Worker.
    themeFromUrl(),
    // compat:true aliases react / react-dom → preact/compat so Anta's JSX
    // wrappers (typed against React) use the same Preact runtime as islands.
    preact({ compat: true }),
    {
      name: 'anta-hydration',
      hooks: {
        'astro:config:setup': ({ injectScript }) => {
          // Both entries are used by site islands and have separate configuration.
          injectScript('before-hydration', `
            import * as React from 'react';
            import { configure } from '@antadesign/anta';
            import { configure as configureBundle } from '@antadesign/anta/bundle';
            configure(React.createElement, React.Fragment, React, { hydratingEvents: true });
            configureBundle(React.createElement, React.Fragment, React, { hydratingEvents: true });
          `)
        },
      },
    },
    astroExpressiveCode(),
    mdx({ optimize: true }),
    sitemap({ filter: (page) => !page.endsWith('/theme-preview/') && !page.includes('/internal/') }),
    // Postprocessing needs the sitemap files written by the preceding hook.
    siteBuild(),
  ],
  trailingSlash: 'always',
  markdown: {
    processor: satteri({
      mdastPlugins: [unwrapImages, unwrapJsxParagraphs],
      // Generate Astro's stable IDs before wrapping heading contents in links.
      // The factory resets duplicate-heading counts for each document.
      hastPlugins: [satteriHeadingIdsPlugin, headingLinks, wrapTables],
    }),
  },
});
