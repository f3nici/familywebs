import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
    { ignores: ['dist/', 'node_modules/'] },
    js.configs.recommended,
    {
        files: ['**/*.{js,jsx}'],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: { ...globals.browser },
            parserOptions: { ecmaFeatures: { jsx: true } },
        },
        plugins: { 'react-hooks': reactHooks },
        rules: {
            // The classic hook rules. The newer React Compiler rules flag
            // patterns this app relies on (refs read while dragging).
            'react-hooks/rules-of-hooks': 'error',
            'react-hooks/exhaustive-deps': 'warn',
            'no-unused-vars': ['error', { args: 'none', ignoreRestSiblings: true }],
        },
    },
    {
        files: ['tests/**', 'scripts/**', '*.config.js'],
        languageOptions: { globals: { ...globals.node } },
    },
];
