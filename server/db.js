import fs from 'node:fs'
import fsPromises from 'node:fs/promises'
import path from 'node:path'
import Database from 'better-sqlite3'
import { Pool } from 'pg'
import { createPasswordHash } from './auth.js'

const configuredDataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(process.cwd(), 'data')
const dataDir = configuredDataDir
const uploadsDir = path.join(dataDir, 'uploads')
const usePostgres = Boolean(process.env.DATABASE_URL)
const pool = usePostgres
  ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined })
  : null

fs.mkdirSync(dataDir, { recursive: true })
fs.mkdirSync(uploadsDir, { recursive: true })

const sqlite = usePostgres ? null : new Database(path.join(dataDir, 'samvida.db'))
if (sqlite) {
  sqlite.pragma('journal_mode = WAL')
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS admins (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, name TEXT NOT NULL DEFAULT 'Admin', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS news (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT NOT NULL, date TEXT NOT NULL, image TEXT DEFAULT '', published INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT NOT NULL, date TEXT NOT NULL, time TEXT DEFAULT '', location TEXT DEFAULT '', image TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'upcoming', published INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS gallery (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, caption TEXT DEFAULT '', album TEXT NOT NULL DEFAULT 'General', image TEXT NOT NULL, event_date TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS announcements (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, message TEXT NOT NULL, image TEXT DEFAULT '', button_text TEXT DEFAULT '', button_link TEXT DEFAULT '', start_date TEXT NOT NULL, end_date TEXT, enabled INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS contact_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, mobile TEXT, email TEXT NOT NULL, subject TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
  `)
}

function ensureSqliteColumn(table, column, definition) {
  const columns = sqlite.prepare(`PRAGMA table_info(${table})`).all()
  if (!columns.some((entry) => entry.name === column)) {
    sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  }
}

if (sqlite) {
  ensureSqliteColumn('events', 'status', "TEXT NOT NULL DEFAULT 'upcoming'")
  ensureSqliteColumn('gallery', 'event_date', 'TEXT')
  ensureSqliteColumn('contact_messages', 'mobile', 'TEXT')
}

function runSqliteMigrations() {
  sqlite.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)')
  const migrationDir = path.join(process.cwd(), 'server', 'migrations')
  const migrationFiles = ['003_seed_legacy_gallery.sql', '004_clear_legacy_gallery_details.sql']
  for (const migrationFile of migrationFiles) {
    const applied = sqlite.prepare('SELECT 1 FROM schema_migrations WHERE version = ?').get(migrationFile)
    if (applied) continue

    const migration = fs.readFileSync(path.join(migrationDir, migrationFile), 'utf8')
    sqlite.transaction(() => {
      sqlite.exec(migration)
      sqlite.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(migrationFile)
    })()
  }
}

function sqliteRows(query, ...params) {
  return sqlite.prepare(query).all(...params)
}

async function assertPostgresReady() {
  await pool.query('SELECT 1')

  let applied
  try {
    applied = new Set((await pool.query('SELECT version FROM schema_migrations')).rows.map((row) => row.version))
  } catch (error) {
    if (error.code === '42P01') {
      throw new Error('The PostgreSQL schema has not been initialized. Review and run npm run db:migrate explicitly.')
    }
    throw error
  }

  const migrationDir = path.join(process.cwd(), 'server', 'migrations')
  const files = (await fsPromises.readdir(migrationDir)).filter((file) => file.endsWith('.sql')).sort()
  const pending = files.filter((file) => !applied.has(file))
  if (pending.length) {
    throw new Error(`PostgreSQL migrations are pending: ${pending.join(', ')}. Review and run npm run db:migrate explicitly.`)
  }
}

export async function ensureDatabaseReady() {
  if (process.env.NODE_ENV === 'production' && !pool) {
    throw new Error('DATABASE_URL must be set in production.')
  }
  if (pool) await assertPostgresReady()
  else runSqliteMigrations()
}

export async function checkDatabaseReady() {
  if (pool) {
    await assertPostgresReady()
    return
  }
  sqlite.prepare('SELECT 1').get()
}

export async function closeDatabase() {
  if (pool) {
    await pool.end()
    return
  }
  if (sqlite?.open) sqlite.close()
}

export async function ensureInitialAdmin() {
  if (pool) return
  if (process.env.NODE_ENV === 'production') return
  const username = process.env.ADMIN_USERNAME
  const password = process.env.ADMIN_PASSWORD
  const passwordHash = process.env.ADMIN_PASSWORD_HASH || (password ? createPasswordHash(password) : null)
  if (!username || !passwordHash) return
  if (sqlite.prepare('SELECT 1 FROM admins LIMIT 1').get()) return
  sqlite.prepare('INSERT INTO admins (username, password_hash, name) VALUES (?, ?, ?)').run(username, passwordHash, 'Admin')
}

export async function getAdminByUsername(username) {
  if (pool) return (await pool.query('SELECT * FROM admins WHERE username = $1', [username])).rows[0]
  return sqlite.prepare('SELECT * FROM admins WHERE username = ?').get(username)
}

export async function getAdminById(id) {
  if (pool) return (await pool.query('SELECT * FROM admins WHERE id = $1', [id])).rows[0]
  return sqlite.prepare('SELECT * FROM admins WHERE id = ?').get(id)
}

export async function getFirstAdmin() {
  if (pool) return (await pool.query('SELECT id, username, name FROM admins ORDER BY id ASC LIMIT 1')).rows[0]
  return sqlite.prepare('SELECT id, username, name FROM admins ORDER BY id ASC LIMIT 1').get()
}

export async function updateAdminCredentials(id, username, passwordHash) {
  if (pool) {
    return (await pool.query(
      'UPDATE admins SET username = $1, password_hash = $2, name = $3 WHERE id = $4 RETURNING id, username, name',
      [username, passwordHash, 'Admin', id],
    )).rows[0] || null
  }
  const result = sqlite.prepare('UPDATE admins SET username = ?, password_hash = ?, name = ? WHERE id = ?').run(username, passwordHash, 'Admin', id)
  if (!result.changes) return null
  return sqlite.prepare('SELECT id, username, name FROM admins WHERE id = ?').get(id)
}

export async function listNews() {
  if (pool) return (await pool.query('SELECT * FROM news ORDER BY date DESC, id DESC')).rows
  return sqliteRows('SELECT * FROM news ORDER BY date DESC, id DESC')
}

export async function listEvents() {
  if (pool) return (await pool.query('SELECT * FROM events ORDER BY date DESC, id DESC')).rows
  return sqliteRows('SELECT * FROM events ORDER BY date DESC, id DESC')
}

export async function listGallery() {
  if (pool) return (await pool.query('SELECT * FROM gallery ORDER BY id DESC')).rows
  return sqliteRows('SELECT * FROM gallery ORDER BY id DESC')
}

export async function createContactMessage(data) {
  if (pool) return (await pool.query(
    'INSERT INTO contact_messages (name, mobile, email, subject, message) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [data.name, data.mobile || null, data.email, data.subject, data.message],
  )).rows[0]
  const result = sqlite.prepare(
    'INSERT INTO contact_messages (name, mobile, email, subject, message) VALUES (?, ?, ?, ?, ?)',
  ).run(data.name, data.mobile || null, data.email, data.subject, data.message)
  return sqlite.prepare('SELECT * FROM contact_messages WHERE id = ?').get(result.lastInsertRowid)
}

export async function listContactMessages() {
  if (pool) return (await pool.query('SELECT * FROM contact_messages ORDER BY created_at DESC, id DESC')).rows
  return sqliteRows('SELECT * FROM contact_messages ORDER BY created_at DESC, id DESC')
}

export async function deleteContactMessage(id) {
  if (pool) return (await pool.query('DELETE FROM contact_messages WHERE id = $1', [id])).rowCount > 0
  return sqlite.prepare('DELETE FROM contact_messages WHERE id = ?').run(id).changes > 0
}

export async function createNewsEntry(data) {
  if (pool) return (await pool.query(
    'INSERT INTO news (title, description, date, image, published) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [data.title, data.description, data.date, data.image || '', Boolean(data.published)],
  )).rows[0]
  const result = sqlite.prepare('INSERT INTO news (title, description, date, image, published) VALUES (?, ?, ?, ?, ?)').run(data.title, data.description, data.date, data.image || '', Number(data.published))
  return sqlite.prepare('SELECT * FROM news WHERE id = ?').get(result.lastInsertRowid)
}

export async function updateNewsEntry(id, data) {
  if (pool) return (await pool.query(
    'UPDATE news SET title = $1, description = $2, date = $3, image = $4, published = $5, updated_at = NOW() WHERE id = $6 RETURNING *',
    [data.title, data.description, data.date, data.image || '', Boolean(data.published), id],
  )).rows[0]
  sqlite.prepare('UPDATE news SET title = ?, description = ?, date = ?, image = ?, published = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(data.title, data.description, data.date, data.image || '', Number(data.published), id)
  return sqlite.prepare('SELECT * FROM news WHERE id = ?').get(id)
}

export async function deleteNewsEntry(id) {
  if (pool) return (await pool.query('DELETE FROM news WHERE id = $1', [id])).rowCount > 0
  return sqlite.prepare('DELETE FROM news WHERE id = ?').run(id).changes > 0
}

export async function createEventEntry(data) {
  if (pool) return (await pool.query(
    'INSERT INTO events (title, description, date, time, location, image, status, published) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
    [data.title, data.description, data.date, data.time || '', data.location || '', data.image || '', data.status || 'upcoming', Boolean(data.published)],
  )).rows[0]
  const result = sqlite.prepare('INSERT INTO events (title, description, date, time, location, image, status, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(data.title, data.description, data.date, data.time || '', data.location || '', data.image || '', data.status || 'upcoming', Number(data.published))
  return sqlite.prepare('SELECT * FROM events WHERE id = ?').get(result.lastInsertRowid)
}

export async function updateEventEntry(id, data) {
  if (pool) return (await pool.query(
    'UPDATE events SET title = $1, description = $2, date = $3, time = $4, location = $5, image = $6, status = $7, published = $8, updated_at = NOW() WHERE id = $9 RETURNING *',
    [data.title, data.description, data.date, data.time || '', data.location || '', data.image || '', data.status || 'upcoming', Boolean(data.published), id],
  )).rows[0]
  const result = sqlite.prepare('UPDATE events SET title = ?, description = ?, date = ?, time = ?, location = ?, image = ?, status = ?, published = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(data.title, data.description, data.date, data.time || '', data.location || '', data.image || '', data.status || 'upcoming', Number(data.published), id)
  if (!result.changes) return null
  return sqlite.prepare('SELECT * FROM events WHERE id = ?').get(id)
}

export async function deleteEventEntry(id) {
  if (pool) return (await pool.query('DELETE FROM events WHERE id = $1', [id])).rowCount > 0
  return sqlite.prepare('DELETE FROM events WHERE id = ?').run(id).changes > 0
}

export async function createGalleryEntry(data) {
  if (pool) return (await pool.query(
    'INSERT INTO gallery (title, caption, album, image, event_date) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [data.title, data.caption || '', data.album || 'General', data.image, data.eventDate],
  )).rows[0]
  const result = sqlite.prepare('INSERT INTO gallery (title, caption, album, image, event_date) VALUES (?, ?, ?, ?, ?)').run(data.title, data.caption || '', data.album || 'General', data.image, data.eventDate)
  return sqlite.prepare('SELECT * FROM gallery WHERE id = ?').get(result.lastInsertRowid)
}

export async function createGalleryEntries(items) {
  if (!items.length) return []
  if (pool) {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const created = []
      for (const data of items) {
        const result = await client.query(
          'INSERT INTO gallery (title, caption, album, image, event_date) VALUES ($1, $2, $3, $4, $5) RETURNING *',
          [data.title, data.caption || '', data.album || 'General', data.image, data.eventDate],
        )
        created.push(result.rows[0])
      }
      await client.query('COMMIT')
      return created
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  const insert = sqlite.prepare('INSERT INTO gallery (title, caption, album, image, event_date) VALUES (?, ?, ?, ?, ?)')
  const select = sqlite.prepare('SELECT * FROM gallery WHERE id = ?')
  return sqlite.transaction((entries) => entries.map((data) => {
    const result = insert.run(data.title, data.caption || '', data.album || 'General', data.image, data.eventDate)
    return select.get(result.lastInsertRowid)
  }))(items)
}

export async function updateGalleryEntry(id, data) {
  if (pool) return (await pool.query(
    'UPDATE gallery SET title = $1, caption = $2, album = $3, event_date = $4, updated_at = NOW() WHERE id = $5 RETURNING *',
    [data.title, data.caption || '', data.album || 'General', data.eventDate, id],
  )).rows[0] || null
  const result = sqlite.prepare('UPDATE gallery SET title = ?, caption = ?, album = ?, event_date = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(data.title, data.caption || '', data.album || 'General', data.eventDate, id)
  return result.changes ? sqlite.prepare('SELECT * FROM gallery WHERE id = ?').get(id) : null
}

export async function deleteGalleryEntry(id) {
  if (pool) return (await pool.query('DELETE FROM gallery WHERE id = $1', [id])).rowCount > 0
  return sqlite.prepare('DELETE FROM gallery WHERE id = ?').run(id).changes > 0
}

export async function deleteGalleryEntries(ids) {
  if (!ids.length) return 0
  if (pool) return (await pool.query('DELETE FROM gallery WHERE id = ANY($1::bigint[])', [ids])).rowCount
  const placeholders = ids.map(() => '?').join(', ')
  return sqlite.prepare(`DELETE FROM gallery WHERE id IN (${placeholders})`).run(...ids).changes
}

export async function listAnnouncements() {
  const columns = 'id, title, message, image, button_text AS "buttonText", button_link AS "buttonLink", start_date AS "startDate", end_date AS "endDate", enabled, published, created_at AS "createdAt", updated_at AS "updatedAt"'
  if (pool) return (await pool.query(`SELECT ${columns} FROM announcements ORDER BY created_at DESC, id DESC`)).rows
  return sqliteRows(`SELECT ${columns} FROM announcements ORDER BY created_at DESC, id DESC`)
}

export async function listPublicAnnouncements() {
  const columns = 'id, title, message, image, button_text AS "buttonText", button_link AS "buttonLink", start_date AS "startDate", end_date AS "endDate"'
  if (pool) {
    return (await pool.query(
      `SELECT ${columns} FROM announcements
       WHERE published = TRUE AND enabled = TRUE AND start_date <= CURRENT_DATE
         AND (end_date IS NULL OR end_date >= CURRENT_DATE)
       ORDER BY created_at DESC, id DESC`,
    )).rows
  }
  return sqliteRows(
    `SELECT ${columns} FROM announcements
     WHERE published = 1 AND enabled = 1 AND start_date <= date('now')
       AND (end_date IS NULL OR end_date >= date('now'))
     ORDER BY created_at DESC, id DESC`,
  )
}

export async function createAnnouncementEntry(data) {
  if (pool) return (await pool.query(
    `INSERT INTO announcements (title, message, image, button_text, button_link, start_date, end_date, enabled, published)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id, title, message, image,
       button_text AS "buttonText", button_link AS "buttonLink", start_date AS "startDate",
       end_date AS "endDate", enabled, published, created_at AS "createdAt", updated_at AS "updatedAt"`,
    [data.title, data.message, data.image || '', data.buttonText || '', data.buttonLink || '', data.startDate, data.endDate, Boolean(data.enabled), Boolean(data.published)],
  )).rows[0]
  const result = sqlite.prepare(
    `INSERT INTO announcements (title, message, image, button_text, button_link, start_date, end_date, enabled, published)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(data.title, data.message, data.image || '', data.buttonText || '', data.buttonLink || '', data.startDate, data.endDate, Number(data.enabled), Number(data.published))
  return (await listAnnouncements()).find((item) => Number(item.id) === Number(result.lastInsertRowid))
}

export async function updateAnnouncementEntry(id, data) {
  if (pool) return (await pool.query(
    `UPDATE announcements SET title = $1, message = $2, image = $3, button_text = $4, button_link = $5,
       start_date = $6, end_date = $7, enabled = $8, published = $9, updated_at = NOW()
     WHERE id = $10 RETURNING id, title, message, image, button_text AS "buttonText",
       button_link AS "buttonLink", start_date AS "startDate", end_date AS "endDate",
       enabled, published, created_at AS "createdAt", updated_at AS "updatedAt"`,
    [data.title, data.message, data.image || '', data.buttonText || '', data.buttonLink || '', data.startDate, data.endDate, Boolean(data.enabled), Boolean(data.published), id],
  )).rows[0] || null
  const result = sqlite.prepare(
    `UPDATE announcements SET title = ?, message = ?, image = ?, button_text = ?, button_link = ?,
       start_date = ?, end_date = ?, enabled = ?, published = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
  ).run(data.title, data.message, data.image || '', data.buttonText || '', data.buttonLink || '', data.startDate, data.endDate, Number(data.enabled), Number(data.published), id)
  return result.changes ? (await listAnnouncements()).find((item) => Number(item.id) === Number(id)) : null
}

export async function deleteAnnouncementEntry(id) {
  if (pool) return (await pool.query('DELETE FROM announcements WHERE id = $1', [id])).rowCount > 0
  return sqlite.prepare('DELETE FROM announcements WHERE id = ?').run(id).changes > 0
}

export async function getPublicContent() {
  const [news, events, gallery, announcements] = await Promise.all([
    listNews(),
    listEvents(),
    listGallery(),
    listPublicAnnouncements(),
  ])
  return {
    news: news.filter((item) => item.published === true || Number(item.published) === 1),
    events: events.filter((item) => item.published === true || Number(item.published) === 1),
    gallery,
    announcements,
  }
}

export { dataDir, uploadsDir, pool, usePostgres }
