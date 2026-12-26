import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'samvida-admin-test-'))
process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = ''
process.env.DATA_DIR = dataDir
process.env.PORT = '0'
process.env.SESSION_SECRET = 'test-only-session-secret'
process.env.ADMIN_USERNAME = 'test-trustee'
process.env.ADMIN_PASSWORD = 'test-only-password'
process.env.RENDER_EXTERNAL_URL = 'https://samvida-test.onrender.com'
process.env.CLOUDINARY_CLOUD_NAME = ''
process.env.CLOUDINARY_API_KEY = ''
process.env.CLOUDINARY_API_SECRET = ''

let server
let baseUrl
let closeDatabase

before(async () => {
  const [{ app }, database] = await Promise.all([
    import('../server.js'),
    import('../server/db.js'),
  ])
  closeDatabase = database.closeDatabase
  await database.ensureDatabaseReady()
  await database.ensureInitialAdmin()
  server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
      server.closeAllConnections()
    })
  }
  if (closeDatabase) await closeDatabase()
  fs.rmSync(dataDir, { recursive: true, force: true })
})

async function request(pathname, { method = 'GET', body, cookie, csrfToken, origin } = {}) {
  const headers = {}
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'
  if (cookie) headers.Cookie = cookie
  if (csrfToken) headers['x-csrf-token'] = csrfToken
  if (origin) headers.Origin = origin
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  })
  return { response, data: await response.json() }
}

test('health and API routes return JSON rather than the SPA document', async () => {
  const health = await request('/api/health')
  assert.equal(health.response.status, 200)
  assert.deepEqual(health.data, { ok: true, database: 'connected' })

  const missingApiRoute = await request('/api/not-a-route')
  assert.equal(missingApiRoute.response.status, 404)
  assert.equal(missingApiRoute.data.success, false)
})

