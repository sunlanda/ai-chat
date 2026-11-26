import type { ChapterSummary, Locale } from '../../types.js'
import { getLlm, parseJsonBlock } from '../llm/client.js'
import { logger } from '../../utils/logger.js'
import { extractiveSummary, type Chapter } from './chapters.js'

export const CATEGORIES = [
  '产品与规格',
  '使用与安装',
  '价格与促销',
  '物流与配送',
  '售后与退换',
  '故障排查',
  '安全与合规',
  '公司与其他',
] as const

export type Category = (typeof CATEGORIES)[number]

const CATEGORY_KEYWORDS: Record<Category, string[]> = {
  产品与规格: ['产品', '手册', '规格', '参数', '尺寸', '重量', '材质', '型号', '电池', '容量', '接口', 'spec', 'dimension', 'weight', 'material', 'model', 'battery'],
  使用与安装: ['安装', '使用', '操作', '设置', '配对', '连接', '步骤', '教程', 'setup', 'install', 'usage', 'pair', 'guide'],
  价格与促销: ['价格', '售价', '优惠', '折扣', '套餐', '发票', '付款', 'price', 'discount', 'coupon', 'invoice', 'payment'],
  物流与配送: ['物流', '配送', '发货', '快递', '运单', '签收', '运费', 'shipping', 'delivery', 'courier', 'tracking'],
  售后与退换: ['退货', '换货', '退款', '保修', '质保', '维修', '售后', 'warranty', 'refund', 'return', 'repair'],
  故障排查: ['故障', '异常', '无法', '报错', '排查', '重置', '指示灯', 'troubleshoot', 'error', 'issue', 'reset', 'fault'],
  安全与合规: ['安全', '警告', '注意', '隐私', '合规', '认证', '条款', 'safety', 'warning', 'privacy', 'compliance', 'terms'],
  公司与其他: [],
}

/** Keyword scoring; hits in the document title weigh three times as much. */
export function guessCategory(title: string, body = ''): Category {
  const titleText = title.toLowerCase()
  const bodyText = body.toLowerCase()
  let best: Category = '公司与其他'
  let bestScore = 0

  for (const category of CATEGORIES) {
    let score = 0
    for (const keyword of CATEGORY_KEYWORDS[category]) {
      if (titleText.includes(keyword)) score += 3
      if (bodyText.includes(keyword)) score += 1
    }
    if (score > bestScore) {
      best = category
      bestScore = score
    }
  }
  return best
}

export interface DocumentAnalysis {
  category: string
  tags: string[]
  summary: string
  chapters: ChapterSummary[]
}

interface LlmAnalysis {
  category?: string
  tags?: unknown
  summary?: unknown
  chapters?: Array<{ index?: number; title?: string; summary?: string }>
}

const buildPrompt = (title: string, chapters: Chapter[], language: Locale): string => {
  const trimmed = chapters.slice(0, 12).map((chapter) => {
    const body = chapter.blocks
      .map((block) => block.text)
      .join('\n')
      .slice(0, 900)
    return `## [${chapter.index}] ${chapter.title}\n${body}`
  })

  const categoryList = CATEGORIES.join(' / ')
  return [
    `文档标题：${title}`,
    `候选分类：${categoryList}`,
    '',
    '以下是按章节切分的内容摘要（可能被截断）：',
    trimmed.join('\n\n'),
    '',
    `请用${language === 'zh-CN' ? '简体中文' : '英文'}输出严格 JSON，不要包含解释或 markdown 代码块：`,
    '{"category":"候选分类之一","tags":["不超过5个关键词"],"summary":"整篇文档 120 字以内的摘要","chapters":[{"index":0,"title":"章节标题","summary":"该章节 80 字以内摘要"}]}',
  ].join('\n')
}

const clampTags = (value: unknown, fallback: string[]): string[] => {
  if (!Array.isArray(value)) return fallback
  const tags = value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && item.length <= 24)
  return tags.length > 0 ? tags.slice(0, 5) : fallback
}

/**
 * Classify the document and summarise it chapter by chapter.
 *
 * With an LLM configured this is one single call for the whole document (cheap
 * and consistent); without one we fall back to keyword classification plus
 * extractive summaries so the learning pipeline never blocks on a model.
 */
export async function analyzeDocument(input: {
  title: string
  chapters: Chapter[]
  language: Locale
}): Promise<DocumentAnalysis> {
  const { title, chapters, language } = input
  // Chapter titles carry a lot of signal ("技术规格", "退换货规则"), so they are
  // part of the classified text even though they are not body blocks.
  const fullText = chapters
    .map((chapter) => `${chapter.title}\n${chapter.blocks.map((block) => block.text).join('\n')}`)
    .join('\n')

  const fallbackChapters: ChapterSummary[] = chapters.map((chapter) => ({
    index: chapter.index,
    title: chapter.title,
    level: chapter.level,
    summary: extractiveSummary(chapter.blocks.map((block) => block.text).join(' ') || chapter.title),
    charCount: chapter.charCount,
  }))

  const fallback: DocumentAnalysis = {
    category: guessCategory(title, fullText),
    tags: fallbackChapters
      .map((chapter) => chapter.title)
      .filter((chapterTitle) => chapterTitle.length <= 24)
      .slice(0, 4),
    summary: extractiveSummary(fallbackChapters.map((chapter) => chapter.summary).join(' '), 260) || title,
    chapters: fallbackChapters,
  }

  const llm = getLlm()
  if (!llm.available || chapters.length === 0) return fallback

  try {
    const raw = await llm.complete(
      [
        {
          role: 'system',
          content:
            'You are a knowledge-base curator. You classify documents and write precise, factual summaries. Reply with JSON only.',
        },
        { role: 'user', content: buildPrompt(title, chapters, language) },
      ],
      { temperature: 0.1, maxTokens: 1200 },
    )

    const parsed = parseJsonBlock<LlmAnalysis>(raw)
    if (!parsed) return fallback

    const category =
      typeof parsed.category === 'string' && (CATEGORIES as readonly string[]).includes(parsed.category)
        ? parsed.category
        : fallback.category

    const chapterSummaries = fallbackChapters.map((chapter) => {
      const match = parsed.chapters?.find(
        (item) => item.index === chapter.index || item.title === chapter.title,
      )
      return {
        ...chapter,
        summary:
          typeof match?.summary === 'string' && match.summary.trim().length > 0
            ? match.summary.trim()
            : chapter.summary,
      }
    })

    return {
      category,
      tags: clampTags(parsed.tags, fallback.tags),
      summary: typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary.trim() : fallback.summary,
      chapters: chapterSummaries,
    }
  } catch (error) {
    logger.warn(`Document analysis fell back to heuristics: ${(error as Error).message}`)
    return fallback
  }
}
