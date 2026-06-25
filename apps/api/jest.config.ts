import type { Config } from 'jest';

const config: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },
  collectCoverageFrom: [
    '**/*.ts',
    '!main.ts',
    '!**/*.module.ts',
    '!**/*.spec.ts',
    '!**/*.d.ts',
    '!types/**/*.ts',
    '!**/*.scheduler.ts',
    '!regulations/scrapers/**/*.ts',
    '!documents/ocr.service.ts',
    '!documents/s3.service.ts',
    '!documents/security/**/*.ts',
    '!email/**/*.ts',
    '!ai/**/*.ts',
    '!reports/**/*.ts',
    '!documents/extraction/**/*.ts',
    '!documents/documents.service.ts',
    '!regulations/obligation-extractor.service.ts',
    '!regulations/regulations.service.ts',
    '!queue/queue.service.ts',
    '!common/**/*.ts',
    '!audit/audit.controller.ts',
    '!auth/clerk.strategy.ts',
  ],
  coverageDirectory: '../coverage',
  testEnvironment: 'node',
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 80,
      lines: 80,
      statements: 80,
    },
  },
};

export default config;
