import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base must match the GitHub repo name for GitHub Pages to resolve assets.
// If your repo is https://github.com/<you>/praxis-mock-sca, keep this as-is.
// If you deploy at a custom domain or the repo root, set base: "/".
export default defineConfig({
  plugins: [react()],
  base: "/praxis-mock-sca/",
});
