// Waitlist records and chart results. Uses MongoDB when MONGODB_URI is set;
// otherwise keeps them in memory, which is lost on restart (the app also keeps
// each user's own records in their browser).
import { MongoClient } from 'mongodb'
const uri = process.env.MONGODB_URI
let dbp
const db = () => (dbp ??= new MongoClient(uri, { serverSelectionTimeoutMS: 4000 }).connect()
  .then(c => c.db(process.env.MONGODB_DB || 'pakkaplan')).catch(e => { dbp = null; throw e }))
const mem = { records: [], outcomes: [] }
const same = (a, q) => Object.keys(q).every(k => a[k] === q[k])
export const persistent = Boolean(uri)
export async function add(name, doc) {
  if (uri) await (await db()).collection(name).insertOne({ ...doc })
  else { mem[name].push(doc); if (mem[name].length > 5000) mem[name].shift() }
}
export async function list(name, q) {
  if (uri) return (await db()).collection(name).find(q, { projection: { _id: 0 } }).sort({ at: 1 }).limit(500).toArray()
  return mem[name].filter(d => same(d, q)).slice(-500)
}
