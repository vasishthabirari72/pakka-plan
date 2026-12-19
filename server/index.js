import express from 'express'
import { fileURLToPath } from 'node:url'
import app from './app.js'
const root = express()
root.use((req, res, next) => (req.path.startsWith('/api') ? app(req, res, next) : next()))
root.use(express.static(fileURLToPath(new URL('../dist', import.meta.url))))
const port = process.env.PORT || 3001
root.listen(port, () => console.log('PakkaPlan on http://localhost:' + port))
