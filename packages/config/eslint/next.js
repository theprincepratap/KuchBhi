import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier';

/** Shared flat config for Next.js apps. */
export default [
  { ignores: ['.next/**', 'next-env.d.ts', 'public/sw.js'] },
  ...nextVitals,
  ...nextTs,
  prettier,
];
