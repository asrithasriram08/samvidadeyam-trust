import path from 'node:path'
import readline from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'

process.env.NODE_ENV = 'development'
process.env.DATABASE_URL = ''
process.env.DATA_DIR = path.join(process.cwd(), 'data', 'cms-local')

const [{ closeDatabase, getFirstAdmin, updateAdminCredentials }, { createPasswordHash }] = await Promise.all([
  import('./db.js'),
  import('./auth.js'),
])

const account = await getFirstAdmin()
if (!account) {
  await closeDatabase()
  throw new Error('No local admin account exists yet. Start the local API and configure its initial admin first.')
}

const rl = readline.createInterface({ input, output })
try {
  console.log(`Resetting local admin account "${account.username}".`)
  const usernameInput = await rl.question('New username [admin]: ')
  const username = (usernameInput.trim() || 'admin')
  const password = await rl.question('New password (at least 8 characters): ', { hideEchoBack: true })

  if (!/^[a-zA-Z0-9._-]{3,80}$/.test(username)) {
    throw new Error('Username must be 3–80 characters using letters, numbers, dots, underscores, or hyphens.')
  }
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Password must be at least 8 characters and no more than 72 bytes.')
  }

  const updated = await updateAdminCredentials(account.id, username, createPasswordHash(password))
  if (!updated) throw new Error('The local admin account could not be updated.')
  console.log(`Local admin credentials reset. Sign in with username "${updated.username}".`)
} finally {
  rl.close()
  await closeDatabase()
}
