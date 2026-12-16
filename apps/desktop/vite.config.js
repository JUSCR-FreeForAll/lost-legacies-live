// Plain Vite configuration: no runtime import from the temporary npx installation.
export default {
  server: { host: "0.0.0.0" },
  preview: { host: "0.0.0.0" },
  build: { outDir: "dist", emptyOutDir: true }
};