test('authenticated trustees can manage content and read contact messages', async () => {
  const unauthenticated = await request('/api/admin/gallery')
  assert.equal(unauthenticated.response.status, 401)
  const unauthenticatedMessages = await request('/api/admin/messages')
  assert.equal(unauthenticatedMessages.response.status, 401)
  const csrfResponse = await request('/api/csrf-token')
  const csrfCookie = csrfResponse.response.headers.get('set-cookie').split(';')[0]
  const csrfToken = csrfResponse.data.token
  const unauthenticatedAccountUpdate = await request('/api/admin/account', {
    method: 'PUT',
    body: { username: 'admin', currentPassword: 'test-only-password', newPassword: 'updated-test-password' },
    cookie: csrfCookie,
    csrfToken,
  })
  assert.equal(unauthenticatedAccountUpdate.response.status, 401)

  const publicBefore = await request('/api/content')
  assert.equal(publicBefore.response.status, 200)
  assert.equal(publicBefore.data.gallery.length, 38)
  assert.ok(publicBefore.data.gallery.every((photo) => !photo.title && !photo.caption && !photo.event_date))

  const invalidContactMessage = await request('/api/contact', {
    method: 'POST',
    body: { name: '', email: 'sender@example.com', subject: '', message: '' },
  })
  assert.equal(invalidContactMessage.response.status, 400)
  assert.equal(invalidContactMessage.data.field, 'name')

  const contactMessage = await request('/api/contact', {
    method: 'POST',
    body: {
      name: 'Contact Test Sender',
      mobile: '+91 9876543210',
      email: 'sender@example.com',
      subject: 'Contact inbox workflow test',
      message: 'A message for the trustee inbox.\nSecond line.',
    },
  })
  assert.equal(contactMessage.response.status, 201)
  assert.equal(contactMessage.data.success, true)

  const optionalContactDetailsMessage = await request('/api/contact', {
    method: 'POST',
    body: {
      name: 'Optional Details Sender',
      subject: 'Optional contact details test',
      message: 'A message without mobile or email.',
    },
  })
  assert.equal(optionalContactDetailsMessage.response.status, 201)

  const loginWithoutCsrf = await request('/api/admin/login', {
    method: 'POST',
    body: { username: 'test-trustee', password: 'test-only-password' },
  })
  assert.equal(loginWithoutCsrf.response.status, 403)

  const login = await request('/api/admin/login', {
    method: 'POST',
    body: { username: 'test-trustee', password: 'test-only-password' },
    cookie: csrfCookie,
    csrfToken,
    origin: process.env.RENDER_EXTERNAL_URL,
  })
  assert.equal(login.response.status, 200)
  assert.equal(login.response.headers.get('access-control-allow-origin'), process.env.RENDER_EXTERNAL_URL)
  const sessionCookie = login.response.headers.get('set-cookie').split(';')[0]
  const cookie = `${csrfCookie}; ${sessionCookie}`
  const restoredSession = await request('/api/admin/session', {
    cookie,
    origin: process.env.RENDER_EXTERNAL_URL,
  })
  assert.equal(restoredSession.response.status, 200)
  assert.equal(restoredSession.data.admin.username, 'test-trustee')

  const rejectedAccountUpdate = await request('/api/admin/account', {
    method: 'PUT',
    body: { username: 'admin', currentPassword: 'incorrect-password', newPassword: 'Change9!?' },
    cookie,
    csrfToken,
  })
  assert.equal(rejectedAccountUpdate.response.status, 400)

  const accountUpdate = await request('/api/admin/account', {
    method: 'PUT',
    body: { username: 'admin', currentPassword: 'test-only-password', newPassword: 'Change9!?' },
    cookie,
    csrfToken,
  })
  assert.equal(accountUpdate.response.status, 200)
  assert.equal(accountUpdate.data.admin.username, 'admin')
  assert.equal(accountUpdate.data.admin.name, 'Admin')
  const updatedSession = await request('/api/admin/session', { cookie, origin: process.env.RENDER_EXTERNAL_URL })
  assert.equal(updatedSession.data.admin.username, 'admin')

  const oldCredentials = await request('/api/admin/login', {
    method: 'POST',
    body: { username: 'test-trustee', password: 'test-only-password' },
    cookie: csrfCookie,
    csrfToken,
    origin: process.env.RENDER_EXTERNAL_URL,
  })
  assert.equal(oldCredentials.response.status, 401)
  const newCredentials = await request('/api/admin/login', {
    method: 'POST',
    body: { username: 'admin', password: 'Change9!?' },
    cookie: csrfCookie,
    csrfToken,
    origin: process.env.RENDER_EXTERNAL_URL,
  })
  assert.equal(newCredentials.response.status, 200)

  const inbox = await request('/api/admin/messages', {
    cookie,
    origin: process.env.RENDER_EXTERNAL_URL,
  })
  assert.equal(inbox.response.status, 200)
  assert.equal(inbox.data.items.length, 2)
  const storedMessage = inbox.data.items.find((item) => item.subject === 'Contact inbox workflow test')
  assert.ok(storedMessage)
  assert.equal(storedMessage.name, 'Contact Test Sender')
  assert.equal(storedMessage.mobile, '+91 9876543210')
  assert.equal(storedMessage.email, 'sender@example.com')
  assert.equal(storedMessage.message, 'A message for the trustee inbox.\nSecond line.')

  const storedOptionalMessage = inbox.data.items.find((item) => item.subject === 'Optional contact details test')
  assert.ok(storedOptionalMessage)
  assert.equal(storedOptionalMessage.mobile, null)
  assert.equal(storedOptionalMessage.email, '')

  const deleteMessage = await request(`/api/admin/messages/${storedMessage.id}`, {
    method: 'DELETE',
    cookie,
    csrfToken,
  })
  assert.equal(deleteMessage.response.status, 200)
  const deleteOptionalMessage = await request(`/api/admin/messages/${storedOptionalMessage.id}`, {
    method: 'DELETE',
    cookie,
    csrfToken,
  })
  assert.equal(deleteOptionalMessage.response.status, 200)
  const emptyInbox = await request('/api/admin/messages', {
    cookie,
    origin: process.env.RENDER_EXTERNAL_URL,
  })
  assert.equal(emptyInbox.data.items.length, 0)

  const blockedWithoutCsrf = await request('/api/admin/logout', { method: 'POST', cookie })
  assert.equal(blockedWithoutCsrf.response.status, 403)

  const news = await request('/api/admin/news', {
    method: 'POST',
    body: {
      title: 'Trustee Workflow News',
      description: 'A published update from the trustee dashboard.',
      date: new Date().toISOString().slice(0, 10),
      published: true,
    },
    cookie,
    csrfToken,
  })
  assert.equal(news.response.status, 201)
  const newsId = news.data.item.id
  const publicWithNews = await request('/api/content')
  assert.ok(publicWithNews.data.news.some((item) => Number(item.id) === Number(newsId)))
  const unpublishedNews = await request(`/api/admin/news/${newsId}`, {
    method: 'PUT',
    body: { ...news.data.item, published: false },
    cookie,
    csrfToken,
  })
  assert.equal(unpublishedNews.response.status, 200)
  const publicWithoutNews = await request('/api/content')
  assert.ok(!publicWithoutNews.data.news.some((item) => Number(item.id) === Number(newsId)))

  const photoForm = new FormData()
  photoForm.append('images', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0x00])], { type: 'image/jpeg' }), 'trust-event-1.jpg')
  photoForm.append('images', new Blob([Buffer.from([0xff, 0xd8, 0xff, 0x00])], { type: 'image/jpeg' }), 'trust-event-2.jpg')
  photoForm.append('title', '')
  photoForm.append('album', 'Trust Event')
  const upload = await request('/api/admin/gallery/upload', {
    method: 'POST',
    body: photoForm,
    cookie,
    csrfToken,
  })
  assert.equal(upload.response.status, 201)
  const photoId = upload.data.items[0].id
  assert.equal(upload.data.items.length, 2)
  assert.match(upload.data.items[0].image, /^\/uploads\//)
  assert.ok(fs.existsSync(path.join(dataDir, 'uploads', path.basename(upload.data.items[0].image))))
  const publicBeforeDetails = await request('/api/content')
  const photoWithoutDetails = publicBeforeDetails.data.gallery.find((photo) => Number(photo.id) === Number(photoId))
  assert.equal(photoWithoutDetails.title, '')
  assert.equal(photoWithoutDetails.caption, '')
  assert.equal(photoWithoutDetails.event_date, null)

  const photoUpdate = await request(`/api/admin/gallery/${photoId}`, {
    method: 'PUT',
    body: { title: 'Trust Event Photo', album: 'Trust Event', caption: 'A shared moment', eventDate: '' },
    cookie,
    csrfToken,
  })
  assert.equal(photoUpdate.response.status, 200)
  assert.equal(photoUpdate.data.item.title, 'Trust Event Photo')
  const publicAfterUpload = await request('/api/content')
  const publicPhoto = publicAfterUpload.data.gallery.find((photo) => Number(photo.id) === Number(photoId))
  assert.equal(publicPhoto.title, 'Trust Event Photo')
  assert.equal(publicPhoto.caption, 'A shared moment')
  assert.ok(publicPhoto.created_at)

  const event = await request('/api/admin/events', {
    method: 'POST',
    body: {
      title: 'Trustee Workflow Event',
      description: 'A published event from the trustee dashboard.',
      date: '2032-05-04',
      status: 'upcoming',
      published: true,
    },
    cookie,
    csrfToken,
  })
  assert.equal(event.response.status, 201)
  const eventId = event.data.item.id
  const publicWithEvent = await request('/api/content')
  assert.ok(publicWithEvent.data.events.some((item) => Number(item.id) === Number(eventId)))
  const eventUpdate = await request(`/api/admin/events/${eventId}`, {
    method: 'PUT',
    body: { ...event.data.item, status: 'completed' },
    cookie,
    csrfToken,
  })
  assert.equal(eventUpdate.response.status, 200)
  assert.equal(eventUpdate.data.item.status, 'completed')
  const unpublishedEvent = await request(`/api/admin/events/${eventId}`, {
    method: 'PUT',
    body: { ...eventUpdate.data.item, published: false },
    cookie,
    csrfToken,
  })
  assert.equal(unpublishedEvent.response.status, 200)
  const publicWithoutEvent = await request('/api/content')
  assert.ok(!publicWithoutEvent.data.events.some((item) => Number(item.id) === Number(eventId)))

  const today = new Date().toISOString().slice(0, 10)
  const announcement = await request('/api/admin/announcements', {
    method: 'POST',
    body: {
      title: 'Trustee Workflow Announcement',
      message: 'A current announcement.',
      startDate: today,
      enabled: true,
      published: true,
    },
    cookie,
    csrfToken,
  })
  assert.equal(announcement.response.status, 201)
  const announcementId = announcement.data.item.id
  const publicAfterPublish = await request('/api/content')
  assert.equal(publicAfterPublish.data.announcements[0].title, 'Trustee Workflow Announcement')

  const unpublish = await request(`/api/admin/announcements/${announcementId}`, {
    method: 'PUT',
    body: { ...announcement.data.item, published: false },
    cookie,
    csrfToken,
  })
  assert.equal(unpublish.response.status, 200)
  const publicAfterUnpublish = await request('/api/content')
  assert.equal(publicAfterUnpublish.data.announcements.length, 0)

  const deletePhoto = await request(`/api/admin/gallery/${photoId}`, {
    method: 'DELETE',
    cookie,
    csrfToken,
  })
  assert.equal(deletePhoto.response.status, 200)
  const deleteSecondPhoto = await request(`/api/admin/gallery/${upload.data.items[1].id}`, {
    method: 'DELETE',
    cookie,
    csrfToken,
  })
  assert.equal(deleteSecondPhoto.response.status, 200)
  const deleteEvent = await request(`/api/admin/events/${eventId}`, {
    method: 'DELETE',
    cookie,
    csrfToken,
  })
  assert.equal(deleteEvent.response.status, 200)
  const deleteNews = await request(`/api/admin/news/${newsId}`, {
    method: 'DELETE',
    cookie,
    csrfToken,
  })
  assert.equal(deleteNews.response.status, 200)
  const deleteAnnouncement = await request(`/api/admin/announcements/${announcementId}`, {
    method: 'DELETE',
    cookie,
    csrfToken,
  })
  assert.equal(deleteAnnouncement.response.status, 200)

  const logout = await request('/api/admin/logout', { method: 'POST', cookie, csrfToken })
  assert.equal(logout.response.status, 200)
  const afterLogout = await request('/api/admin/gallery', { cookie })
  assert.equal(afterLogout.response.status, 401)
})
