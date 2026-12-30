import tseslint from 'typescript-eslint'
import react from 'eslint-plugin-react'
import a11y from 'eslint-plugin-jsx-a11y'
import globals from 'globals'
const viewGlobals = ['fetch', 'localStorage', 'sessionStorage', 'indexedDB', 'XMLHttpRequest'].map(
  (name) => ({ name, message: 'Use the typed API, storage or session service.' }),
)
export default [
  { ignores: ['node_modules/**', 'dist/**', '.vite/**', 'public/**'] },
  {
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    languageOptions: { globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { react },
    rules: {
      'react/jsx-uses-vars': 'error',
      'react/jsx-uses-react': 'error',
      'react/jsx-no-duplicate-props': 'error',
      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-duplicate-imports': ['error', { allowSeparateTypeImports: true }],
      'no-unused-vars': ['error', { args: 'none', ignoreRestSiblings: true, caughtErrors: 'none' }],
    },
  },
  { files: ['src/**/*.{jsx,tsx}'], rules: { 'no-restricted-globals': ['error', ...viewGlobals] } },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser },
    plugins: { '@typescript-eslint': tseslint.plugin, 'jsx-a11y': a11y },
    rules: {
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      'jsx-a11y/alt-text': 'error',
      'jsx-a11y/aria-props': 'error',
      'jsx-a11y/role-has-required-aria-props': 'error',
      'jsx-a11y/no-autofocus': 'error',
      'jsx-a11y/click-events-have-key-events': 'error',
      'jsx-a11y/control-has-associated-label': [
        'error',
        { ignoreElements: ['input', 'select', 'textarea', 'option', 'th', 'td'], depth: 3 },
      ],
    },
  },
  { files: ['src/**/*.{js,jsx}'], rules: { 'no-undef': 'error' } },
]
