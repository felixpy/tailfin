/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly TAILFIN_BUILD: import('./platform/release').Build;
}
