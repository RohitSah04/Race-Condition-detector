import { useEffect, useRef } from 'react'
import * as d3 from 'd3'

const THREAD_COLORS = ['#6366f1','#a855f7','#06b6d4','#10b981','#f59e0b','#ef4444']

export default function ThreadGraph({ data }) {
  const containerRef = useRef(null)
  const simRef       = useRef(null)

  useEffect(() => {
    if (!data) return
    const container = containerRef.current
    if (!container) return

    // Clear previous render
    d3.select(container).selectAll('*').remove()
    if (simRef.current) { simRef.current.stop(); simRef.current = null }

    const W = container.clientWidth || 860
    const H = 420

    const svg = d3.select(container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', H)
      .attr('viewBox', `0 0 ${W} ${H}`)

    // ── Defs ──
    const defs = svg.append('defs')

    // Arrow markers
    const markerCfg = { danger: '#ef4444', warning: '#f59e0b', safe: '#10b981' }
    Object.entries(markerCfg).forEach(([k, color]) => {
      defs.append('marker')
        .attr('id', `arrow-${k}`)
        .attr('markerWidth', 8).attr('markerHeight', 8)
        .attr('refX', 26).attr('refY', 3)
        .attr('orient', 'auto')
        .append('path')
        .attr('d', 'M 0 0 L 0 6 L 8 3 z')
        .attr('fill', color)
    })

    // Glow filters
    Object.entries(markerCfg).forEach(([k, color]) => {
      const filter = defs.append('filter').attr('id', `glow-${k}`).attr('x', '-50%').attr('y', '-50%').attr('width', '200%').attr('height', '200%')
      filter.append('feGaussianBlur').attr('stdDeviation', k === 'danger' ? 4 : 2).attr('result', 'blur')
      const merge = filter.append('feMerge')
      merge.append('feMergeNode').attr('in', 'blur')
      merge.append('feMergeNode').attr('in', 'SourceGraphic')
    })

    // ── Nodes ──
    const threadNodes = data.threads.map((name, i) => ({
      id: name, type: 'thread', label: name,
      x: 80 + (i % 5) * ((W - 160) / Math.max(4, data.threads.length)),
      y: 80,
    }))

    const varNodes = data.vars.map((name, i) => ({
      id: `var_${name}`, type: 'var', label: name,
      x: 120 + i * ((W - 240) / Math.max(1, data.vars.length - 1 || 1)),
      y: H - 100,
    }))

    const allNodes = [...threadNodes, ...varNodes]

    // ── Links ──
    const seenLinks = new Set()
    const links = []
    data.races.forEach(race => {
      race.threads.forEach(threadName => {
        const key = `${threadName}→var_${race.varName}`
        if (!seenLinks.has(key)) {
          seenLinks.add(key)
          links.push({ source: threadName, target: `var_${race.varName}`, severity: race.severity })
        }
      })
    })

    // ── Background grid ──
    const gridG = svg.append('g').attr('class', 'grid-layer').attr('opacity', 0.03)
    for (let x = 0; x < W; x += 40) {
      gridG.append('line').attr('x1', x).attr('y1', 0).attr('x2', x).attr('y2', H).attr('stroke', '#6366f1').attr('stroke-width', 0.5)
    }
    for (let y = 0; y < H; y += 40) {
      gridG.append('line').attr('x1', 0).attr('y1', y).attr('x2', W).attr('y2', y).attr('stroke', '#6366f1').attr('stroke-width', 0.5)
    }

    // ── Force sim ──
    simRef.current = d3.forceSimulation(allNodes)
      .force('link', d3.forceLink(links).id(d => d.id).distance(160).strength(0.4))
      .force('charge', d3.forceManyBody().strength(-280))
      .force('center', d3.forceCenter(W / 2, H / 2))
      .force('collision', d3.forceCollide().radius(50))
      .force('bounds', () => {
        allNodes.forEach(d => {
          d.x = Math.max(50, Math.min(W - 50, d.x))
          d.y = Math.max(40, Math.min(H - 40, d.y))
        })
      })
      .alphaDecay(0.025)

    // ── Link layer ──
    const linkG = svg.append('g')
    const linkSel = linkG.selectAll('line')
      .data(links).join('line')
      .attr('stroke', d => markerCfg[d.severity] || '#6366f1')
      .attr('stroke-width', d => d.severity === 'danger' ? 2.2 : 1.6)
      .attr('stroke-opacity', 0.75)
      .attr('marker-end', d => `url(#arrow-${d.severity})`)
      .attr('filter', d => d.severity === 'danger' ? 'url(#glow-danger)' : null)

    // ── Thread nodes ──
    const threadG = svg.append('g').selectAll('g.tn')
      .data(threadNodes).join('g').attr('class', 'tn')
      .style('cursor', 'grab')
      .call(
        d3.drag()
          .on('start', (e, d) => { if (!e.active) simRef.current?.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y })
          .on('drag',  (e, d) => { d.fx = e.x; d.fy = e.y })
          .on('end',   (e, d) => { if (!e.active) simRef.current?.alphaTarget(0); d.fx = null; d.fy = null })
      )

    // glow rings
    threadG.append('circle').attr('r', 30).attr('fill', 'none')
      .attr('stroke', (d, i) => THREAD_COLORS[i % THREAD_COLORS.length])
      .attr('stroke-width', 1).attr('stroke-opacity', 0.25)

    threadG.append('circle').attr('r', 20)
      .attr('fill', (d, i) => THREAD_COLORS[i % THREAD_COLORS.length])
      .attr('filter', (d, i) => {
        const c = THREAD_COLORS[i % THREAD_COLORS.length]
        return c === '#ef4444' ? 'url(#glow-danger)' : c === '#f59e0b' ? 'url(#glow-warning)' : 'url(#glow-safe)'
      })
      .style('opacity', 0)
      .transition().duration(700).delay((d, i) => i * 120)
      .style('opacity', 1)

    threadG.append('text')
      .text(d => d.label.replace('Thread-', 'T').replace('Pool-', 'P'))
      .attr('fill', '#fff')
      .attr('font-size', 11)
      .attr('font-family', "'JetBrains Mono', monospace")
      .attr('font-weight', 700)
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')

    // label below circle
    threadG.append('text')
      .text(d => d.label)
      .attr('y', 32)
      .attr('fill', '#94a3b8')
      .attr('font-size', 9)
      .attr('font-family', "'Inter', sans-serif")
      .attr('text-anchor', 'middle')

    // ── Var nodes ──
    const varG = svg.append('g').selectAll('g.vn')
      .data(varNodes).join('g').attr('class', 'vn')
      .style('cursor', 'grab')
      .call(
        d3.drag()
          .on('start', (e, d) => { if (!e.active) simRef.current?.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y })
          .on('drag',  (e, d) => { d.fx = e.x; d.fy = e.y })
          .on('end',   (e, d) => { if (!e.active) simRef.current?.alphaTarget(0); d.fx = null; d.fy = null })
      )

    varG.append('rect')
      .attr('x', -44).attr('y', -18)
      .attr('width', 88).attr('height', 36).attr('rx', 8)
      .attr('fill', d => {
        const inRace = data.races.some(r => `var_${r.varName}` === d.id && r.severity === 'danger')
        return inRace ? 'rgba(239,68,68,0.2)' : 'rgba(99,102,241,0.18)'
      })
      .attr('stroke', d => {
        const inRace = data.races.some(r => `var_${r.varName}` === d.id && r.severity === 'danger')
        return inRace ? '#ef4444' : '#6366f1'
      })
      .attr('stroke-width', 1.5)
      .attr('filter', d => {
        const inRace = data.races.some(r => `var_${r.varName}` === d.id && r.severity === 'danger')
        return inRace ? 'url(#glow-danger)' : 'url(#glow-safe)'
      })
      .style('opacity', 0)
      .transition().duration(700).delay(500)
      .style('opacity', 1)

    varG.append('text')
      .text(d => d.label)
      .attr('fill', '#f1f5f9')
      .attr('font-size', 11)
      .attr('font-family', "'JetBrains Mono', monospace")
      .attr('font-weight', 600)
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')

    // ── Tooltip ──
    const tooltip = document.createElement('div')
    tooltip.className = 'd3-tooltip'
    container.appendChild(tooltip)

    threadG.on('mouseover', (e, d) => {
      const races = data.races.filter(r => r.threads.includes(d.label))
      tooltip.innerHTML = `<strong>${d.label}</strong><br/>${races.length
        ? races.map(r => `Racing on <code>${r.varName}</code>`).join('<br/>')
        : 'No races detected'}`
      tooltip.classList.add('visible')
    }).on('mousemove', e => {
      const r = container.getBoundingClientRect()
      tooltip.style.left = (e.clientX - r.left + 12) + 'px'
      tooltip.style.top  = (e.clientY - r.top  - 8)  + 'px'
    }).on('mouseout', () => tooltip.classList.remove('visible'))

    varG.on('mouseover', (e, d) => {
      const varName = d.label
      const races   = data.races.filter(r => r.varName === varName)
      tooltip.innerHTML = `<strong>${varName}</strong><br/>${races.length
        ? `${races.length} race condition(s) — ${races[0].type}`
        : 'No races detected'}`
      tooltip.classList.add('visible')
    }).on('mousemove', e => {
      const r = container.getBoundingClientRect()
      tooltip.style.left = (e.clientX - r.left + 12) + 'px'
      tooltip.style.top  = (e.clientY - r.top  - 8)  + 'px'
    }).on('mouseout', () => tooltip.classList.remove('visible'))

    // ── Tick ──
    simRef.current.on('tick', () => {
      linkSel
        .attr('x1', d => d.source.x).attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x).attr('y2', d => d.target.y)
      threadG.attr('transform', d => `translate(${d.x},${d.y})`)
      varG.attr('transform',    d => `translate(${d.x},${d.y})`)
    })

    return () => {
      simRef.current?.stop()
      if (container.contains(tooltip)) container.removeChild(tooltip)
    }
  }, [data])

  const resetSim = () => {
    if (simRef.current) simRef.current.alpha(1).restart()
  }

  return (
    <div className="glass-card mb-6">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'rgba(16,185,129,0.15)', color: '#10b981' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="2"/>
              <path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48 2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48 2.83-2.83"/>
            </svg>
          </div>
          <span className="font-semibold text-[15px]">Thread Interaction Graph</span>
        </div>

        <div className="flex items-center gap-4">
          {/* Legend */}
          <div className="flex gap-4">
            {[['#10b981','Safe'],['#f59e0b','Potential'],['#ef4444','Race Condition']].map(([c,l]) => (
              <div key={l} className="flex items-center gap-1.5 text-xs" style={{ color: '#94a3b8' }}>
                <div className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ background: c, boxShadow: `0 0 6px ${c}` }} />
                {l}
              </div>
            ))}
          </div>
          <button onClick={resetSim} className="btn-ghost btn-sm flex items-center gap-1.5">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.51"/>
            </svg>
            Reset
          </button>
        </div>
      </div>

      {/* Graph area */}
      <div className="relative" style={{ minHeight: 420 }}>
        {!data ? (
          <div className="flex flex-col items-center justify-center gap-3 h-[420px]"
            style={{ color: '#475569' }}>
            <div style={{ opacity: 0.3 }}>
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="12" cy="12" r="2"/>
                <path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48 2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48 2.83-2.83"/>
              </svg>
            </div>
            <p className="text-sm font-medium">Run analysis to see the thread interaction graph</p>
          </div>
        ) : (
          <div ref={containerRef} className="relative z-10" style={{ height: 420, width: '100%' }} />
        )}
      </div>
    </div>
  )
}
