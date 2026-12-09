/** Dev tools (bot players etc.) show in `npm run dev`, or anywhere with ?dev=1. */
export const devToolsEnabled = () => import.meta.env.DEV || new URLSearchParams(location.search).get('dev') === '1';
