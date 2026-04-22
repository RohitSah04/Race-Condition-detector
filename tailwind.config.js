/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        'rg-bg':       '#050811',
        'rg-bg2':      '#080d1a',
        'rg-indigo':   '#6366f1',
        'rg-purple':   '#a855f7',
        'rg-cyan':     '#06b6d4',
        'rg-green':    '#10b981',
        'rg-amber':    '#f59e0b',
        'rg-red':      '#ef4444',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      animation: {
        'pulse-dot':    'pulseDot 1.5s ease infinite',
        'float-card':   'floatCard 6s ease-in-out infinite',
        'gradient':     'gradientShift 4s ease infinite',
        'spin-slow':    'spin 2s linear infinite',
        'danger-pulse': 'dangerPulse 1.2s ease-in-out infinite',
      },
      keyframes: {
        pulseDot:      { '0%,100%': { transform:'scale(1)',opacity:'1' }, '50%': { transform:'scale(1.4)',opacity:'0.7' } },
        floatCard:     { '0%,100%': { transform:'translateY(0) rotate(-2deg)' }, '50%': { transform:'translateY(-15px) rotate(-2deg)' } },
        gradientShift: { '0%,100%': { backgroundPosition:'0% 50%' }, '50%': { backgroundPosition:'100% 50%' } },
        dangerPulse:   { '0%,100%': { boxShadow:'0 0 0 0 rgba(239,68,68,0)' }, '50%': { boxShadow:'0 0 0 4px rgba(239,68,68,0.2)' } },
      },
      backdropBlur: { xl: '20px' },
    },
  },
  plugins: [],
}
