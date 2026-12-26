import 'dotenv/config'
import express from 'express'
import session from 'express-session'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import connectPgSimple from 'connect-pg-simple'
import multer from 'multer'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { v2 as cloudinary } from 'cloudinary'
import { ensureDatabaseReady, checkDatabaseReady, ensureInitialAdmin, getAdminByUsername, getAdminById, updateAdminCredentials, getPublicContent, listNews, listEvents, listGallery, listAnnouncements, createNewsEntry, updateNewsEntry, deleteNewsEntry, createEventEntry, updateEventEntry, deleteEventEntry, createGalleryEntries, updateGalleryEntry, deleteGalleryEntry, deleteGalleryEntries, createAnnouncementEntry, updateAnnouncementEntry, deleteAnnouncementEntry, createContactMessage, listContactMessages, deleteContactMessage, uploadsDir, pool, usePostgres } from './server/db.js'
import { sanitizeText, validateNewsInput, validateEventInput, validateGalleryInput, validateAnnouncementInput, validateContactInput, validateAdminAccountInput, createPasswordHash, verifyPassword } from './server/auth.js'
import { csrfProtection, csrfTokenEndpoint } from './server/security.js'

const app = express()
const PORT = Number(process.env.PORT || 3000)
const isProduction = process.env.NODE_ENV === 'production'
const SESSION_SECRET = process.env.SESSION_SECRET || (isProduction ? null : 'dev-session-secret-change-me')
const hasCloudinaryConfig = Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET)
const allowedOrigins = new Set([
  'http://localhost:5173',
  'http://localhost:3000',
  'https://samvidadeyam.in',
  ...(process.env.ALLOWED_ORIGINS || '').split(','),
  process.env.RENDER_EXTERNAL_URL || '',
].map((origin) => origin.trim()).filter(Boolean))
const PgSession = connectPgSimple(session)

if (isProduction && !SESSION_SECRET) {
  throw new Error('SESSION_SECRET must be set in production.')
}

if (isProduction && !usePostgres) {
  throw new Error('DATABASE_URL must be configured in production.')
}

if (hasCloudinaryConfig) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  })
}

app.set('trust proxy', 1)
app.use(helmet())
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true)
    return callback(new Error('Origin is not allowed.'))
  },
  credentials: true,
}))
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))

const sessionOptions = {
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 8,
  },
}
if (pool) {
  sessionOptions.store = new PgSession({ pool, createTableIfMissing: false })
}

app.use(
  session(sessionOptions),
)
app.get('/api/csrf-token', csrfTokenEndpoint)
app.use(csrfProtection)

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Please try again later.' },
})

