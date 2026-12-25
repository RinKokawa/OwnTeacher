// Refresh the checked-in offline index. Builds never require a sibling checkout.
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const root = resolve(process.argv[2] || '../OwnTeacher-Library')
const read = async name => JSON.parse(await readFile(resolve(root, name), 'utf8'))
const manifest = await read('manifest.json')
if (manifest.format !== 1 || manifest.sources !== 'sources.json') throw Error('Unsupported Library format')
const sources = await read(manifest.sources)
const plans = []
for (const file of manifest.plans) {
  if (!/^plans\/[a-z0-9-]+\.json$/.test(file)) throw Error('Invalid plan path')
  const {id, title, aliases, sources: ids} = await read(file)
  for (const key of ids) if (!Object.hasOwn(sources,key)) throw Error(`Unknown source ${key}`)
  plans.push({id, title, aliases, sources:ids})
}
const index = {version:manifest.version, plans, sources:{}}
for (const [id, {title, url, scope, type, review}] of Object.entries(sources)) {
  const u = new URL(url)
  if (u.protocol !== 'https:' || u.username || u.password || u.port) continue
  index.sources[id] = {title,url,scope,type,review}
}
for (const plan of plans) plan.sources = plan.sources.filter(id => Object.hasOwn(index.sources,id))
await writeFile(new URL('../src/library.json',import.meta.url),JSON.stringify(index,null,2)+'\n')
console.log(`Library ${index.version}: ${plans.length} plans, ${Object.keys(index.sources).length} HTTPS sources`)
