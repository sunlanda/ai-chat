import { createContext, useContext, type ReactNode } from 'react'
import type { ResolvedChatConfig } from './config'

const ChatConfigContext = createContext<ResolvedChatConfig | null>(null)

export function ChatConfigProvider({
  value,
  children,
}: {
  value: ResolvedChatConfig
  children: ReactNode
}) {
  return <ChatConfigContext.Provider value={value}>{children}</ChatConfigContext.Provider>
}

export function useChatConfig(): ResolvedChatConfig {
  const context = useContext(ChatConfigContext)
  if (!context) throw new Error('useChatConfig must be used inside <ChatConfigProvider>')
  return context
}
