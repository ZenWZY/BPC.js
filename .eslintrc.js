module.exports = {
    'env': {
        'browser': true,
        'commonjs': true,
        'node': true
    },
    'extends': 'eslint:recommended',
    'globals': {
        'Atomics': 'readonly',
        'SharedArrayBuffer': 'readonly'
    },
    'parserOptions': {
        'ecmaVersion': 5
    },
    'overrides': [
        {
            // tests run on Node only, not in old browsers
            'files': ['test/**/*.js'],
            'env': {
                'es2020': true
            },
            'parserOptions': {
                'ecmaVersion': 2020
            }
        }
    ],
    'rules': {
        'no-console': 'off',
        'no-extra-semi': 'off',
        'indent': [
            'error',
            2
        ],
        'linebreak-style': [
            'error',
            'unix'
        ],
        'quotes': [
            'error',
            'single'
        ],
        'semi': [
            'error',
            'always'
        ]
    }
};