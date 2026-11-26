import { EmbedSnippet } from './EmbedSnippet'
import { Features } from './Features'
import { Hero } from './Hero'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'

interface LandingPageProps {
  onOpenChat: () => void
}

export function LandingPage({ onOpenChat }: LandingPageProps) {
  return (
    <div id="top" className="relative min-h-screen overflow-x-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[860px] overflow-hidden">
        <div className="absolute -left-40 -top-32 h-[460px] w-[460px] rounded-full bg-brand-200/45 blur-[110px]" />
        <div className="absolute -right-32 top-4 h-[520px] w-[520px] rounded-full bg-brand-100/60 blur-[130px]" />
        <div className="absolute inset-0 bg-gradient-to-b from-white/70 via-white/20 to-transparent" />
      </div>

      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-60 [background-image:linear-gradient(to_right,rgba(15,23,42,0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgba(15,23,42,0.045)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]"
      />

      <SiteHeader onOpenChat={onOpenChat} />

      <main>
        <Hero onOpenChat={onOpenChat} />
        <Features />
        <EmbedSnippet />
      </main>

      <SiteFooter />
    </div>
  )
}
