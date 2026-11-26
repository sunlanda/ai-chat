import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AuthProvider } from '../auth/AuthContext'
import { LoginPage } from './LoginPage'

const renderLogin = () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/login']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<p>控制台首页</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
  return user
}

const json = (payload: unknown, status = 200): Response =>
  new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => {
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('<LoginPage />', () => {
  it('prefills the demo credentials with one click', async () => {
    const user = renderLogin()

    await user.click(screen.getByRole('button', { name: '一键填入' }))

    expect(screen.getByLabelText('邮箱')).toHaveValue('admin@example.com')
    expect(screen.getByLabelText('密码')).toHaveValue('admin12345')
  })

  it('shows the server error when the credentials are rejected', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ error: { code: 'INVALID_CREDENTIALS', message: '邮箱或密码不正确' } }, 401)),
    )

    const user = renderLogin()
    await user.click(screen.getByRole('button', { name: '一键填入' }))
    await user.click(screen.getByRole('button', { name: '登录' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('邮箱或密码不正确')
    expect(window.localStorage.getItem('ai-chat.admin.token')).toBeNull()
  })

  it('stores the token and navigates to the console on success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).endsWith('/api/auth/login')) {
          return json({ token: 'v1.payload.sig', user: { id: 'u1' }, tenant: { id: 't1' } })
        }
        return json({
          user: { id: 'u1', name: '管理员', email: 'admin@example.com', role: 'owner' },
          tenant: { id: 't1', name: 'Aurora', slug: 'demo', publicKey: 'pk_live_demo' },
          settings: { botName: 'Aurora', greeting: {}, quickReplies: {}, themeColor: '#4f46e5' },
          stats: { documents: 0, ready: 0, processing: 0, failed: 0, chunks: 0, conversations: 0, messages: 0 },
        })
      }),
    )

    const user = renderLogin()
    await user.click(screen.getByRole('button', { name: '一键填入' }))
    await user.click(screen.getByRole('button', { name: '登录' }))

    await waitFor(() => expect(window.localStorage.getItem('ai-chat.admin.token')).toBe('v1.payload.sig'))
    expect(await screen.findByText('控制台首页')).toBeInTheDocument()
  })
})
