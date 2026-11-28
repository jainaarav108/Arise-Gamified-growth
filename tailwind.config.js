/** @type {import('tailwindcss').Config} */
// "The Gate" palette. Names are kept from v1 so every screen picks up the new look:
// glow = system ice, gold = reward ember, danger = penalty crimson, mana = guild jade.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        void: '#07090d',
        panel: '#0e131b',
        raised: '#151c27',
        edge: '#222c3b',
        glow: '#5ce1ff',
        glow2: '#a8eeff',
        mana: '#3ddc97',
        cobalt: '#4d7cff',
        danger: '#ff3d5a',
        gold: '#ffb547',
        ink: '#e8edf5',
        dim: '#8a94a6',
      },
      fontFamily: {
        display: ['"Chakra Petch"', 'system-ui', 'sans-serif'],
        body: ['"Inter Tight"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(92,225,255,.35), 0 8px 30px -10px rgba(92,225,255,.35)',
        danger: '0 0 0 1px rgba(255,61,90,.45), 0 10px 40px -10px rgba(255,61,90,.55)',
        ember: '0 0 0 1px rgba(255,181,71,.4), 0 8px 30px -10px rgba(255,181,71,.5)',
        dock: '0 -1px 0 rgba(255,255,255,.04), 0 20px 50px -10px rgba(0,0,0,.8)',
      },
    },
  },
  plugins: [],
};
