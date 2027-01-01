import tsParser from '@typescript-eslint/parser';

export default [
    {
        ignores: [
            'dist/**',
            'preview/**',
            '.vite-game/**',
            'test-results/**',
            'brickmaster2/disk.js',
            'brickmaster2/vendor/**',
            'brickmaster2/lang/**',
            'brickmaster2/js/schemes.js',
        ],
    },
    {
        files: ['brickmaster2/js/**/*.{ts,mjs,js}'],
        languageOptions: { parser: tsParser },
        rules: {
            'no-debugger': 'error',
            'no-dupe-keys': 'error',
            'no-duplicate-case': 'error',
            'no-fallthrough': 'error',
            'no-unreachable': 'error',
            'no-unsafe-finally': 'error',
            'no-restricted-syntax': ['error', { selector: 'TSAnyKeyword', message: 'Narrow unknown input first.' }],
        },
    },
];
