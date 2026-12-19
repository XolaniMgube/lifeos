/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  // Rules in lib hold no classes, but their patterns can look like some.
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}', '!./src/lib/**'],
  // Built at runtime from exercise data, so Tailwind cannot find them itself.
  safelist: ['chest', 'back', 'legs', 'shoulders', 'arms', 'core'].map((m) => `bg-muscle-${m}`),
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
      // Nothing in the interface is smaller than 2xs.
      fontSize: {
        '2xs': ['0.75rem', '1rem'],
        xs: ['0.8125rem', '1.125rem'],
        ui: ['0.875rem', '1.25rem'],
        sm: ['0.9375rem', '1.375rem'],
      },
      colors: {
        bg: {
          base: 'rgb(var(--bg-base) / <alpha-value>)',
          surface: 'rgb(var(--bg-surface) / <alpha-value>)',
          raised: 'rgb(var(--bg-raised) / <alpha-value>)',
          inset: 'rgb(var(--bg-inset) / <alpha-value>)',
        },
        ink: {
          primary: 'rgb(var(--ink-primary) / <alpha-value>)',
          secondary: 'rgb(var(--ink-secondary) / <alpha-value>)',
          tertiary: 'rgb(var(--ink-tertiary) / <alpha-value>)',
          faint: 'rgb(var(--ink-faint) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          dim: 'rgb(var(--accent-dim) / <alpha-value>)',
        },
        pill: 'rgb(var(--pill) / <alpha-value>)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
        warn: 'rgb(var(--warn) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        // Muscle group hues — muted, earthy
        muscle: {
          chest: 'rgb(var(--muscle-chest) / <alpha-value>)',
          back: 'rgb(var(--muscle-back) / <alpha-value>)',
          legs: 'rgb(var(--muscle-legs) / <alpha-value>)',
          shoulders: 'rgb(var(--muscle-shoulders) / <alpha-value>)',
          arms: 'rgb(var(--muscle-arms) / <alpha-value>)',
          core: 'rgb(var(--muscle-core) / <alpha-value>)',
        },
      },
      borderRadius: { card: '14px', control: '9px' },
      boxShadow: { card: 'var(--shadow-card)', overlay: 'var(--shadow-overlay)' },
      letterSpacing: {
        tightest: '-0.04em',
      },
    },
  },
  plugins: [],
};
