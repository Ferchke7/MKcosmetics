/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: '#261E1A',
          light: '#3D322C',
          deep: '#2B221E',
        },
        muted: '#73665E',
        line: '#EDE3DA',
        blush: {
          DEFAULT: '#F7ECE8',
          soft: '#FDF1F0',
        },
        kraft: {
          DEFAULT: '#B88663',
          hover: '#9F6F4E',
          light: '#D4A584',
          soft: '#F7ECE8',
          deep: '#855A3E',
        },
        sand: {
          DEFAULT: '#F2E7DF',
          soft: '#FCF9F5',
          deep: '#E8DBD0',
        },
        cream: {
          DEFAULT: '#FCF9F5',
          soft: '#FCF9F5',
          deep: '#F2E7DF',
        },
        paper: '#FFFFFF',
        gold: {
          DEFAULT: '#B88663',
          hover: '#9F6F4E',
          dark: '#855A3E',
          soft: '#F7ECE8',
          accent: '#CFA07E',
        },
        sale: '#C86D6B',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['Manrope', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      borderRadius: {
        card: '20px',
        pill: '9999px',
      },
      boxShadow: {
        'soft': '0 4px 20px -4px rgba(64, 40, 30, 0.06), 0 1px 4px rgba(64, 40, 30, 0.03)',
        'soft-lg': '0 16px 36px -8px rgba(64, 40, 30, 0.08), 0 4px 12px rgba(64, 40, 30, 0.04)',
        'gold-glow': '0 0 25px rgba(184, 134, 99, 0.25)',
      },
    },
  },
  plugins: [],
}
