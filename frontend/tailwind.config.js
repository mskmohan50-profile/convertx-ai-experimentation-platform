/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#0b0f19',
          900: '#0f1524',
          850: '#131b2e',
          800: '#1a2439',
          700: '#24304a',
          600: '#31405e',
        },
        violet: {
          400: '#818cf8',
          500: '#6366f1',
          600: '#4f46e5',
        },
        electric: {
          400: '#67e8f9',
          500: '#22d3ee',
        },
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(99,102,241,0.25), 0 18px 60px -20px rgba(34,211,238,0.35)',
        panel: '0 24px 70px -32px rgba(0,0,0,0.85)',
      },
      fontFamily: {
        sans: ['Inter', 'Geist', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      keyframes: {
        float: {
          '0%,100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
      },
      animation: {
        float: 'float 7s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
