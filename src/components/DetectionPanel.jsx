import { useState } from 'react'

export default function DetectionPanel({ data, activeIssue, onSelectIssue }) {
  return (
    <div className="glass-card flex flex-col" style={{ flex: 1 }}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/>
              <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
          </div>
          <span className="font-semibold text-[15px]">Detected Issues</span>
        </div>
        {data?.races?.length > 0 && (
          <span className="badge-danger">{data.races.length} issue{data.races.length !== 1 ? 's' : ''}</span>
        )}
      </div>

      {/* Body */}
      <div className="p-4 overflow-y-auto relative z-10" style={{ maxHeight: 340 }}>
        {!data?.races?.length ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12" style={{ color: '#475569' }}>
            <div style={{ opacity: 0.35 }}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                <polyline points="22 4 12 14.01 9 11.01"/>
              </svg>
            </div>
            <p className="text-sm font-medium">No races detected yet</p>
            <span className="text-xs text-center" style={{ color: '#334155' }}>Analyze your code to start detection</span>
          </div>
        ) : (
          data.races.map((race, i) => (
            <div
              key={i}
              onClick={() => onSelectIssue(i)}
              className={`issue-card ${race.severity === 'danger' ? 'danger' : 'warning'} ${activeIssue === i ? 'active' : ''}`}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                    <line x1="12" y1="9" x2="12" y2="13"/>
                    <line x1="12" y1="17" x2="12.01" y2="17"/>
                  </svg>
                  {race.type}
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                  style={{
                    background: race.severity === 'danger' ? 'rgba(239,68,68,0.2)' : 'rgba(245,158,11,0.2)',
                    color: race.severity === 'danger' ? '#ef4444' : '#f59e0b',
                    border: `1px solid ${race.severity === 'danger' ? 'rgba(239,68,68,0.4)' : 'rgba(245,158,11,0.4)'}`,
                  }}>
                  {race.severity === 'danger' ? 'CRITICAL' : 'WARNING'}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                {[
                  {
                    icon: <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>,
                    text: <>Variable: <code className="bg-rg-indigo/20 text-indigo-300 px-1 rounded font-mono text-[11px]">{race.varName}</code></>,
                  },
                  {
                    icon: <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>,
                    text: <>Threads: {race.threads.slice(0, 3).map(t => (
                      <code key={t} className="bg-rg-indigo/20 text-indigo-300 px-1 rounded font-mono text-[11px] mr-1">{t}</code>
                    ))}{race.threads.length > 3 && <span style={{ color: '#64748b' }}>+{race.threads.length - 3}</span>}</>,
                  },
                  {
                    icon: <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>,
                    text: <>Lines: <code className="bg-rg-indigo/20 text-indigo-300 px-1 rounded font-mono text-[11px]">L{race.lines[0]}</code>{race.lines[1] !== race.lines[0] && <> – <code className="bg-rg-indigo/20 text-indigo-300 px-1 rounded font-mono text-[11px]">L{race.lines[1]}</code></>}</>,
                  },
                ].map((row, j) => (
                  <div key={j} className="flex items-center gap-2 text-[12px]" style={{ color: '#94a3b8' }}>
                    <span style={{ color: '#475569' }}>{row.icon}</span>
                    {row.text}
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
