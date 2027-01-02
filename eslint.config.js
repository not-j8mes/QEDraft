import js from '@eslint/js'
import globals from 'globals'

export default [
  {ignores:['dist/','output/']},
  js.configs.recommended,
  {
    rules:{
      eqeqeq:['error','always',{null:'ignore'}],
      'no-empty':['error',{allowEmptyCatch:true}],
      'no-unused-vars':['error',{args:'none',caughtErrors:'none'}],
    },
  },
  {files:['src/**/*.js'],languageOptions:{globals:globals.browser}},
  // Tests run in Node and pass functions to a browser page.
  {files:['src/**/*.test.js','tests/*.js','*.config.js'],languageOptions:{globals:{...globals.browser,...globals.node}}},
]
