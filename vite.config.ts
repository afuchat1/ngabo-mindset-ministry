import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ command }) => ({
  server: {
    host: "0.0.0.0",
    port: 5000,
    strictPort: true,
    allowedHosts: true,
    watch: {
      ignored: ["**/.cache/**", "**/.local/**"],
    },
  },
  plugins: [
    ...(command === "build"
      ? [cloudflare({ viteEnvironment: { name: "ssr" }, inspectorPort: false })]
      : []),
    tanstackStart({
      // Keep the custom server entry so catastrophic SSR errors are rendered safely.
      server: { entry: "server" },
    }),
    react(),
    tailwindcss(),
    tsconfigPaths({ projects: ["./tsconfig.json"] }),
  ],
}));
