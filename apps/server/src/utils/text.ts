/**
 * Split text into small chunks so the mock provider can fake token streaming.
 * CJK characters are emitted one by one, latin words as a whole, whitespace is
 * preserved so that `chunks.join('') === text` always holds.
 */
const TOKEN_PATTERN = /[\u4e00-\u9fff]|[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*|\s+|[^\s]/g

export function tokenize(text: string): string[] {
  return text.match(TOKEN_PATTERN) ?? []
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
