import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'node_modules',
      'coverage',
      '.next',
      'public/pdfjs',
      'public/reader',
      'next-env.d.ts',
    ],
  },
  ...tseslint.configs.strict,
  { files: ['src/**/*.tsx'], ...reactHooks.configs.flat.recommended },
  {
    // Browser code must never pull in the database or its keys.
    files: ['src/components/**', 'src/checker/**', 'src/pdf/**', 'src/photo/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['**/server/**'], message: 'This code runs in the browser.' }] },
      ],
    },
  },
  {
    // The core must give the same answer for the same label, on any machine, on any day.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react-dom',
                'next',
                'next/*',
                'mongodb',
                'node:*',
                '**/server/**',
                '**/components/**',
              ],
              message: 'src/core must stay free of UI, server and platform code.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'Date', message: 'Pass dates in as text. The core must not read the clock.' },
        { name: 'fetch', message: 'The core must not use the network.' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'The core must be repeatable.' },
      ],
    },
  },
);
