import { defineConfig } from 'vite'
export default defineConfig({
  base:'./',
  optimizeDeps:{include:['docx']},
  build:{
    assetsInlineLimit:0,
    rollupOptions:{output:{assetFileNames:asset=>asset.names.some(name=>name.endsWith('.woff2')) ? 'assets/fonts/[name][extname]' : 'assets/[name]-[hash][extname]'}},
  },
})
