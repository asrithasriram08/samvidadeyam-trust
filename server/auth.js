import bcrypt from 'bcryptjs'

export function sanitizeText(value, maxLength = 2000) {
  if (value === null || value === undefined) return ''
  const normalized = String(value).replace(/\s+/g, ' ').trim()
  return normalized.slice(0, maxLength)
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function isValidImageUrl(value) {
  return /^https:\/\/[^\s]+$/i.test(value) || /^\/uploads\/[a-zA-Z0-9._/-]+$/.test(value)
}

function parseBoolean(value) {
  return value === true || value === 1 || value === '1' || value === 'true'
}

export function validateNewsInput(input = {}) {
  const title = sanitizeText(input.title, 200)
  const description = sanitizeText(input.description, 5000)
  const date = sanitizeText(input.date, 50)
  const image = sanitizeText(input.image, 500)

  if (!title) return { ok: false, message: 'News title is required.' }
  if (!description) return { ok: false, message: 'News description is required.' }
  if (!isValidDate(date)) return { ok: false, message: 'Enter a valid news date.' }
  if (image && !isValidImageUrl(image)) {
    return { ok: false, message: 'Image must be a valid URL or local path.' }
  }

  return {
    ok: true,
    data: {
      title,
      description,
      date,
      image: image || '',
      published: parseBoolean(input.published),
    },
  }
}

export function validateEventInput(input = {}) {
  const title = sanitizeText(input.title, 200)
  const description = sanitizeText(input.description, 5000)
  const date = sanitizeText(input.date, 50)
  const time = sanitizeText(input.time, 50)
  const location = sanitizeText(input.location, 200)
  const image = sanitizeText(input.image, 500)
  const status = sanitizeText(input.status || 'upcoming', 20).toLowerCase()

  if (!title) return { ok: false, message: 'Event title is required.' }
  if (!description) return { ok: false, message: 'Event description is required.' }
  if (!isValidDate(date)) return { ok: false, message: 'Enter a valid event date.' }
  if (!['upcoming', 'completed', 'cancelled'].includes(status)) {
    return { ok: false, message: 'Choose an event status.' }
  }
  if (image && !isValidImageUrl(image)) {
    return { ok: false, message: 'Event image must be a valid URL or local path.' }
  }

  return {
    ok: true,
    data: {
      title,
      description,
      date,
      time: time || '',
      location: location || '',
      image: image || '',
      status,
      published: parseBoolean(input.published),
    },
  }
}

export function validateGalleryInput(input = {}) {
  const title = sanitizeText(input.title, 200)
  const caption = sanitizeText(input.caption, 500)
  const album = sanitizeText(input.album, 120)
  const image = sanitizeText(input.image, 500)
  const eventDate = sanitizeText(input.eventDate, 20)

  if (!image) return { ok: false, message: 'Photo image is required.' }
  if (!isValidImageUrl(image)) {
    return { ok: false, message: 'Photo URL must be valid.' }
  }
  if (eventDate && !isValidDate(eventDate)) return { ok: false, message: 'Enter a valid photo date.' }

  return {
    ok: true,
    data: {
      title: title || '',
      caption: caption || '',
      album: album || 'General',
      image,
      eventDate: eventDate || null,
    },
  }
}

export function validateAnnouncementInput(input = {}) {
  const title = sanitizeText(input.title, 200)
  const message = sanitizeText(input.message, 2000)
  const image = sanitizeText(input.image, 500)
  const buttonText = sanitizeText(input.buttonText, 80)
  const buttonLink = sanitizeText(input.buttonLink, 500)
  const startDate = sanitizeText(input.startDate, 20)
  const endDate = sanitizeText(input.endDate, 20)

  if (!title) return { ok: false, message: 'Announcement title is required.' }
  if (!message) return { ok: false, message: 'Announcement message is required.' }
  if (!isValidDate(startDate)) return { ok: false, message: 'Choose a valid display start date.' }
  if (endDate && !isValidDate(endDate)) return { ok: false, message: 'Choose a valid display end date.' }
  if (endDate && endDate < startDate) {
    return { ok: false, message: 'The display end date must be on or after the start date.' }
  }
  if (image && !isValidImageUrl(image)) return { ok: false, message: 'Announcement image must be a valid URL.' }
  if (buttonLink && !(/^(https?:\/\/[^\s]+|\/(?!\/)[^\s]*)$/i.test(buttonLink))) {
    return { ok: false, message: 'Button link must be a website URL or a path on this site.' }
  }

  return {
    ok: true,
    data: {
      title,
      message,
      image: image || '',
      buttonText: buttonText || '',
      buttonLink: buttonLink || '',
      startDate,
      endDate: endDate || null,
      enabled: parseBoolean(input.enabled),
      published: parseBoolean(input.published),
    },
  }
}

export function validateContactInput(input = {}) {
  const name = sanitizeText(input.name, 120)
  const mobile = sanitizeText(input.mobile, 40)
  const email = sanitizeText(input.email, 254)
  const subject = sanitizeText(input.subject, 200)
  const message = String(input.message ?? '').replace(/\u0000/g, '').replace(/\r\n?/g, '\n').trim().slice(0, 5000)
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

  if (!name) return { ok: false, field: 'name', message: 'Name is required.' }
  if (email && !emailPattern.test(email)) return { ok: false, field: 'email', message: 'Invalid email.' }
  if (!subject) return { ok: false, field: 'subject', message: 'Subject is required.' }
  if (!message) return { ok: false, field: 'message', message: 'Message is required.' }

  return { ok: true, data: { name, mobile, email, subject, message } }
}

export function validateAdminAccountInput(input = {}) {
  const username = sanitizeText(input.username, 80)
  const currentPassword = String(input.currentPassword || '')
  const newPassword = String(input.newPassword || '')

  if (!/^[a-zA-Z0-9._-]{3,80}$/.test(username)) {
    return { ok: false, message: 'Username must be 3–80 characters using letters, numbers, dots, underscores, or hyphens.' }
  }
  if (!currentPassword) return { ok: false, message: 'Current password is required.' }
  if (newPassword.length < 8 || Buffer.byteLength(newPassword, 'utf8') > 72) {
    return { ok: false, message: 'New password must be at least 8 characters and no more than 72 bytes.' }
  }

  return { ok: true, data: { username, currentPassword, newPassword } }
}

export function verifyPassword(password, hash) {
  if (!password || !hash) return false
  return bcrypt.compareSync(password, hash)
}

export function createPasswordHash(password) {
  return bcrypt.hashSync(password, 10)
}
