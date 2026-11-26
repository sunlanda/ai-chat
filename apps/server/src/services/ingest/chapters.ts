import type { TextBlock } from '../../types.js'

export interface Chapter {
  index: number
  title: string
  level: number
  blocks: TextBlock[]
  charCount: number
}

const charCountOf = (blocks: TextBlock[]): number =>
  blocks.reduce((total, block) => total + block.text.length, 0)

/**
 * Decide which heading level starts a new chapter.
 *
 * Documents usually carry a single `#` title followed by many `##` sections;
 * splitting on the title would collapse everything into one chapter. So we pick
 * the shallowest level that is used **at least twice**, and fall back to the
 * shallowest level present when no level repeats.
 */
export function pickBoundaryLevel(levels: number[]): number {
  const counts = new Map<number, number>()
  for (const level of levels) counts.set(level, (counts.get(level) ?? 0) + 1)

  const repeated = [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([level]) => level)
    .sort((a, b) => a - b)

  if (repeated.length > 0) return repeated[0]!

  const present = [...counts.keys()].sort((a, b) => a - b)
  return present[0] ?? 4
}

/**
 * Group blocks into chapters at heading boundaries.
 *
 * Cover pages, tables of contents and other short leading fragments are merged
 * into the first real chapter so the摘要 stays meaningful.
 */
export function buildChapters(blocks: TextBlock[], fallbackTitle: string): Chapter[] {
  const headingLevels = blocks
    .filter((block) => block.type === 'heading')
    .map((block) => block.level ?? 3)
  const boundaryLevel = pickBoundaryLevel(headingLevels)

  const chapters: Chapter[] = []
  let current: Chapter = { index: 0, title: fallbackTitle, level: 0, blocks: [], charCount: 0 }

  const pushChapter = (chapter: Chapter): void => {
    if (chapter.blocks.length === 0) return
    chapters.push({ ...chapter, index: chapters.length, charCount: charCountOf(chapter.blocks) })
  }

  for (const block of blocks) {
    const isBoundary = block.type === 'heading' && (block.level ?? boundaryLevel) <= boundaryLevel
    if (isBoundary) {
      pushChapter(current)
      current = {
        index: chapters.length,
        title: block.text,
        level: block.level ?? boundaryLevel,
        blocks: [],
        charCount: 0,
      }
      continue
    }
    current.blocks.push(block)
  }
  pushChapter(current)

  if (chapters.length === 0) {
    return [{ index: 0, title: fallbackTitle, level: 0, blocks, charCount: charCountOf(blocks) }]
  }

  // Merge a thin leading fragment (cover / TOC) into the next chapter.
  if (chapters.length > 1 && (chapters[0]!.charCount < 160 || chapters[0]!.level === 0)) {
    const [head, next, ...rest] = chapters
    if (next) {
      const merged: Chapter = {
        ...next,
        blocks: [...head!.blocks, ...next.blocks],
        charCount: head!.charCount + next.charCount,
      }
      const rebuilt = [merged, ...rest].map((chapter, index) => ({ ...chapter, index }))
      return rebuilt
    }
  }

  return chapters
}

/** Chapter title + first sentences, used as the offline summary fallback. */
export function extractiveSummary(text: string, maxChars = 220): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (normalized.length <= maxChars) return normalized

  const sentences = normalized.split(/(?<=[。！？!?；;])\s*/)
  let output = ''
  for (const sentence of sentences) {
    if (output.length + sentence.length > maxChars) break
    output += sentence
  }
  if (output.trim().length < 40) return `${normalized.slice(0, maxChars)}…`
  return output.trim()
}
