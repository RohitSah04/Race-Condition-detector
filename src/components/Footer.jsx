export default function Footer() {
  const TECHS = ['React', 'GSAP', 'Spline', 'D3.js', 'Monaco', 'Tailwind']

  return (
    <footer id="footer" className="relative z-10 py-12 px-10"
      style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
      <div className="max-w-6xl mx-auto flex flex-col items-center gap-5">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg,#6366f1,#a855f7)', boxShadow: '0 0 16px rgba(99,102,241,0.4)' }}>
            <div className="flex flex-col gap-0.5">
              <span className="block h-0.5 w-3 bg-white rounded" />
              <span className="block h-0.5 w-2 bg-white rounded" />
              <span className="block h-0.5 w-2.5 bg-white rounded" />
            </div>
          </div>
          <span className="text-base font-bold"
            style={{ background: 'linear-gradient(135deg,#fff,rgba(255,255,255,0.7))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            RaceGuard
          </span>
        </div>

        <p className="text-sm" style={{ color: '#475569' }}>
          Making multithreaded code safe, one race at a time.
        </p>

        {/* Tech badges */}
        

        <p className="text-xs" style={{ color: '#334155' }}>
          Made By: Shri satya, Rohit and Shivam sharma  
        </p>
      </div>
    </footer>
  )
}
