import nextJest from "next/jest.js";

// Jest con la configuración de Next.js (compila TypeScript con SWC, igual
// que la app). Los tests unitarios de lib/ viven en tests/; los de punta a
// punta, con Playwright, en e2e/.
const createJestConfig = nextJest({ dir: "./" });

const custom = {
  testEnvironment: "node",
  testMatch: ["<rootDir>/tests/**/*.test.ts"],
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/$1" },
  collectCoverageFrom: [
    "lib/pool.ts",
    "lib/redsys.ts",
    "lib/match.ts",
    "lib/money.ts",
    "lib/validation.ts",
    "lib/store/bets.ts",
    "lib/store/matches.ts",
    "lib/store/notify.ts",
    "lib/roles.ts",
    "lib/format.ts",
    "lib/jwt.ts",
    "lib/next-url.ts",
    "lib/html.ts",
    "lib/mail.ts",
    "proxy.ts",
    "app/api/redsys/notificacion/route.ts",
  ],
  coverageReporters: ["text", "text-summary", "cobertura"],
};

// jose y mingo se publican solo como módulos ES: Jest los tiene que
// compilar (next/jest, por defecto, no compila nada de node_modules).
export default async function config() {
  const result = await createJestConfig(custom)();
  result.transformIgnorePatterns = ["/node_modules/(?!(jose|mingo)/)", "^.+\\.module\\.(css|sass|scss)$"];
  return result;
}
