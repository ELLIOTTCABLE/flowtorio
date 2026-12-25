import {defineConfig, globalIgnores} from 'eslint/config'
import tseslint from 'typescript-eslint'

export default defineConfig(
   globalIgnores(['.build/', 'mods/']),
   {linterOptions: {reportUnusedDisableDirectives: 'error'}},
   {
      files: ['**/*.ts'],
      extends: [
         tseslint.configs.strictTypeChecked,
         tseslint.configs.stylisticTypeChecked,
      ],
      languageOptions: {parserOptions: {projectService: true}},
      rules: {
         '@typescript-eslint/no-unsafe-type-assertion': 'error',
         '@typescript-eslint/strict-boolean-expressions': 'error',
         '@typescript-eslint/switch-exhaustiveness-check': 'error',
      },
   },
)
