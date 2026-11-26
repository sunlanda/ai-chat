import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

/**
 * Three independent test projects sharing one runner:
 *  - server : node + supertest (routes, RAG pipeline, tenant isolation)
 *  - ui     : jsdom + React Testing Library (@ai-chat/chat-ui)
 *  - admin  : jsdom (management console helpers)
 *
 * Run everything with `npm test`, or one project with
 * `npx vitest run --project server`.
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'server',
          environment: 'node',
          globals: true,
          setupFiles: ['./apps/server/src/test/setup.ts'],
          include: ['apps/server/src/**/*.test.ts'],
          restoreMocks: true,
          clearMocks: true,
        },
      },
      {
        plugins: [react()],
        test: {
          name: 'ui',
          environment: 'jsdom',
          globals: true,
          setupFiles: ['./packages/chat-ui/src/test/setup.ts'],
          include: ['packages/chat-ui/src/**/*.test.{ts,tsx}'],
          restoreMocks: true,
          clearMocks: true,
        },
      },
      {
        plugins: [react()],
        test: {
          name: 'admin',
          environment: 'jsdom',
          globals: true,
          setupFiles: ['./apps/admin/src/test/setup.ts'],
          include: ['apps/admin/src/**/*.test.{ts,tsx}'],
          restoreMocks: true,
          clearMocks: true,
        },
      },
    ],
  },
})
