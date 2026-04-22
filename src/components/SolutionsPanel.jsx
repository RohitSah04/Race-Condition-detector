import { useState } from 'react'
import { getFixSuggestion } from '../engine'

function escHtml(str) {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;')
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)
  const handleCopy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }
  return (
    <button
      onClick={handleCopy}
      className="text-xs px-2.5 py-1 rounded-md transition-all font-medium"
      style={{
        background: copied ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.07)',
        border: `1px solid ${copied ? 'rgba(16,185,129,0.4)' : 'rgba(255,255,255,0.1)'}`,
        color: copied ? '#10b981' : '#94a3b8',
      }}
    >
      {copied ? '✓ Copied' : 'Copy'}
    </button>
  )
}

export default function SolutionsPanel({ data, activeIssue }) {
  const [activeFix, setActiveFix] = useState('mutex')
  const FIX_TYPES = ['mutex', 'semaphore', 'atomic']

  const race = data?.races?.[activeIssue]
  const fix  = race ? getFixSuggestion(race, activeFix, data.lang) : null

  return (
    <div className="glass-card flex flex-col" style={{ flex: 1 }}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'rgba(6,182,212,0.15)', color: '#06b6d4' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9.663 17h4.673M12 3v1m6.364 1.636-.707.707M21 12h-1M4 12H3m3.343-5.657-.707-.707m2.828 9.9a5 5 0 1 1 7.072 0l-.548.547A3.374 3.374 0 0 0 14 18.469V19a2 2 0 1 1-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
            </svg>
          </div>
          <span className="font-semibold text-[15px]">AI Fix Suggestions</span>
        </div>

        {/* Fix type tabs */}
        <div className="flex gap-1 p-1 rounded-lg" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
          {FIX_TYPES.map(f => (
            <button key={f} onClick={() => setActiveFix(f)}
              className={`fix-tab capitalize ${activeFix === f ? 'active' : ''}`}>
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="p-4 overflow-y-auto relative z-10 flex-1" style={{ maxHeight: 380 }}>
        {!fix ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12" style={{ color: '#475569' }}>
            <div style={{ opacity: 0.35 }}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M9.663 17h4.673M12 3v1m6.364 1.636-.707.707M21 12h-1M4 12H3m3.343-5.657-.707-.707m2.828 9.9a5 5 0 1 1 7.072 0l-.548.547A3.374 3.374 0 0 0 14 18.469V19a2 2 0 1 1-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
              </svg>
            </div>
            <p className="text-sm font-medium">Fixes appear after analysis</p>
            <span className="text-xs" style={{ color: '#334155' }}>Select a detected issue to view suggestions</span>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Diff blocks */}
            <div className="grid grid-cols-2 gap-3">
              {/* Before */}
              <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(239,68,68,0.25)' }}>
                <div className="flex items-center justify-between px-3 py-2"
                  style={{ background: 'rgba(239,68,68,0.1)', borderBottom: '1px solid rgba(239,68,68,0.2)' }}>
                  <span className="text-xs font-semibold" style={{ color: '#f87171' }}>
                    ❌ Before — {race.varName}
                  </span>
                  <CopyButton text={fix.before} />
                </div>
                <pre className="diff-code p-3 text-[11px] leading-relaxed"
                  style={{ background: 'rgba(239,68,68,0.05)' }}
                  dangerouslySetInnerHTML={{ __html: escHtml(fix.before) }} />
              </div>

              {/* After */}
              <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(16,185,129,0.25)' }}>
                <div className="flex items-center justify-between px-3 py-2"
                  style={{ background: 'rgba(16,185,129,0.1)', borderBottom: '1px solid rgba(16,185,129,0.2)' }}>
                  <span className="text-xs font-semibold" style={{ color: '#34d399' }}>
                    ✅ After — {activeFix}
                  </span>
                  <CopyButton text={fix.after} />
                </div>
                <pre className="diff-code p-3 text-[11px] leading-relaxed"
                  style={{ background: 'rgba(16,185,129,0.05)' }}
                  dangerouslySetInnerHTML={{ __html: escHtml(fix.after) }} />
              </div>
            </div>

            {/* Explanation */}
            <div className="rounded-xl p-4 text-sm leading-relaxed"
              style={{ background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)', color: '#94a3b8' }}
              dangerouslySetInnerHTML={{ __html: fix.explanation }} />
          </div>
        )}
      </div>
    </div>
  )
}
