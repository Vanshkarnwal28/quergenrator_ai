/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        navy: {
          950: '#000000',
          900: '#06080c',
          850: '#0b0f15',
          800: '#10151e',
          700: '#1b2430',
        },
        brand: {
          ocean: '#1d6996',
          oceanHover: '#247db0',
          cyan: '#76c7db',
          ice: '#8ad8ea',
          amber: '#f5a451',
          gold: '#ffd599',
        },
        // Remap indigo/violet utilities gently to the Neo4j oceanic/ice-cyan system across existing pages
        indigo: {
          50: '#eef8fb',
          100: '#d7eef5',
          200: '#b3dfeb',
          300: '#76c7db',
          400: '#4eaac4',
          500: '#1d6996',
          600: '#185980',
          700: '#14496a',
          800: '#103953',
          900: '#0c2a3e',
          950: '#061824',
        },
        violet: {
          200: '#b3dfeb',
          300: '#8ad8ea',
          400: '#5ab4cc',
          500: '#247db0',
          600: '#1b6490',
        },
      },
      boxShadow: {
        glow: '0 0 50px -15px rgba(118, 199, 219, 0.25)',
        'glow-sm': '0 0 24px -8px rgba(29, 105, 150, 0.45)',
      },
      animation: {
        'fade-in': 'fadeIn 0.35s ease-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'pulse-slow': 'pulse 3.5s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        fadeIn: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        slideUp: { '0%': { opacity: '0', transform: 'translateY(12px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
      },
    },
  },
  plugins: [],
};
