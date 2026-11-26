import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// The console stores its token in localStorage; make sure every test starts clean
// so one login test cannot leak into the next one.
afterEach(() => {
  cleanup()
  window.localStorage.clear()
})
