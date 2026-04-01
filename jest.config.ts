import type { Config } from "jest";

const config: Config = {
  preset: "ts-jest",
  testEnvironment: "node",
  extensionsToTreatAsEsm: [".ts"],
  moduleNameMapper: {
    "^(\\.{1,2}/.*)\\.js$": "$1",
  },
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        useESM: true,
        tsconfig: {
          module: "CommonJS",
          moduleResolution: "node",
        },
      },
    ],
  },
  testMatch: ["**/__tests__/**/*.test.ts"],
  collectCoverageFrom: [
    "src/controllers/**/*.ts",
    "src/utils/response.ts",
    "src/utils/sentry.ts",
    "src/utils/financialYear.ts",
    "src/middleware/rateLimit.ts",
    "src/middleware/audit.ts",
    "src/schemas/auth.ts",
    "src/schemas/case.ts",
    "src/schemas/organization.ts",
    "src/schemas/referral.ts",
    "src/schemas/contact.ts",
  ],
  coverageDirectory: "coverage",
  coverageThreshold: {
    global: {
      lines: 90,
      functions: 90,
      branches: 90,
      statements: 90,
    },
  },
  coverageReporters: ["text", "text-summary", "lcov"],
};

export default config;
