import { useEffect, useRef } from 'react'
import { gsap } from 'gsap'

export default function MetricsPanel({ data }) {
  const gaugeRef = useRef(null)

  useEffect(() => {
    if (!data) return
    const totalArc = 251
    const fillAmt  = (data.riskScore / 100) * totalArc
    const fill     = document.getElementById('gauge-fill')
    const needle   = document.getElementById('gauge-needle')
    if (fill) {
      fill.style.transition = 'stroke-dasharray 1.2s cubic-bezier(0.34,1.56,0.64,1)'
      fill.setAttribute('stroke-dasharray', `${fillAmt} ${totalArc - fillAmt}`)
    }
    if (needle) {
      const angle = -90 + (data.riskScore / 100) * 180
      needle.style.transition = 'transform 1.2s cubic-bezier(0.34,1.56,0.64,1)'
      needle.setAttribute('transform', `rotate(${angle}, 100, 100)`)
    }
    // Animate complexity bar
    setTimeout(() => {
      const bar = document.getElementById('complexity-bar')
      if (bar) bar.style.width = data.complexity + '%'
    }, 200)
  }, [data])

  const GRADE_COLORS = { A: '#10b981', B: '#34d399', C: '#f59e0b', D: '#f97316', F: '#ef4444' }
  const grade = data?.safetyGrade
  const statusCls = data?.races?.some(r => r.severity === 'danger') ? 'badge-danger' : 'badge-success'
  const statusTxt = data?.races?.some(r => r.severity === 'danger')
    ? `${data.races.filter(r => r.severity === 'danger').length} Critical Issues`
    : 'Analysis Complete'

  return (
    <div className="glass-card" style={{ minWidth: 300 }}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'rgba(245,158,11,0.15)', color: '#f59e0b' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 20V10M12 20V4M6 20v-6"/>
            </svg>
          </div>
          <span className="font-semibold text-[15px]">Risk Metrics</span>
        </div>
        <span className={data ? statusCls : 'badge-neutral'}>
          {data ? statusTxt : 'Awaiting Analysis'}
        </span>
      </div>

      {/* Body */}
      <div className="p-5 relative z-10">
        {/* Gauge */}
        <div className="flex flex-col items-center mb-5" ref={gaugeRef}>
          <svg viewBox="0 0 200 120" style={{ width: 200, height: 120 }}>
            <defs>
              <linearGradient id="gauge-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%"   stopColor="#10b981"/>
                <stop offset="50%"  stopColor="#f59e0b"/>
                <stop offset="100%" stopColor="#ef4444"/>
              </linearGradient>
            </defs>
            {/* Track */}
            <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none"
              stroke="rgba(255,255,255,0.08)" strokeWidth="12" strokeLinecap="round"/>
            {/* Fill */}
            <path id="gauge-fill" d="M 20 100 A 80 80 0 0 1 180 100" fill="none"
              stroke="url(#gauge-gradient)" strokeWidth="12" strokeLinecap="round"
              strokeDasharray="0 251"/>
            {/* Needle */}
            <circle cx="100" cy="100" r="6" fill="#6366f1"/>
            <line id="gauge-needle" x1="100" y1="100" x2="100" y2="30"
              stroke="#6366f1" strokeWidth="2.5" strokeLinecap="round"
              transform="rotate(-90, 100, 100)"/>
          </svg>
          <div className="text-center -mt-4">
            <span className="block text-4xl font-extrabold"
              style={{ background: 'linear-gradient(135deg,#6366f1,#a855f7)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              {data?.riskScore ?? '--'}
            </span>
            <span className="text-xs font-medium" style={{ color: '#475569' }}>Risk Score</span>
          </div>
        </div>

        {/* Metric cards */}
        <div className="grid grid-cols-2 gap-2.5 mb-4">
          {[
            {
              label: 'Safety Grade', icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                </svg>
              ),
              value: data?.safetyGrade ?? '—',
              color: GRADE_COLORS[grade] ?? '#f1f5f9',
            },
            {
              label: 'Races Found', icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10"/>
                  <line x1="12" y1="8" x2="12" y2="12"/>
                  <line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
              ),
              value: data?.races?.length ?? '—',
              color: data?.races?.length ? '#ef4444' : '#f1f5f9',
            },
            {
              label: 'Threads', icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="8" y1="6" x2="21" y2="6"/>
                  <line x1="8" y1="12" x2="21" y2="12"/>
                  <line x1="8" y1="18" x2="21" y2="18"/>
                  <line x1="3" y1="6" x2="3.01" y2="6"/>
                  <line x1="3" y1="12" x2="3.01" y2="12"/>
                  <line x1="3" y1="18" x2="3.01" y2="18"/>
                </svg>
              ),
              value: data?.threadCount ?? '—',
              color: '#f1f5f9',
            },
            {
              label: 'Shared Vars', icon: (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <ellipse cx="12" cy="5" rx="9" ry="3"/>
                  <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/>
                  <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>
                </svg>
              ),
              value: data?.varCount ?? '—',
              color: '#f1f5f9',
            },
          ].map(m => (
            <div key={m.label} className="rounded-xl p-3 hover:border-white/20 transition-all"
              style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <div className="flex items-center justify-between mb-1.5 text-[11px] font-medium" style={{ color: '#94a3b8' }}>
                <span>{m.label}</span>
                <span style={{ color: '#475569' }}>{m.icon}</span>
              </div>
              <div className="text-[22px] font-extrabold" style={{ color: m.color }}>{m.value}</div>
            </div>
          ))}
        </div>

        {/* Complexity */}
        <div>
          <div className="flex justify-between text-xs font-medium mb-2" style={{ color: '#94a3b8' }}>
            <span>Code Complexity</span>
            <span>{data?.complexityLabel ?? '—'}</span>
          </div>
          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
            <div id="complexity-bar" className="h-full rounded-full transition-all duration-1000" style={{
              width: '0%',
              background: 'linear-gradient(90deg, #10b981, #f59e0b, #ef4444)',
            }}/>
          </div>
        </div>
      </div>
    </div>
  )
}
