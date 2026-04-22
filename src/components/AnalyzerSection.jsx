import { useState, useRef, useEffect, useCallback } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Editor from '@monaco-editor/react'

import { analyzeCode, CODE_SAMPLES } from '../engine'
import MetricsPanel    from './MetricsPanel'
import ThreadGraph     from './ThreadGraph'
import DetectionPanel  from './DetectionPanel'
import SolutionsPanel  from './SolutionsPanel'

gsap.registerPlugin(ScrollTrigger)

const MONACO_LANG_MAP = { cpp: 'cpp', java: 'java', python: 'python', c: 'c' }

const MONACO_THEME_DEF = {
  base: 'vs-dark', inherit: true,
  rules: [
    { token: 'comment',  foreground: '4a5568', fontStyle: 'italic' },
    { token: 'keyword',  foreground: '818cf8' },
    { token: 'string',   foreground: '34d399' },
    { token: 'number',   foreground: 'f472b6' },
    { token: 'type',     foreground: '60a5fa' },
  ],
  colors: {
    'editor.background':                  '#060a14',
    'editor.foreground':                  '#e2e8f0',
    'editorLineNumber.foreground':        '#334155',
    'editorLineNumber.activeForeground':  '#6366f1',
    'editor.selectionBackground':         '#6366f130',
    'editor.lineHighlightBackground':     '#0f172a',
    'editorCursor.foreground':            '#6366f1',
    'editorIndentGuide.background':       '#1e293b',
    'scrollbarSlider.background':         '#1e293b80',
    'scrollbarSlider.hoverBackground':    '#334155',
  },
}