const uploadDir = uploadsDir
fs.mkdirSync(uploadDir, { recursive: true })

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')
    const unique = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safe}`
    cb(null, unique)
  },
})

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 20, fields: 12 },
  fileFilter: (_req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase()
    const supportedTypes = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
    }
    if (supportedTypes[extension] !== file.mimetype) {
      cb(new Error('Choose a JPG, PNG, or WebP image.'))
      return
    }
    cb(null, true)
  },
})

function validImageSignature(file) {
  const buffer = Buffer.alloc(12)
  let descriptor
  try {
    descriptor = fs.openSync(file.path, 'r')
    const bytesRead = fs.readSync(descriptor, buffer, 0, buffer.length, 0)
    if (file.mimetype === 'image/jpeg') return bytesRead >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
    if (file.mimetype === 'image/png') return bytesRead >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    if (file.mimetype === 'image/webp') return bytesRead >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP'
    return false
  } finally {
    if (descriptor !== undefined) fs.closeSync(descriptor)
  }
}

function requirePersistentImageStorage(_req, res, next) {
  if (isProduction && !hasCloudinaryConfig) {
    return res.status(503).json({
      success: false,
      message: 'Photo uploads are unavailable until permanent image storage is configured.',
    })
  }
  next()
}

async function storeUploadedImage(file) {
  if (hasCloudinaryConfig) {
    const result = await cloudinary.uploader.upload(file.path, {
      folder: 'samvida-gallery',
      resource_type: 'image',
    })
    return result.secure_url
  }
  return `/uploads/${path.basename(file.path)}`
}

async function removeStoredImage(imageUrl) {
  if (!imageUrl) return
  if (imageUrl.includes('res.cloudinary.com')) {
    if (!hasCloudinaryConfig) throw new Error('Cloud image storage is not configured.')
    const publicId = extractCloudinaryPublicId(imageUrl)
    if (publicId) await cloudinary.uploader.destroy(publicId)
    return
  }
  if (!imageUrl.startsWith('/uploads/')) return

  const uploadsRoot = path.resolve(uploadsDir)
  const localFile = path.resolve(uploadsRoot, imageUrl.slice('/uploads/'.length))
  if (!localFile.startsWith(`${uploadsRoot}${path.sep}`)) {
    throw new Error('Invalid local upload path.')
  }
  if (fs.existsSync(localFile)) fs.unlinkSync(localFile)
}

function extractCloudinaryPublicId(imageUrl) {
  if (!imageUrl || !imageUrl.includes('res.cloudinary.com')) return null

  try {
    const url = new URL(imageUrl)
    const segments = url.pathname.split('/').filter(Boolean)
    const uploadIndex = segments.findIndex((segment) => segment === 'upload')
    if (uploadIndex === -1) return null

    const publicIdSegments = segments.slice(uploadIndex + 2)
    const publicId = publicIdSegments.join('/')
    return publicId.replace(/\.[^/.]+$/, '')
  } catch (_error) {
    return null
  }
}

function isAuthenticated(req, res, next) {
  if (req.session && req.session.admin) return next()
  return res.status(401).json({ success: false, message: 'Unauthorized. Please log in.' })
}

function requireBodyData(req, res, next) {
  if (!req.body || typeof req.body !== 'object') {
    return res.status(400).json({ success: false, message: 'Request body is required.' })
  }
  next()
}

app.use(express.static(path.join(process.cwd(), 'dist')))
app.get('/api/health', async (_req, res) => {
  res.set('Cache-Control', 'no-store')
  try {
    await checkDatabaseReady()
    return res.json({ ok: true, database: 'connected' })
  } catch (error) {
    console.error('Health check failed:', error.code || error.name)
    return res.status(503).json({ ok: false, message: 'Database is unavailable or migrations are pending.' })
  }
})

app.get('/api/content', async (_req, res) => {
  res.set('Cache-Control', 'no-store')
  try {
    res.json(await getPublicContent())
  } catch (error) {
    console.error('Public content load failed:', error)
    res.status(500).json({ success: false, message: 'Unable to load public content.' })
  }
})

app.post('/api/contact', requireBodyData, async (req, res) => {
  const validation = validateContactInput(req.body)
  if (!validation.ok) {
    return res.status(400).json({ success: false, field: validation.field, message: validation.message })
  }

  try {
    await createContactMessage(validation.data)
  } catch (error) {
    console.error('Contact message save failed:', error)
    return res.status(500).json({ success: false, message: 'Unable to send the message right now.' })
  }

  return res.status(201).json({ success: true })
})

app.post('/api/admin/login', loginLimiter, async (req, res) => {
  const username = sanitizeText(req.body?.username || '', 80)
  const password = String(req.body?.password || '')

  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Username and password are required.' })
  }

  try {
    const admin = await getAdminByUsername(username)
    if (!admin || !verifyPassword(password, admin.password_hash)) {
      return res.status(401).json({ success: false, message: 'Invalid username or password.' })
    }

    await new Promise((resolve, reject) => {
      req.session.regenerate((error) => error ? reject(error) : resolve())
    })
    req.session.admin = { id: admin.id, username: admin.username, name: admin.name }
    await new Promise((resolve, reject) => {
      req.session.save((error) => error ? reject(error) : resolve())
    })

    return res.json({ success: true, admin: { username: admin.username, name: admin.name } })
  } catch (error) {
    console.error('Admin login failed:', error)
    return res.status(500).json({ success: false, message: 'Unable to sign in right now.' })
  }
})

app.post('/api/admin/logout', (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      console.error('Admin logout failed:', error)
      return res.status(500).json({ success: false, message: 'Unable to sign out right now.' })
    }
    res.clearCookie('connect.sid')
    res.json({ success: true, message: 'Logged out successfully.' })
  })
})

app.get('/api/admin/session', (req, res) => {
  if (!req.session || !req.session.admin) {
    return res.status(401).json({ success: false, message: 'Not authenticated.' })
  }

  return res.json({ success: true, admin: req.session.admin })
})

app.put('/api/admin/account', isAuthenticated, requireBodyData, async (req, res) => {
  const validation = validateAdminAccountInput(req.body)
  if (!validation.ok) {
    return res.status(400).json({ success: false, message: validation.message })
  }

  try {
    const account = await getAdminById(req.session.admin.id)
    if (!account || !verifyPassword(validation.data.currentPassword, account.password_hash)) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect.' })
    }

    let updated
    try {
      updated = await updateAdminCredentials(
        account.id,
        validation.data.username,
        createPasswordHash(validation.data.newPassword),
      )
    } catch (error) {
      if (error.code === '23505' || error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return res.status(409).json({ success: false, message: 'That username is already in use.' })
      }
      throw error
    }
    if (!updated) return res.status(401).json({ success: false, message: 'Please sign in again.' })

    req.session.admin = updated
    await new Promise((resolve, reject) => {
      req.session.save((error) => error ? reject(error) : resolve())
    })
    return res.json({ success: true, admin: updated, message: 'Account credentials updated.' })
  } catch (error) {
    console.error('Admin credentials update failed:', error)
    return res.status(500).json({ success: false, message: 'Unable to update account credentials.' })
  }
})

app.get('/api/admin/messages', isAuthenticated, async (_req, res) => {
  res.set('Cache-Control', 'no-store')
  try {
    res.json({ success: true, items: await listContactMessages() })
  } catch (error) {
    console.error('Contact messages load failed:', error)
    res.status(500).json({ success: false, message: 'Unable to load contact messages.' })
  }
})

app.delete('/api/admin/messages/:id', isAuthenticated, async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid message ID.' })
  }
  try {
    const deleted = await deleteContactMessage(id)
    if (!deleted) return res.status(404).json({ success: false, message: 'Message not found.' })
    return res.json({ success: true, message: 'Message deleted.' })
  } catch (error) {
    console.error('Contact message deletion failed:', error)
    return res.status(500).json({ success: false, message: 'Unable to delete contact message.' })
  }
})

app.get('/api/admin/news', isAuthenticated, async (_req, res) => {
  try {
    res.json({ success: true, items: await listNews() })
  } catch (error) {
    res.status(500).json({ success: false, message: 'Unable to load news items.' })
  }
})

app.post('/api/admin/news', isAuthenticated, requireBodyData, async (req, res) => {
  const validation = validateNewsInput(req.body)
  if (!validation.ok) {
    return res.status(400).json({ success: false, message: validation.message })
  }

  try {
    const item = await createNewsEntry(validation.data)
    return res.status(201).json({ success: true, item })
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to create news update.' })
  }
})

app.put('/api/admin/news/:id', isAuthenticated, requireBodyData, async (req, res) => {
  const validation = validateNewsInput(req.body)
  if (!validation.ok) {
    return res.status(400).json({ success: false, message: validation.message })
  }

  try {
    const item = await updateNewsEntry(Number(req.params.id), validation.data)
    if (!item) return res.status(404).json({ success: false, message: 'News item not found.' })
    return res.json({ success: true, item })
  } catch (error) {
    console.error('News update failed:', error)
    return res.status(500).json({ success: false, message: 'Unable to update news item.' })
  }
})

app.delete('/api/admin/news/:id', isAuthenticated, async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: 'Invalid news item ID.' })
    const item = (await listNews()).find((entry) => Number(entry.id) === id)
    if (!item) return res.status(404).json({ success: false, message: 'News item not found.' })
    await removeStoredImage(item.image)
    const ok = await deleteNewsEntry(id)
    if (!ok) return res.status(404).json({ success: false, message: 'News item not found.' })
    res.json({ success: true, message: 'News item deleted.' })
  } catch (error) {
    console.error('News deletion failed:', error)
    res.status(500).json({ success: false, message: 'Unable to delete news item.' })
  }
})

app.get('/api/admin/events', isAuthenticated, async (_req, res) => {
  try {
    res.json({ success: true, items: await listEvents() })
  } catch (error) {
    res.status(500).json({ success: false, message: 'Unable to load events.' })
  }
})

app.post('/api/admin/events', isAuthenticated, requireBodyData, async (req, res) => {
  const validation = validateEventInput(req.body)
  if (!validation.ok) {
    return res.status(400).json({ success: false, message: validation.message })
  }

  try {
    const item = await createEventEntry(validation.data)
    return res.status(201).json({ success: true, item })
  } catch (error) {
    console.error('Event creation failed:', error)
    return res.status(500).json({ success: false, message: 'Unable to create event.' })
  }
})

app.put('/api/admin/events/:id', isAuthenticated, requireBodyData, async (req, res) => {
  const validation = validateEventInput(req.body)
  if (!validation.ok) {
    return res.status(400).json({ success: false, message: validation.message })
  }

  try {
    const item = await updateEventEntry(Number(req.params.id), validation.data)
    if (!item) return res.status(404).json({ success: false, message: 'Event not found.' })
    return res.json({ success: true, item })
  } catch (error) {
    console.error('Event update failed:', error)
    return res.status(500).json({ success: false, message: 'Unable to update event.' })
  }
})

app.delete('/api/admin/events/:id', isAuthenticated, async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: 'Invalid event ID.' })
    const event = (await listEvents()).find((item) => Number(item.id) === id)
    if (!event) return res.status(404).json({ success: false, message: 'Event not found.' })
    await removeStoredImage(event.image)
    const ok = await deleteEventEntry(id)
    if (!ok) return res.status(404).json({ success: false, message: 'Event not found.' })
    res.json({ success: true, message: 'Event deleted.' })
  } catch (error) {
    console.error('Event deletion failed:', error)
    res.status(500).json({ success: false, message: 'Unable to delete event.' })
  }
})

app.get('/api/admin/gallery', isAuthenticated, async (_req, res) => {
  res.set('Cache-Control', 'no-store')
  try {
    res.json({ success: true, items: await listGallery() })
  } catch (error) {
    console.error('Gallery load failed:', error)
    res.status(500).json({ success: false, message: 'Unable to load gallery items.' })
  }
})

app.post('/api/admin/upload-image', isAuthenticated, requirePersistentImageStorage, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please choose an image.' })
    }
    if (!validImageSignature(req.file)) {
      fs.unlinkSync(req.file.path)
      return res.status(400).json({ success: false, message: 'The file is not a valid JPG, PNG, or WebP image.' })
    }

    const image = await storeUploadedImage(req.file)
    if (hasCloudinaryConfig) fs.unlinkSync(req.file.path)
    return res.status(201).json({ success: true, image })
  } catch (error) {
    if (req.file?.path && fs.existsSync(req.file.path) && hasCloudinaryConfig) fs.unlinkSync(req.file.path)
    console.error('Admin image upload failed:', error)
    return res.status(500).json({ success: false, message: 'Image upload failed. Please try again.' })
  }
})

app.post('/api/admin/gallery/upload', isAuthenticated, requirePersistentImageStorage, upload.fields([
  { name: 'image', maxCount: 1 },
  { name: 'images', maxCount: 20 },
]), async (req, res) => {
  const files = [...(req.files?.image || []), ...(req.files?.images || [])]
  const storedImages = []
  try {
    if (!files.length) {
      return res.status(400).json({ success: false, message: 'Choose one or more photos to upload.' })
    }

    const entries = []
    for (const file of files) {
      if (!validImageSignature(file)) {
        const error = new Error('One or more files are not valid JPG, PNG, or WebP images.')
        error.statusCode = 400
        throw error
      }

      const image = await storeUploadedImage(file)
      storedImages.push(image)
      const validation = validateGalleryInput({
        title: req.body.title || '',
        caption: req.body.caption || '',
        album: req.body.album || 'General',
        eventDate: req.body.eventDate || '',
        image,
      })
      if (!validation.ok) {
        const error = new Error(validation.message)
        error.statusCode = 400
        throw error
      }
      entries.push(validation.data)
    }

    const items = await createGalleryEntries(entries)
    if (hasCloudinaryConfig) files.forEach((file) => fs.unlinkSync(file.path))
    res.set('Cache-Control', 'no-store')
    return res.status(201).json({ success: true, items })
  } catch (error) {
    for (const image of storedImages) {
      try {
        await removeStoredImage(image)
      } catch (cleanupError) {
        console.error('Uploaded image cleanup failed:', cleanupError)
      }
    }
    files.forEach((file) => {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path)
    })
    console.error('Gallery upload failed:', error)
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : 'Photo upload failed. Please try again.',
    })
  }
})

app.put('/api/admin/gallery/:id', isAuthenticated, requireBodyData, async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: 'Invalid photo ID.' })
    const existing = (await listGallery()).find((entry) => Number(entry.id) === id)
    if (!existing) return res.status(404).json({ success: false, message: 'Gallery item not found.' })
    const validation = validateGalleryInput({ ...req.body, image: existing.image })
    if (!validation.ok) return res.status(400).json({ success: false, message: validation.message })
    const item = await updateGalleryEntry(id, validation.data)
    if (!item) return res.status(404).json({ success: false, message: 'Gallery item not found.' })
    res.set('Cache-Control', 'no-store')
    return res.json({ success: true, item })
  } catch (error) {
    console.error('Gallery item update failed:', error)
    return res.status(500).json({ success: false, message: 'Unable to update photo details.' })
  }
})

app.delete('/api/admin/gallery', isAuthenticated, requireBodyData, async (req, res) => {
  const ids = req.body.ids
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100 ||
      ids.some((id) => !Number.isSafeInteger(Number(id)) || Number(id) <= 0)) {
    return res.status(400).json({ success: false, message: 'Select valid photos to delete.' })
  }

  try {
    const normalizedIds = [...new Set(ids.map(Number))]
    const items = await listGallery()
    const selected = items.filter((item) => normalizedIds.includes(Number(item.id)))
    if (selected.length !== normalizedIds.length) {
      return res.status(404).json({ success: false, message: 'One or more selected photos could not be found.' })
    }
    for (const item of selected) await removeStoredImage(item.image)
    await deleteGalleryEntries(normalizedIds)
    return res.json({ success: true, deleted: normalizedIds.length })
  } catch (error) {
    console.error('Bulk gallery deletion failed:', error)
    return res.status(500).json({ success: false, message: 'Unable to delete the selected photos.' })
  }
})

app.delete('/api/admin/gallery/:id', isAuthenticated, async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: 'Invalid photo ID.' })
    const item = (await listGallery()).find((entry) => Number(entry.id) === id)
    if (!item) {
      return res.status(404).json({ success: false, message: 'Gallery item not found.' })
    }
    await removeStoredImage(item.image)
    const ok = await deleteGalleryEntry(id)
    if (!ok) {
      return res.status(404).json({ success: false, message: 'Gallery item could not be removed.' })
    }
    res.json({ success: true, message: 'Photo deleted.' })
  } catch (error) {
    console.error('Gallery deletion failed:', error)
    res.status(500).json({ success: false, message: 'Unable to delete photo.' })
  }
})

app.get('/api/admin/announcements', isAuthenticated, async (_req, res) => {
  try {
    res.set('Cache-Control', 'no-store')
    res.json({ success: true, items: await listAnnouncements() })
  } catch (error) {
    console.error('Announcement load failed:', error)
    res.status(500).json({ success: false, message: 'Unable to load announcements.' })
  }
})

app.post('/api/admin/announcements', isAuthenticated, requireBodyData, async (req, res) => {
  const validation = validateAnnouncementInput(req.body)
  if (!validation.ok) return res.status(400).json({ success: false, message: validation.message })
  try {
    const item = await createAnnouncementEntry(validation.data)
    return res.status(201).json({ success: true, item })
  } catch (error) {
    console.error('Announcement creation failed:', error)
    return res.status(500).json({ success: false, message: 'Unable to save the announcement.' })
  }
})

app.put('/api/admin/announcements/:id', isAuthenticated, requireBodyData, async (req, res) => {
  const validation = validateAnnouncementInput(req.body)
  if (!validation.ok) return res.status(400).json({ success: false, message: validation.message })
  try {
    const item = await updateAnnouncementEntry(Number(req.params.id), validation.data)
    if (!item) return res.status(404).json({ success: false, message: 'Announcement not found.' })
    return res.json({ success: true, item })
  } catch (error) {
    console.error('Announcement update failed:', error)
    return res.status(500).json({ success: false, message: 'Unable to update the announcement.' })
  }
})

app.delete('/api/admin/announcements/:id', isAuthenticated, async (req, res) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: 'Invalid announcement ID.' })
    const announcement = (await listAnnouncements()).find((item) => Number(item.id) === id)
    if (!announcement) return res.status(404).json({ success: false, message: 'Announcement not found.' })
    await removeStoredImage(announcement.image)
    const ok = await deleteAnnouncementEntry(id)
    if (!ok) return res.status(404).json({ success: false, message: 'Announcement not found.' })
    return res.json({ success: true, message: 'Announcement deleted.' })
  } catch (error) {
    console.error('Announcement deletion failed:', error)
    return res.status(500).json({ success: false, message: 'Unable to delete the announcement.' })
  }
})

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error)
  if (error instanceof multer.MulterError || error.message?.startsWith('Choose a JPG')) {
    return res.status(400).json({ success: false, message: error.message })
  }
  console.error('Request failed:', error)
  return res.status(500).json({ success: false, message: 'The request could not be completed.' })
})

app.use('/uploads', express.static(uploadDir))

app.get('/admin', (_req, res) => {
  res.sendFile(path.join(process.cwd(), 'dist', 'index.html'))
})

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ success: false, message: 'Endpoint not found.' })
  }

  if (req.path.startsWith('/admin')) {
    return res.sendFile(path.join(process.cwd(), 'dist', 'index.html'))
  }

  return res.sendFile(path.join(process.cwd(), 'dist', 'index.html'))
})

async function startServer() {
  await ensureDatabaseReady()
  await ensureInitialAdmin()
  app.listen(PORT, () => {
    console.log(`Samvida Trust CMS running on http://localhost:${PORT}`)
  })
}

if (process.env.NODE_ENV !== 'test') {
  startServer().catch((error) => {
    console.error('Unable to start server:', error.message)
    process.exitCode = 1
  })
}

export { app, startServer }
