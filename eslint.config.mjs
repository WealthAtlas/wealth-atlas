// @ts-check
import eslint from '@eslint/js';
import prettier from 'eslint-plugin-prettier';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

function boundary(dir, banned, typesOnly = []) {
  const message = 'Crosses a module boundary (eslint.config.mjs, "Module boundaries").';
  return {
    files: [`${dir}/*.{ts,tsx}`],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: banned, message },
            ...(typesOnly.length ? [{ group: typesOnly, allowTypeImports: true, message }] : []),
          ],
        },
      ],
    },
  };
}

export default tseslint.config(
  {
    // sync/ is the Lambda backend, a separate package with its own tsconfig.
    ignores: [
      'dist/**',
      'node_modules/**',
      'sync/**',
      'mcp/**',
      '.remember/**',
      'graphify-out/**',
      'docs/**',
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    settings: {
      react: { version: '18.3' },
    },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      prettier,
    },
    rules: {
      // React rules
      ...react.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      // Every container loads through `useEffect(() => { load() })` and the form
      // dialogs mirror a prop into local display state the same way. That is the
      // pattern this rule exists to discourage, but the app does not run the
      // React Compiler, and replacing it means reworking every container's
      // data loading rather than fixing a defect.
      'react-hooks/set-state-in-effect': 'off',
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',

      // TypeScript rules
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',

      // Clean code rules
      'no-console': 'warn',
      'no-debugger': 'error',
      'prefer-const': 'error',
      'no-var': 'error',

      // Prettier
      'prettier/prettier': 'error',

      // React refresh
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  // Module boundaries. shared ← platform ← ui ← features ← app: a module imports
  // only from modules to its left, and a feature only through its `index.ts`.
  // platform may name a feature's row types. Tests are exempt: they wire real
  // modules together on purpose.
  boundary('src/shared/**', [
    '@/platform/*',
    '@/ui/*',
    '@/features/*',
    '@/domain/*',
    '@/data/*',
    '@/app/*',
    '../*',
  ]),
  boundary(
    'src/platform/**',
    ['@/ui/*', '@/app/*', '@/features/*/*', '../../*'],
    ['@/domain/*', '@/data/*', '@/features/*']
  ),
  boundary('src/ui/**', ['@/features/*', '@/domain/*', '@/data/*', '@/app/*', '../*']),
  boundary('src/features/**', ['@/app/*', '@/features/*/*', '../*']),
  // The core features never import one another; only the aggregators (dashboard,
  // settings, bridge) and app combine them. The journal reads the drift from wealth.
  boundary('src/features/{loan,wealth}/**', ['@/app/*', '@/features/*', '../*']),
  boundary('src/features/journal/**', [
    '@/app/*',
    '@/features/*',
    '!@/features/wealth',
    '@/features/*/*',
    '../*',
  ]),
  boundary('src/{app,domain,data}/**', ['@/features/*/*']),
  {
    // Expenses are never converted: a settled outflow restated at today's rate is a
    // figure the user never paid. Spending is reported once per currency instead.
    // Repeats the features boundary, because a later entry replaces a rule's options.
    files: ['src/features/expense/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@/app/*', '@/features/*', '../*'], message: 'Crosses a module boundary.' },
            { group: ['@/shared/CurrencyConverter'], message: 'Expenses are never converted.' },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        { property: 'converter', message: 'Expenses are never converted.' },
      ],
    },
  },
  {
    // Command-line tools, where stdout is the product rather than a stray debug
    // line. `Logger` is for the app, which has a user to notify instead.
    files: ['scripts/**'],
    languageOptions: {
      globals: { ...globals.node },
    },
    rules: {
      'no-console': 'off',
    },
  },
  {
    files: ['public/service-worker.js'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: {
        ...globals.browser,
        self: true,
        caches: true,
        fetch: true,
      },
    },
  }
);
