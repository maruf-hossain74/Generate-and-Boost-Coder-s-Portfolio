/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>"],
  testMatch: ["**/__tests__/**/*.test.ts"],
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
            "@cpfolio/shared-types": ["../packages/shared-types/src/index.ts"],
            "@cpfolio/shared-types/*": ["../packages/shared-types/src/*/index.ts"],
          },
        },
      },
    ],
  },
  moduleFileExtensions: ["ts", "js", "json"],
  moduleNameMapper: {
    "^@cpfolio/shared-types$": "<rootDir>/../packages/shared-types/dist/index.js",
    "^@cpfolio/shared-types/(.*)$": "<rootDir>/../packages/shared-types/dist/$1/index.js",
  },
  clearMocks: true,
};
