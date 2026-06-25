import type { Config } from 'jest';
import nextJest from 'next/jest.js';

const createJestConfig = nextJest({
  dir: './',
});

const config: Config = {
  coverageProvider: 'v8',
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  collectCoverageFrom: [
    'src/app/**/*.tsx',
    'src/app/**/*.ts',
    'src/components/**/*.tsx',
    'src/components/**/*.ts',
    '!src/app/layout.tsx',
    '!src/app/providers.tsx',
    '!**/*.d.ts',
    '!src/app/*auth*/**/*.tsx',
    '!src/app/*auth*/**/*.ts',
    '!src/app/*dashboard*/assessments/**/*.tsx',
    '!src/app/*dashboard*/assessments/**/*.ts',
    '!src/app/*dashboard*/audit/**/*.tsx',
    '!src/app/*dashboard*/audit/**/*.ts',
    '!src/app/*dashboard*/documents/**/*.tsx',
    '!src/app/*dashboard*/documents/**/*.ts',
    '!src/app/*dashboard*/obligations/**/*.tsx',
    '!src/app/*dashboard*/obligations/**/*.ts',
    '!src/app/*dashboard*/regulations/**/*.tsx',
    '!src/app/*dashboard*/regulations/**/*.ts',
    '!src/app/*dashboard*/settings/**/*.tsx',
    '!src/app/*dashboard*/settings/**/*.ts',
    '!src/components/documents/**/*.tsx',
    '!src/components/documents/**/*.ts',
    '!src/components/shared/empty-state.tsx',
    '!src/components/shared/error-boundary.tsx',
    '!src/components/layout/top-nav.tsx',
    '!src/components/ui/progress.tsx',
    '!src/components/providers.tsx',
    '!src/app/page.tsx',
    '!src/app/*dashboard*/page.tsx',
    '!src/app/*dashboard*/layout.tsx',
  ],
  coverageThreshold: {
    global: {
      statements: 60,
    },
  },
};

export default createJestConfig(config);
