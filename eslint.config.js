import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const frameworks = [
  '@nestjs/*',
  'drizzle-orm',
  'drizzle-orm/*',
  'pg',
  'fastify',
  '@fastify/*',
  'nodemailer',
  'argon2',
  'jose',
];

export default tseslint.config(
  // O código antigo fica fora até ser removido.
  { ignores: ['app/**', 'mobile_app/**', 'server/**', '**/dist/**', '**/.expo/**'] },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['eslint.config.js', 'apps/mobile/metro.config.js'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: { '@typescript-eslint/switch-exhaustiveness-check': 'error' },
  },
  {
    files: ['eslint.config.js', 'apps/mobile/metro.config.js'],
    languageOptions: {
      globals: { require: 'readonly', module: 'writable', __dirname: 'readonly' },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  { files: ['eslint.config.js', '**/metro.config.js'], ...tseslint.configs.disableTypeChecked },
  {
    files: ['**/*.spec.{ts,tsx}', '**/test/**', '**/testing/**'],
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/require-await': 'off',
    },
  },
  { files: ['apps/{web,mobile}/src/**/*.{ts,tsx}'], ...reactHooks.configs.flat.recommended },
  // O núcleo do celular não conhece o Expo: roda igual nos testes.
  {
    files: ['apps/mobile/src/core/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['expo*', 'react*', '**/device/**', '**/ui/**'] }] },
      ],
    },
  },
  // As dependências apontam sempre para o domínio.
  {
    files: ['apps/api/src/**/domain/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: [...frameworks, '**/application/**', '**/infrastructure/**'] }] },
      ],
    },
  },
  {
    files: ['apps/api/src/**/application/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: [...frameworks, '**/infrastructure/**'] }] },
      ],
    },
  },
);
