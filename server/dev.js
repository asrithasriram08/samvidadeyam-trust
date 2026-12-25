import path from 'node:path'

process.env.NODE_ENV = 'development'
process.env.DATABASE_URL = ''
process.env.DATA_DIR = path.join(process.cwd(), 'data', 'cms-local')

await import('../server.js')
