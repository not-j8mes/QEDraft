import {defineConfig} from 'vite'

export default defineConfig({
  base:'./',
  optimizeDeps:{include:['docx','fflate','pdfjs-dist']},
  build:{
    assetsInlineLimit:0,
    rolldownOptions:{
      output:{
        // Keep the editor libraries cacheable across changes to QEDraft.
        codeSplitting:{groups:[{name:'editor',test:/node_modules\/(?:@tiptap\/|prosemirror-)/}]},
        // MathLive resolves its fonts by filename at runtime.
        assetFileNames:asset=>asset.names.some(name=>name.endsWith('.woff2'))
          ? 'assets/fonts/[name][extname]' : 'assets/[name]-[hash][extname]',
      },
    },
  },
})
