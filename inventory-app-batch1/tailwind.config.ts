import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#1F3864',
        paper: '#F3F5F9',
      },
    },
  },
  plugins: [],
};

export default config;
