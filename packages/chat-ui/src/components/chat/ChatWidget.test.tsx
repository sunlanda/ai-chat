import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider, LOCALE_STORAGE_KEY } from '../../lib/i18n'
import { ChatWidget } from './ChatWidget'

type User = ReturnType<typeof userEvent.setup>

const encoder = new TextEncoder()

const sseFrame = (event: string, data: unknown): string => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`

const streamResponse = (frames: string[]): Response =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        frames.forEach((frame) => controller.enqueue(encoder.encode(frame)))
        controller.close()
      },
    }),
    { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
  )

const jsonResponse = (payload: unknown, status = 200): Response =>
  new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } })

const renderWidget = (locale: 'zh-CN' | 'en-US' = 'zh-CN'): User => {
  const user = userEvent.setup()
  render(
    <I18nProvider initialLocale={locale}>
      <ChatWidget />
    </I18nProvider>,
  )
  return user
}

const openWidget = async (user: User): Promise<HTMLElement> => {
  await user.click(screen.getByRole('button', { name: '打开在线客服' }))
  return screen.getByRole('dialog', { name: 'AI 客服' })
}

const lastAssistantText = (): string => {
  const messages = screen.getAllByTestId('message-assistant')
  return messages[messages.length - 1]?.textContent ?? ''
}

describe('<ChatWidget />', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('opens from the launcher, shows the greeting and closes again', async () => {
    const user = renderWidget()

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await openWidget(user)

    expect(lastAssistantText()).toContain('我是你的专属客服助手')
    expect(screen.getByRole('button', { name: '产品价格' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '转人工客服' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '关闭对话' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '打开在线客服' })).toBeInTheDocument()
  })

  it('switches the whole conversation to English', async () => {
    const user = renderWidget('zh-CN')
    await openWidget(user)

    await user.click(screen.getByRole('button', { name: 'English' }))

    expect(screen.getByRole('dialog', { name: 'AI Support' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close chat' })).toBeInTheDocument()
    expect(lastAssistantText()).toContain("I'm your support assistant")
    expect(document.documentElement.lang).toBe('en-US')
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en-US')

    await user.click(screen.getByRole('button', { name: '中文' }))
    expect(lastAssistantText()).toContain('我是你的专属客服助手')
  })

  it('renders streamed tokens incrementally and sends locale + history', async () => {
    const sent: Array<Record<string, unknown>> = []
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (typeof init?.body === 'string') sent.push(JSON.parse(init.body) as Record<string, unknown>)
      return streamResponse([
        sseFrame('meta', { messageId: 'm1', provider: 'mock' }),
        sseFrame('delta', { text: '你好' }),
        sseFrame('delta', { text: '，我是机器人' }),
        sseFrame('done', { finishReason: 'stop' }),
      ])
    })
    vi.stubGlobal('fetch', fetchMock)

    const user = renderWidget()
    await openWidget(user)
    await user.type(screen.getByLabelText('输入你的问题…'), '在吗{Enter}')

    await waitFor(() => expect(lastAssistantText()).toContain('，我是机器人'))
    expect(screen.getByTestId('message-user').textContent).toContain('在吗')

    expect(sent[0]).toMatchObject({ message: '在吗', locale: 'zh-CN', images: [] })
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ Accept: 'text/event-stream' })
  })

  it('sends a quick reply without typing', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      streamResponse([
        sseFrame('delta', { text: '标准版 ¥899' }),
        sseFrame('done', { finishReason: 'stop' }),
      ]),
    )
    vi.stubGlobal('fetch', fetchMock)

    const user = renderWidget()
    await openWidget(user)
    await user.click(screen.getByRole('button', { name: '产品价格' }))

    await waitFor(() => expect(lastAssistantText()).toContain('标准版 ¥899'))
    expect(screen.queryByRole('button', { name: '产品价格' })).not.toBeInTheDocument()
  })

  it('opens bot images in a lightbox, zooms and saves them locally', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/api/public/chat')) {
        return streamResponse([
          sseFrame('delta', { text: '给你看一张实拍图' }),
          sseFrame('image', {
            url: '/samples/aurora-headphones.png',
            width: 1024,
            height: 928,
            alt: 'Aurora 无线降噪耳机实拍图',
          }),
          sseFrame('done', { finishReason: 'stop' }),
        ])
      }
      return new Response(new Uint8Array([1, 2, 3]), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)

    let downloaded = ''
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloaded = this.download
    })

    const user = renderWidget()
    await openWidget(user)
    await user.type(screen.getByLabelText('输入你的问题…'), '看看产品图{Enter}')

    const thumbnail = await screen.findByRole('button', { name: 'Aurora 无线降噪耳机实拍图' })
    expect(thumbnail.querySelector('img')).not.toBeNull()

    await user.click(thumbnail)
    const lightbox = await screen.findByRole('dialog', { name: '查看图片' })
    expect(lightbox).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '放大' }))
    expect(screen.getByRole('button', { name: '缩小' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '保存到本地' }))
    await waitFor(() => expect(downloaded).toBe('aurora-headphones.png'))

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '查看图片' })).not.toBeInTheDocument())
    // The chat panel itself stays open.
    expect(screen.getByRole('dialog', { name: 'AI 客服' })).toBeInTheDocument()
  })

  it('shows the stop button while streaming and marks the reply as stopped', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'))
            })
          }),
      ) as unknown as typeof fetch,
    )

    const user = renderWidget()
    await openWidget(user)
    await user.type(screen.getByLabelText('输入你的问题…'), '你好{Enter}')

    const stopButton = await screen.findByRole('button', { name: '停止生成' })
    await user.click(stopButton)

    await waitFor(() => expect(screen.getByText('已停止生成')).toBeInTheDocument())
    expect(screen.getByRole('button', { name: '发送' })).toBeInTheDocument()
  })

  it('uploads an attached image and includes it in the chat payload', async () => {
    const sent: Array<Record<string, unknown>> = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/api/upload')) {
        return jsonResponse({ file: { url: '/uploads/p.png', filename: 'p.png' } }, 201)
      }
      if (typeof init?.body === 'string') sent.push(JSON.parse(init.body) as Record<string, unknown>)
      return streamResponse([
        sseFrame('delta', { text: '收到图片了' }),
        sseFrame('done', { finishReason: 'stop' }),
      ])
    })
    vi.stubGlobal('fetch', fetchMock)

    const user = renderWidget()
    await openWidget(user)

    const file = new File([new Uint8Array([1, 2, 3])], 'p.png', { type: 'image/png' })
    await user.upload(screen.getByTestId('image-input'), file)

    await waitFor(() => expect(screen.getByRole('button', { name: '移除图片' })).toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: '发送' }))

    await waitFor(() => expect(lastAssistantText()).toContain('收到图片了'))

    expect(sent[0]?.images).toEqual(['/uploads/p.png'])
    expect(screen.getByTestId('message-user').querySelector('img')).not.toBeNull()
  })

  it('supports the controlled open state', async () => {
    const onOpenChange = vi.fn()
    const user = userEvent.setup()

    const { rerender } = render(
      <I18nProvider initialLocale="zh-CN">
        <ChatWidget open={false} onOpenChange={onOpenChange} />
      </I18nProvider>,
    )

    await user.click(screen.getByRole('button', { name: '打开在线客服' }))
    expect(onOpenChange).toHaveBeenCalledWith(true)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    rerender(
      <I18nProvider initialLocale="zh-CN">
        <ChatWidget open onOpenChange={onOpenChange} />
      </I18nProvider>,
    )
    expect(screen.getByRole('dialog', { name: 'AI 客服' })).toBeInTheDocument()
  })
})
