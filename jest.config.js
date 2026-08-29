/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  setupFiles: ['<rootDir>/jest.setup.ts'],
  collectCoverageFrom: [
    'src/modules/**/*.ts',
    'src/shared/utils/**/*.ts',
    '!src/**/*.test.ts',
    '!src/**/routes.ts',
  ],
  clearMocks: true,
};
