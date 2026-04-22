import { useEffect, useRef } from 'react'
import { gsap } from 'gsap'

function HeroMiniCanvas() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const W = canvas.width, H = canvas.height

    const threads = [
      { x: 60,  y: 60,  vx: 1.2,  vy: 0.5,  color: '#6366f1', label: 'T1' },
      { x: 200, y: 80,  vx: -0.8, vy: 0.9,  color: '#a855f7', label: 'T2' },
      { x: 360, y: 50,  vx: 0.5,  vy: 1.1,  color: '#06b6d4', label: 'T3' },
      { x: 100, y: 170, vx: 1.0,  vy: -0.7, color: '#10b981', label: 'T4' },
    ]
    const sharedVars = [
      { x: 240, y: 120, label: 'counter', collision: false },
      { x: 360, y: 160, label: 'balance', collision: false },
    ]
    let frame = 0, raf

    const draw = () => {
      ctx.clearRect(0, 0, W, H)
      threads.forEach(t => {
        ctx.beginPath(); ctx.arc(t.x, t.y, 22, 0, Math.PI * 2)
        ctx.fillStyle = t.color + '18'; ctx.fill()
      })
      threads.forEach(t => {
        sharedVars.forEach(v => {
          const dx = v.x - t.x, dy = v.y - t.y
          const dist = Math.sqrt(dx*dx + dy*dy)
          if (dist < 160) {
            v.collision = dist < 90
            const alpha = Math.max(0, 1 - dist / 160)
            ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(v.x, v.y)
            ctx.strokeStyle = v.collision ? `rgba(239,68,68,${alpha*0.8})` : `rgba(99,102,241,${alpha*0.4})`
            ctx.lineWidth = v.collision ? 2 : 1; ctx.stroke()
          }
        })
      })
      sharedVars.forEach(v => {
        const pulse = v.collision ? 4 + Math.sin(frame * 0.15) * 3 : 0
        ctx.beginPath(); ctx.roundRect(v.x - 34, v.y - 14, 68, 28, 6)
        ctx.fillStyle = v.collision ? 'rgba(239,68,68,0.2)' : 'rgba(99,102,241,0.15)'
        ctx.strokeStyle = v.collision ? '#ef4444' : '#6366f1'
        ctx.lineWidth = 1.5; ctx.fill(); ctx.stroke()
        if (v.collision && pulse > 0) {
          ctx.beginPath(); ctx.roundRect(v.x-34-pulse, v.y-14-pulse, 68+pulse*2, 28+pulse*2, 6)
          ctx.strokeStyle = `rgba(239,68,68,${0.4 - pulse*0.05})`; ctx.lineWidth = 1; ctx.stroke()
        }
        ctx.fillStyle = '#f1f5f9'; ctx.font = 'bold 11px JetBrains Mono, monospace'
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(v.label, v.x, v.y)
      })
      threads.forEach(t => {
        ctx.beginPath(); ctx.arc(t.x, t.y, 16, 0, Math.PI * 2)
        ctx.fillStyle = t.color; ctx.fill()
        ctx.fillStyle = 'white'; ctx.font = 'bold 10px JetBrains Mono, monospace'
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t.label, t.x, t.y)
        t.x += t.vx; t.y += t.vy
        if (t.x < 20 || t.x > W-20) t.vx *= -1
        if (t.y < 20 || t.y > H-20) t.vy *= -1
      })
      frame++; raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <canvas ref={canvasRef} width={480} height={240} />
  )
}

