import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: 'class', // ใช้ class 'dark' ในการ toggle
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        primary: "#3b82f6", // Blue-500
        secondary: "#64748b", // Slate-500
      },
    },
  },
  plugins: [],
};
export default config;