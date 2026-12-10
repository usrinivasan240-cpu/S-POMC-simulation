/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        void: '#02050c',
        navy: '#06101f',
        panel: '#0a1628',
        panel2: '#0d1c33',
        line: '#16283f',
        cyan: '#45e6ff',
        blue: '#5b8cff',
        amber: '#ffb648',
        violet: '#b68cff',
        mint: '#4fe3b0',
        danger: '#ff6b7a',
        muted: '#8ba3bd',
      },
      fontFamily: {
        sans: ['"Segoe UI"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Cascadia Code"', '"JetBrains Mono"', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 30px rgba(69,230,255,0.12)',
        panel: '0 18px 50px rgba(0,0,0,0.45)',
      },
      backgroundImage: {
        'grid-fine': 'linear-gradient(rgba(69,230,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(69,230,255,0.035) 1px, transparent 1px)',
      },
      animation: {
        'pulse-slow': 'pulse 4s cubic-bezier(0.4,0,0.6,1) infinite',
        'flow': 'dash 3s linear infinite',
      },
      keyframes: {
        dash: {
          to: { strokeDashoffset: '-40' },
        },
      },
    },
  },
  plugins: [],
}
