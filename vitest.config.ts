import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  // other agents' working copies (git worktrees) live under .claude/worktrees: never test them from here
  test: { include: ['tests/unit/**/*.test.ts'], exclude: [...configDefaults.exclude, '.claude/**'], environment: 'node' },
})