export default function HeroSection({ onAnalyze, onDemo }) {
  const heroRef   = useRef(null)
  const contentRef = useRef(null)

  useEffect(() => {
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
    tl.from('.hero-badge-anim',  { y: -20, opacity: 0, duration: 0.6, delay: 0.2 })
      .from('#title-l1',         { y: 40, opacity: 0, duration: 0.7, ease: 'back.out(1.7)' }, '-=0.3')
      .from('#title-l2',         { y: 40, opacity: 0, duration: 0.7, ease: 'back.out(1.7)' }, '-=0.5')
      .from('#title-l3',         { y: 40, opacity: 0, duration: 0.7, ease: 'back.out(1.7)' }, '-=0.5')
      .from('.hero-sub-anim',    { y: 24, opacity: 0, duration: 0.6 }, '-=0.3')
      .from('.hero-cta-anim',    { y: 24, opacity: 0, duration: 0.6 }, '-=0.3')
      .from('.hero-stats-anim',  { y: 24, opacity: 0, duration: 0.6 }, '-=0.3')
      .from('.hero-visual-anim', { x: 60, opacity: 0, duration: 0.8 }, '-=0.6')

    // Parallax
    const onMove = (e) => {
      if (!contentRef.current || window.scrollY > window.innerHeight) return
      const x = (e.clientX / window.innerWidth  - 0.5) * 20
      const y = (e.clientY / window.innerHeight - 0.5) * 20
      gsap.to(contentRef.current, { x: x*0.25, y: y*0.25, duration: 0.8, ease: 'power1.out' })
    }
    window.addEventListener('mousemove', onMove)
    return () => window.removeEventListener('mousemove', onMove)
  }, [])

  const STATS = [
    { val: '99.2%', lbl: 'Detection Rate' },
    { val: '<50ms', lbl: 'Analysis Speed' },
    { val: '4',     lbl: 'Languages' },
  ]

  return (
    <section
      ref={heroRef}
      id="hero"
      className="relative min-h-screen flex flex-col items-center justify-center px-10 overflow-hidden"
      style={{ paddingTop: 120, paddingBottom: 80 }}
    >
      {/* Radial glows */}
      <div className="absolute pointer-events-none"
        style={{ top: -200, left: '50%', transform: 'translateX(-50%)', width: 900, height: 600,
          background: 'radial-gradient(ellipse, rgba(99,102,241,0.14) 0%, transparent 70%)' }} />
      <div className="absolute pointer-events-none"
        style={{ bottom: 0, left: '20%', width: 500, height: 400,
          background: 'radial-gradient(ellipse, rgba(168,85,247,0.09) 0%, transparent 70%)' }} />

      {/* Content */}
      <div ref={contentRef} className="relative z-10 text-center max-w-3xl w-full">
        {/* Badge */}
        <div className="hero-badge-anim inline-flex items-center gap-2 rounded-full px-4 py-1.5 mb-8"
          style={{ background: 'rgba(99,102,241,0.15)', border: '1px solid rgba(99,102,241,0.3)', fontSize: 13, color: '#818cf8' }}>
          <div className="pulse-dot" />
          <span className="font-medium">Real-time Race Condition Analysis</span>
        </div>

        {/* Title */}
        <h1 className="font-black leading-[1.05] tracking-tight mb-6"
            style={{ fontSize: 'clamp(48px,7vw,88px)', letterSpacing: -2 }}>
          <span id="title-l1" className="block text-white title-line" style={{ animationDelay: '0s' }}>Visualize.</span>
          <span id="title-l2" className="block text-white title-line" style={{ animationDelay: '0.15s' }}>Detect.</span>
          <span id="title-l3" className="block gradient-text title-line" style={{ animationDelay: '0.3s' }}>Eliminate Race Conditions.</span>
        </h1>

        {/* Subtitle */}
        <p className="hero-sub-anim text-lg leading-relaxed mb-10 mx-auto"
          style={{ color: '#94a3b8', maxWidth: 560 }}>
          RaceGuard analyzes your multithreaded code, maps thread interactions in real-time,
          and pinpoints unsafe resource overlaps — before they crash your production system.
        </p>

        {/* CTA */}
        <div className="hero-cta-anim flex gap-4 justify-center flex-wrap mb-14">
          <button onClick={onAnalyze} className="btn-primary btn-xl">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
            </svg>
            Analyze Code
          </button>
          <button onClick={onDemo} className="btn-ghost btn-xl">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="5 3 19 12 5 21 5 3"/>
            </svg>
            Watch Demo
          </button>
        </div>

        {/* Stats */}
        <div className="hero-stats-anim flex items-center gap-8 justify-center">
          {STATS.map((s, i) => (
            <div key={s.lbl} className="flex items-center gap-8">
              {i > 0 && <div className="w-px h-10" style={{ background: 'rgba(255,255,255,0.08)' }} />}
              <div className="text-center">
                <span className="block text-2xl font-extrabold text-white">{s.val}</span>
                <span className="text-xs font-medium" style={{ color: '#475569' }}>{s.lbl}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Hero visual — floating mini map */}
      <div className="hero-visual-anim absolute z-10"
        style={{ bottom: 80, right: '5%', animation: 'floatCard 6s ease-in-out infinite' }}>
        <div className="glass-card" style={{ width: 520, padding: 0, overflow: 'hidden' }}>
          <div className="flex items-center gap-3 px-4 py-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
            <div className="flex gap-1.5">
              {['#ef4444','#f59e0b','#10b981'].map(c => (
                <span key={c} className="block w-3 h-3 rounded-full" style={{ background: c, boxShadow: `0 0 6px ${c}80` }} />
              ))}
            </div>
            <span className="flex-1 text-xs font-semibold" style={{ color: '#94a3b8' }}>Thread Execution Map</span>
            <div className="flex items-center gap-1.5 text-xs font-bold tracking-widest" style={{ color: '#10b981' }}>
              <div className="pulse-dot small" /> LIVE
            </div>
          </div>
          <HeroMiniCanvas />
        </div>
      </div>

      {/* Scroll hint */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 z-10"
        style={{ color: '#475569', fontSize: 12, animation: 'fadeInUp 0.6s ease 1.2s both' }}>
        <span>Scroll to analyze</span>
        <div style={{ width: 24, height: 24, borderRight: '2px solid #475569', borderBottom: '2px solid #475569',
          transform: 'rotate(45deg)', animation: 'scrollBounce 1.5s ease infinite' }} />
      </div>
    </section>
  )
}