export default function AnalyzerSection({
  analysisData, setAnalysisData,
  currentLang, setCurrentLang,
}) {
  const [analyzing,   setAnalyzing]   = useState(false)
  const [lineCount,   setLineCount]   = useState(null)
  const [activeIssue, setActiveIssue] = useState(null)

  const editorRef    = useRef(null)
  const monacoRef    = useRef(null)
  const decorRef     = useRef([])
  const sectionRef   = useRef(null)

  // ── GSAP scroll reveal ───────────────────────────────
  useEffect(() => {
    const panels = sectionRef.current?.querySelectorAll('.glass-card')
    if (!panels?.length) return
    panels.forEach((el, i) => {
      gsap.fromTo(el,
        { y: 48, opacity: 0 },
        {
          y: 0, opacity: 1, duration: 0.7,
          ease: 'power3.out', delay: i * 0.08,
          scrollTrigger: { trigger: el, start: 'top 88%', once: true },
        }
      )
    })
  }, [])

  // ── Monaco mount ─────────────────────────────────────
  const handleEditorMount = (editor, monaco) => {
    editorRef.current  = editor
    monacoRef.current  = monaco
    monaco.editor.defineTheme('raceguard-dark', MONACO_THEME_DEF)
    monaco.editor.setTheme('raceguard-dark')
    editor.onDidChangeModelContent(() => {
      setLineCount(editor.getModel()?.getLineCount())
    })
    setLineCount(editor.getModel()?.getLineCount())
  }

  // ── Language switch ───────────────────────────────────
  const handleLangChange = (lang) => {
    setCurrentLang(lang)
    if (editorRef.current && monacoRef.current) {
      monacoRef.current.editor.setModelLanguage(editorRef.current.getModel(), MONACO_LANG_MAP[lang])
      editorRef.current.setValue(CODE_SAMPLES[lang])
    }
    setAnalysisData(null)
    setActiveIssue(null)
    decorRef.current = editorRef.current?.deltaDecorations(decorRef.current, []) ?? []
  }

  // ── Run Analysis ─────────────────────────────────────
  const runAnalysis = useCallback(() => {
    setAnalyzing(true)
    const code = editorRef.current?.getValue() ?? CODE_SAMPLES[currentLang]
    setTimeout(() => {
      const result = analyzeCode(code, currentLang)
      setAnalysisData(result)
      setActiveIssue(result.races.length > 0 ? 0 : null)
      setAnalyzing(false)
      // Auto-highlight first race
      if (editorRef.current && monacoRef.current && result.races.length > 0) {
        highlightRace(result.races[0])
      }
    }, 900 + Math.random() * 400)
  }, [currentLang, setAnalysisData])

  // ── Load demo ─────────────────────────────────────────
  const loadDemo = () => {
    if (editorRef.current) editorRef.current.setValue(CODE_SAMPLES[currentLang])
    setTimeout(runAnalysis, 300)
  }

  // ── Issue selection ───────────────────────────────────
  const highlightRace = (race) => {
    if (!editorRef.current || !monacoRef.current) return
    const monaco = monacoRef.current
    const decs = [{
      range: new monaco.Range(race.lines[0], 1, race.lines[1] || race.lines[0], 1000),
      options: {
        isWholeLine: true,
        className: 'race-line-highlight',
        overviewRuler: { color: '#ef4444', position: monaco.editor.OverviewRulerLane.Right },
      },
    }]
    decorRef.current = editorRef.current.deltaDecorations(decorRef.current, decs)
    editorRef.current.revealLineInCenter(race.lines[0])
  }

  const handleSelectIssue = (idx) => {
    setActiveIssue(idx)
    if (analysisData?.races?.[idx]) highlightRace(analysisData.races[idx])
  }

  const LANGS = [
    { id: 'cpp',    label: 'C++' },
    { id: 'java',   label: 'Java' },
    { id: 'python', label: 'Python' },
    { id: 'c',      label: 'C' },
  ]

  return (
    <section id="analyzer" ref={sectionRef}
      className="relative z-10 px-10 pb-24"
      style={{ maxWidth: 1400, margin: '0 auto', paddingTop: 80 }}>

      {/* Section header */}
      <div className="text-center mb-12">
        <h2 className="text-4xl font-extrabold tracking-tight mb-2">Analysis Workspace</h2>
        <p style={{ color: '#94a3b8', fontSize: 16 }}>
          Paste or write multithreaded code — RaceGuard does the rest.
        </p>
      </div>

      {/* ── Row 1: Editor + Metrics ───────────────────── */}
      <div className="flex gap-6 mb-6" style={{ alignItems: 'stretch' }}>

        {/* Code Editor */}
        <div className="glass-card flex flex-col" style={{ flex: 1 }}>
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4"
            style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ background: 'rgba(99,102,241,0.15)', color: '#6366f1' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>
                </svg>
              </div>
              <span className="font-semibold text-[15px]">Code Editor</span>
            </div>

            {/* Language selector */}
            <div className="flex gap-1 p-1 rounded-lg"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
              {LANGS.map(l => (
                <button key={l.id} onClick={() => handleLangChange(l.id)}
                  className={`lang-btn ${currentLang === l.id ? 'active' : ''}`}>
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          {/* Monaco */}
          <div className="flex-1 relative z-10">
            <Editor
              height="360px"
              language={MONACO_LANG_MAP[currentLang]}
              defaultValue={CODE_SAMPLES.cpp}
              onMount={handleEditorMount}
              options={{
                fontSize: 13,
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                lineNumbers: 'on',
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                padding: { top: 16, bottom: 16 },
                renderLineHighlight: 'line',
                smoothScrolling: true,
                cursorBlinking: 'phase',
                cursorSmoothCaretAnimation: 'on',
                contextmenu: false,
                scrollbar: { verticalScrollbarSize: 4, horizontalScrollbarSize: 4 },
                overviewRulerLanes: 0,
                automaticLayout: true,
              }}
              theme="raceguard-dark"
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-5 py-3 relative z-10"
            style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <div className="flex gap-4 text-xs font-mono" style={{ color: '#475569' }}>
              <span>{lineCount ?? '--'} lines</span>
              <span>{LANGS.find(l => l.id === currentLang)?.label}</span>
            </div>
            <div className="flex gap-2">
              <button onClick={loadDemo} className="btn-ghost btn-sm flex items-center gap-1.5">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                  <polyline points="14 2 14 8 20 8"/>
                </svg>
                Load Sample
              </button>
              <button
                onClick={runAnalysis}
                disabled={analyzing}
                className="btn-primary btn-sm flex items-center gap-2"
                style={{ opacity: analyzing ? 0.7 : 1 }}
              >
                {analyzing ? (
                  <>
                    <div style={{ width:14, height:14, border:'2px solid rgba(255,255,255,0.3)', borderTopColor:'white', borderRadius:'50%', animation:'spin 0.6s linear infinite' }} />
                    Analyzing…
                  </>
                ) : (
                  <>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
                    </svg>
                    Analyze
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Metrics */}
        <MetricsPanel data={analysisData} />
      </div>

      {/* ── Row 2: Thread Interaction Graph (fixed, no timeline) ── */}
      <ThreadGraph data={analysisData} />

      {/* ── Row 3: Detection + Solutions ────────────────── */}
      <div className="flex gap-6" style={{ alignItems: 'stretch' }}>
        <DetectionPanel
          data={analysisData}
          activeIssue={activeIssue}
          onSelectIssue={handleSelectIssue}
        />
        <SolutionsPanel
          data={analysisData}
          activeIssue={activeIssue}
        />
      </div>
    </section>
  )
}
