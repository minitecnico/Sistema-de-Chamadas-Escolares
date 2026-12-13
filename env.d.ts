/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL base da API. Vazio = usa dados de demonstração salvos no navegador. */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
