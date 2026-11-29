/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  /** PUBLIC client-side Flagsmith environment key only. Never a Management API token. */
  readonly VITE_FLAGSMITH_ENVIRONMENT_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
