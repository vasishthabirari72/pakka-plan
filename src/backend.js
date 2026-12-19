// Talks to the Express API. The single-file build swaps this for backend.local.js.
export const STANDALONE = false
export const request = (path, body) => fetch('/api' + path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
