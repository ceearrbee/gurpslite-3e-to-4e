import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  // 'dist' is build output; 'public' holds the vendored minified Paged.js
  // polyfill; the root-level debug_*/extract*/fix_*/add_wwii_ui files are
  // one-off dev scratch scripts, not part of the application.
  globalIgnores([
    'dist',
    'public',
    'debug_*.ts',
    'extract*.ts',
    'extract*.js',
    'fix_*.ts',
    'add_wwii_ui.ts',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
])
