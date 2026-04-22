import { useEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'

export default function Navbar({ onLaunch }) {
  const navRef   = useRef(null)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    gsap.from(navRef.current, { y: -60, opacity: 0, duration: 0.8, ease: 'power3.out' })

    const onScroll = () => setScrolled(window.scrollY > 60)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <nav
      ref={navRef}
      className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-10 py-4"
      style={{
        background: scrolled ? 'rgba(5,8,17,0.92)' : 'rgba(5,8,17,0.7)',
        backdropFilter: 'blur(24px)',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        boxShadow: scrolled ? '0 1px 32px rgba(0,0,0,0.5)' : 'none',
        transition: 'background 0.3s, box-shadow 0.3s',
      }}
    >
      {/* Logo */}
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{ background: 'linear-gradient(135deg,#6366f1,#a855f7)', boxShadow: '0 0 20px rgba(99,102,241,0.4)' }}>
          <div className="flex flex-col gap-0.5">
            <span className="block h-0.5 w-3.5 bg-white rounded" />
            <span className="block h-0.5 w-2.5 bg-white rounded" />
            <span className="block h-0.5 w-3 bg-white rounded" />
          </div>
        </div>
        <span className="text-lg font-bold tracking-tight"
          style={{ background: 'linear-gradient(135deg,#fff,rgba(255,255,255,0.7))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          RaceGuard
        </span>
        <span className="text-[10px] font-bold tracking-widest text-rg-indigo bg-rg-indigo/10 border border-rg-indigo/30 px-2 py-0.5 rounded-full">BETA</span>
      </div>

      {/* Links */}
      <div className="flex items-center gap-1">
        {['Analyzer', 'Docs', 'API'].map(l => (
          <a key={l} href={l === 'Analyzer' ? '#analyzer' : '#'}
            className="text-[#94a3b8] text-sm font-medium px-4 py-2 rounded-md hover:text-white hover:bg-white/5 transition-all duration-200">
            {l}
          </a>
        ))}
      </div>

      {/* CTA */}
      <button
        onClick={onLaunch}
        className="btn-primary flex items-center gap-2"
      >
        <span>Launch Tool</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M5 12h14M12 5l7 7-7 7"/>
        </svg>
      </button>
    </nav>
  )
}
