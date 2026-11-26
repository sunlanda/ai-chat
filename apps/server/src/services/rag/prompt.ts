import type { Citation, HistoryTurn, Locale, RetrievedChunk, TenantSettings } from '../../types.js'
import type { ChatMessageInput } from '../llm/client.js'

const BASE_PROMPT: Record<Locale, string> = {
  'zh-CN': [
    '你是一名严谨的企业客服助手。',
    '只能依据【知识库片段】回答，绝对不要编造知识库里没有的政策、价格或参数。',
    '如果片段不足以回答，直接说明「资料里暂时没有」，并提示用户可以转人工或换个问法。',
    '回答使用简体中文，先给结论，再分点展开；引用来源时在句末标注 [1] [2]。',
    '不要提及“知识库片段”“上下文”等实现细节，直接像客服一样对话。',
  ].join('\n'),
  'en-US': [
    'You are a meticulous customer-support assistant.',
    'Answer ONLY from the [Knowledge] snippets. Never invent policies, prices or specs that are not there.',
    'If the snippets are insufficient, say you could not find it in the documentation and offer a human handoff.',
    'Reply in English, lead with the answer, then use short bullet points. Cite sources as [1] [2] at the end of sentences.',
    'Never mention "snippets", "context" or other implementation details.',
  ].join('\n'),
}

export const buildSystemPrompt = (settings: TenantSettings, locale: Locale): string => {
  const persona =
    locale === 'zh-CN'
      ? `你的名字是「${settings.botName}」。`
      : `Your name is "${settings.botName}".`
  const custom = settings.systemPrompt?.trim()
  return [persona, BASE_PROMPT[locale], custom].filter(Boolean).join('\n\n')
}

export const toCitations = (chunks: RetrievedChunk[]): Citation[] =>
  chunks.map((chunk, index) => ({
    index: index + 1,
    documentId: chunk.documentId,
    documentTitle: chunk.documentTitle,
    chapterTitle: chunk.chapterTitle,
    snippet: chunk.content.replace(/\s+/g, ' ').slice(0, 180),
    score: Number(chunk.score.toFixed(4)),
  }))

export const buildContextBlock = (chunks: RetrievedChunk[], locale: Locale): string => {
  if (chunks.length === 0) {
    return locale === 'zh-CN' ? '（知识库没有检索到相关内容）' : '(No relevant knowledge was retrieved)'
  }

  const label = locale === 'zh-CN' ? '知识库片段' : 'Knowledge'
  const body = chunks
    .map((chunk, index) => {
      const chapter = chunk.chapterTitle ? ` · ${chunk.chapterTitle}` : ''
      return `[${index + 1}] 《${chunk.documentTitle}》${chapter}\n${chunk.content}`
    })
    .join('\n\n')

  return `【${label}】\n${body}`
}

export const buildMessages = (input: {
  settings: TenantSettings
  locale: Locale
  question: string
  chunks: RetrievedChunk[]
  history: HistoryTurn[]
  imageCount: number
}): ChatMessageInput[] => {
  const { settings, locale, question, chunks, history, imageCount } = input

  const attachmentNote =
    imageCount > 0
      ? locale === 'zh-CN'
        ? `\n\n（用户随消息上传了 ${imageCount} 张图片；你无法直接看到图片内容，如需了解细节请让用户描述或提供型号。）`
        : `\n\n(The user attached ${imageCount} image(s); you cannot see them — ask for details or a model number if it matters.)`
      : ''

  const userContent = [
    buildContextBlock(chunks, locale),
    '',
    locale === 'zh-CN' ? `【用户问题】\n${question || '（用户只发送了图片）'}` : `[Question]\n${question || '(the user only sent images)'}`,
  ].join('\n') + attachmentNote

  return [
    { role: 'system', content: buildSystemPrompt(settings, locale) },
    ...history.map((turn) => ({ role: turn.role, content: turn.content })),
    { role: 'user', content: userContent },
  ]
}

/** Images referenced from knowledge chunks (`![alt](/samples/x.png)`) become chat images. */
export const extractImages = (chunks: RetrievedChunk[]): Array<{ url: string; alt: string }> => {
  const found: Array<{ url: string; alt: string }> = []
  for (const chunk of chunks) {
    const matches = chunk.content.matchAll(/!\[([^\]]{0,80})\]\((\/[^\s)]+\.(?:png|jpe?g|webp|gif))\)/gi)
    for (const match of matches) {
      const url = match[2]
      if (!url || found.some((item) => item.url === url)) continue
      found.push({ url, alt: match[1] || chunk.documentTitle })
      if (found.length >= 2) return found
    }
  }
  return found
}
