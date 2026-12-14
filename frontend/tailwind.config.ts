import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0A0A0A',
        panel: '#111111',
        ink: '#F5F5F5',
      },
      fontFamily: {
        pixel: ["'Silkscreen'", 'monospace'],
        mono: ["'JetBrains Mono'", 'monospace'],
      },
      boxShadow: {
        pixel: '4px 4px 0px #F5F5F5',
      },
      borderRadius: {
        none: '0px',
      },
    },
  },
  plugins: [],
};

export default config;
