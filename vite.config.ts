import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** The published page only talks to the API, Google sign-in and R2 uploads.
 * Left out of `npm run dev`, whose live reload needs inline scripts. */
function contentSecurityPolicy(apiUrl: string): Plugin {
  const policy = () => [
    "default-src 'none'",
    "script-src 'self' https://accounts.google.com/gsi/client",
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    "font-src 'self' data:",
    "img-src 'self' https: data: blob:",
    'frame-src https://accounts.google.com/gsi/',
    `connect-src 'self' ${new URL(apiUrl).origin} https://accounts.google.com/gsi/ https://*.r2.cloudflarestorage.com`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy() },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd());
  if (!env.VITE_API_URL && mode !== 'test') {
    throw new Error(`VITE_API_URL is not set. Copy .env.example to .env.${mode} and fill it in.`);
  }
  return {
    // Relative, so the site works at a domain's root or in a folder.
    base: './',
    plugins: [react(), contentSecurityPolicy(env.VITE_API_URL)],
    server: { port: 5173, strictPort: true },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/test-setup.ts',
      testTimeout: 15_000,
      env: { VITE_GOOGLE_CLIENT_ID: 'test-client' },
    },
  };
});
