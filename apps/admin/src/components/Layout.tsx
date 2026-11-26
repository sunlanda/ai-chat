import {
  BookIcon,
  ChatIcon,
  ExternalIcon,
  GridIcon,
  LogoutIcon,
  MenuIcon,
  SearchIcon,
  SlidersIcon,
  cn,
} from '@ai-chat/chat-ui'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'

import { useAuth } from '../auth/AuthContext'
import { formatNumber, formatRelative } from '../lib/format'

interface NavItem {
  to: string
  label: string
  hint: string
  icon: ReactNode
}

const NAV: NavItem[] = [
  { to: '/', label: '概览', hint: 'Overview', icon: <GridIcon className="size-[17px]" /> },
  { to: '/documents', label: '知识文档', hint: 'Documents', icon: <BookIcon className="size-[17px]" /> },
  { to: '/playground', label: '检索调试', hint: 'Playground', icon: <SearchIcon className="size-[17px]" /> },
  { to: '/conversations', label: '会话记录', hint: 'Conversations', icon: <ChatIcon className="size-[17px]" /> },
  { to: '/settings', label: '外观与接入', hint: 'Appearance', icon: <SlidersIcon className="size-[17px]" /> },
]

const initials = (name: string): string => {
  const trimmed = name.trim()
  if (!trimmed) return 'A'
  // CJK names read better as the last one or two glyphs.
  return /[\u4e00-\u9fa5]/.test(trimmed) ? trimmed.slice(0, 2) : trimmed.slice(0, 2).toUpperCase()
}

export function Layout() {
  const { user, tenant, stats, logout } = useAuth()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    setDrawerOpen(false)
  }, [location.pathname])

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 px-2.5">
      {NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          className={({ isActive }) =>
            cn(
              'focus-ring group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors',
              isActive
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
            )
          }
        >
          {({ isActive }) => (
            <>
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors',
                  isActive ? 'bg-white text-indigo-600 shadow-sm' : 'bg-slate-100/70 text-slate-500 group-hover:bg-white',
                )}
              >
                {item.icon}
              </span>
              <span className="flex-1 truncate">{item.label}</span>
              <span
                className={cn(
                  'text-[10px] font-normal uppercase tracking-wide transition-opacity',
                  isActive ? 'text-indigo-400' : 'text-slate-300',
                )}
              >
                {item.hint}
              </span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )

  const sidebarBody = (
    <>
      <div className="flex items-center gap-2.5 px-4 py-4">
        <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-600/25">
          <BookIcon className="size-[18px]" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-semibold tracking-tight text-slate-900">知识库后台</p>
          <p className="truncate text-[11px] text-slate-400">{tenant?.name ?? 'Aurora'}</p>
        </div>
      </div>

      <div className="mx-3 mb-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
        <div className="flex items-baseline justify-between">
          <span className="text-[11px] text-slate-500">已学习分片</span>
          <span className="text-[13px] font-semibold tabular-nums text-slate-800">{formatNumber(stats?.chunks ?? 0)}</span>
        </div>
        <div className="mt-1 flex items-baseline justify-between">
          <span className="text-[11px] text-slate-500">文档 / 会话</span>
          <span className="text-[12px] font-medium tabular-nums text-slate-600">
            {stats?.ready ?? 0}/{stats?.documents ?? 0} · {stats?.conversations ?? 0}
          </span>
        </div>
      </div>

      {nav}

      <div className="mt-2 border-t border-slate-100 p-2.5">
        <a
          href="/"
          target="_blank"
          rel="noreferrer"
          className="focus-ring flex items-center gap-2 rounded-xl px-2.5 py-2 text-[12.5px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
        >
          <ExternalIcon className="size-4" />
          打开演示站
        </a>
        <div className="mt-1 flex items-center gap-2 rounded-xl px-2.5 py-2">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[11px] font-semibold text-white">
            {initials(user?.name ?? 'Admin')}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-medium text-slate-800">{user?.name ?? 'Admin'}</p>
            <p className="truncate text-[11px] text-slate-400">{user?.email ?? ''}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            title="退出登录"
            aria-label="退出登录"
            className="focus-ring rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-rose-600"
          >
            <LogoutIcon className="size-4" />
          </button>
        </div>
      </div>
    </>
  )

  return (
    <div className="flex min-h-screen bg-[#f6f7fb]">
      <aside className="sticky top-0 hidden h-screen w-[236px] shrink-0 flex-col border-r border-slate-200/70 bg-white/80 backdrop-blur lg:flex">
        {sidebarBody}
      </aside>

      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="关闭菜单"
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative flex h-full w-[258px] flex-col bg-white shadow-2xl">{sidebarBody}</aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200/70 bg-[#f6f7fb]/85 px-4 backdrop-blur-md sm:px-6 lg:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="打开菜单"
            className="focus-ring rounded-lg p-1.5 text-slate-600 hover:bg-slate-200/60"
          >
            <MenuIcon className="size-5" />
          </button>
          <span className="text-[13.5px] font-semibold text-slate-800">知识库后台</span>
          <span className="ml-auto text-[11px] text-slate-400">{formatRelative(new Date().toISOString())}</span>
        </header>

        <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
