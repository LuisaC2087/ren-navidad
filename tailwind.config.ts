import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        night: "#0B1120",
        ren: { purple: "#7B2FBE", blue: "#1E9BF0", orange: "#F7A41D" },
        xmas: { red: "#C8102E", gold: "#E8B84A", pine: "#166534" },
      },
    },
  },
  plugins: [],
};
export default config;
