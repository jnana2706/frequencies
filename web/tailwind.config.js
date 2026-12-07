/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#05070b', 900: '#0a0e15', 850: '#0e131c', 800: '#121925', 700: '#1a2331', 600: '#243044', 500: '#3a475c' },
        mist: { 100: '#eef2f6', 300: '#b7c0cc', 400: '#8b96a5', 500: '#6b7685' },
        emerald: { 300: '#6ff0a4', 400: '#2fe07a', 500: '#1ed760', 600: '#17b350', 700: '#0f7f3a', 900: '#0b3b22' },
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'] },
      boxShadow: { glow: '0 0 0 1px rgba(30,215,96,.25), 0 8px 30px rgba(30,215,96,.18)' },
    },
  },
  plugins: [],
}
