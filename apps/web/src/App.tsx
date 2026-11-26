import { useState } from 'react'
import { ChatWidget, I18nProvider } from '@ai-chat/chat-ui'
import { LandingPage } from './components/landing/LandingPage'
import { ApiBase, TenantKey } from './lib/env'
import { siteCopy } from './lib/siteCopy'

const shouldOpenOnLoad = (): boolean => {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('chat') === 'open'
}

export function App() {
  const [chatOpen, setChatOpen] = useState(shouldOpenOnLoad)

  return (
    // One provider for the whole page: the landing copy is layered on top of the
    // widget dictionary, and the language switch inside the widget drives both.
    <I18nProvider messages={siteCopy}>
      <LandingPage onOpenChat={() => setChatOpen(true)} />
      <ChatWidget
        tenantKey={TenantKey}
        apiBase={ApiBase}
        open={chatOpen}
        onOpenChange={setChatOpen}
      />
    </I18nProvider>
  )
}
