/// <reference types="svelte" />
/// <reference types="vite/client" />
declare const __APP_VERSION__: string
/** Commit the app was built from. */
declare const __APP_BUILD__: string
/** The day this version was published (YYYY-MM-DD), from CHANGELOG.md. */
declare const __APP_DATE__: string
/** True only in the QA build. */
declare const __APP_QA__: boolean
