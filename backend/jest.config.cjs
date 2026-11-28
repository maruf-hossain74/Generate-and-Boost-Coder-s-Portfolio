/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>"],
  testMatch: ["<rootDir>/tests/**/*.test.ts"],
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          module: "CommonJS",
          moduleResolution: "Node",
          isolatedModules: false,
          esModuleInterop: true,
          strict: false,
          baseUrl: ".",
          paths: {
            "@cpfolio/contracts": ["../packages/contracts/src/index.ts"],
            "@cpfolio/contracts/*": ["../packages/contracts/src/*/index.ts"],
          },
        },
      },
    ],
  },
  moduleFileExtensions: ["ts", "js", "json"],
  moduleNameMapper: {
    "^@cpfolio/contracts$": "<rootDir>/../packages/contracts/dist/index.js",
    "^@cpfolio/contracts/(.*)$": "<rootDir>/../packages/contracts/dist/$1/index.js",
  },
  clearMocks: true,
};
