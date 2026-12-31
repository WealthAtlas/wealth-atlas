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

// A date the user enters is a UTC calendar day (src/shared/CLAUDE.md). These read or
// build it in the browser's zone and drift the day; use DateUtils/UIUtils.
const dateSyntaxRules = [
  {
    selector: 'CallExpression[callee.property.name=/^(get|set)(Month|Date|FullYear|Day)$/]',
    message: 'Local-time date method: use the UTC helpers in shared/DateUtils.ts.',
  },
  {
    selector:
      "CallExpression[callee.property.name='toLocaleDateString']:not(:has(Property[key.name='timeZone']))",
    message: "toLocaleDateString without timeZone: use UIUtils.formatDate or pass timeZone: 'UTC'.",
  },
  {
    selector: "NewExpression[callee.name='Date'][arguments.length>1]",
    message: 'new Date(y, m, ...) is local midnight: use new Date(Date.UTC(y, m, ...)).',
  },
];

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'mcp/**',
      '.claude/worktrees/**',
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
      'no-console': 'error',
      'no-alert': 'error',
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
  boundary('src/shared/**', ['@/platform/*', '@/ui/*', '@/features/*', '@/app/*', '../*']),
  boundary('src/platform/**', ['@/ui/*', '@/app/*', '@/features/*/*', '../../*'], ['@/features/*']),
  boundary('src/ui/**', ['@/features/*', '@/app/*', '../*']),
  boundary('src/features/**', ['@/app/*', '@/features/*/*', '../*']),
  // The core features never import one another; only the aggregators (dashboard,
  // settings, bridge) and app combine them.
  boundary('src/features/{loan,wealth,plan,expense}/**', ['@/app/*', '@/features/*', '../*']),
  boundary('src/app/**', ['@/features/*/*']),
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/shared/DateUtils.ts', 'src/ui/UIUtils.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...dateSyntaxRules],
    },
  },
  {
    // Screens use the shared inputs and formatters (#58). Flat config replaces this
    // rule's options per block, so the date rules are repeated here.
    files: ['src/features/**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...dateSyntaxRules,
        {
          selector: "JSXAttribute[name.name='type'][value.value='date']",
          message: 'Use DateField from @/ui.',
        },
        {
          selector: "JSXAttribute[name.name='type'][value.value='number']",
          message: 'Use NumberField or AmountField from @/ui.',
        },
        {
          selector: 'CallExpression[callee.property.name=/^(toFixed|toLocaleString)$/]',
          message: 'Format through shared/NumberFormat, shared/MoneyFormat or UIUtils.',
        },
      ],
    },
  },
  {
    // Screens are built from the shared inputs and `Text`, so they cannot drift apart again.
    files: ['src/features/**/*.tsx', 'src/app/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@mui/material',
              importNames: ['TextField', 'Select', 'InputLabel', 'Typography'],
              message: 'Use the shared inputs and Text from @/ui.',
            },
          ],
        },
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
    // Runs in Node, outside the page.
    files: ['src/platform/valueScript.mjs'],
    languageOptions: { globals: globals.node },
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
