/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/**/*.{vue,js,ts,jsx,tsx,html}'],
  theme: {
    extend: {
      colors: {
        'app-black': 'rgb(var(--app-black) / <alpha-value>)',
        'app-dark': 'rgb(var(--app-dark) / <alpha-value>)',
        'app-gray': 'rgb(var(--app-gray) / <alpha-value>)',
        'app-border': 'rgb(var(--app-border) / <alpha-value>)',
        'app-text': 'rgb(var(--app-text) / <alpha-value>)',
        'app-muted': 'rgb(var(--app-muted) / <alpha-value>)',
        'app-orange': 'rgb(var(--app-orange) / <alpha-value>)',
        'app-orange-dark': 'rgb(var(--app-orange-dark) / <alpha-value>)',
        'app-success': 'rgb(var(--app-success) / <alpha-value>)',
        'app-error': 'rgb(var(--app-error) / <alpha-value>)',
      },
      fontFamily: {
        'mono': ['SF Mono', 'Menlo', 'Monaco', 'monospace'],
      },
    },
  },
  plugins: [],
}
