import crypto from 'node:crypto'

const csrfCookie = 'csrf_token'
const csrfHeader = 'x-csrf-token'

function readCookie(req, name) {
  const value = req.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))
  return value ? decodeURIComponent(value.slice(name.length + 1)) : ''
}

export function csrfTokenEndpoint(req, res) {
  const token = readCookie(req, csrfCookie) || crypto.randomBytes(32).toString('hex')
  res.cookie(csrfCookie, token, {
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  })
  res.json({ token })
}

export function csrfProtection(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next()
  if (req.path === '/api/contact') return next()

  const cookieToken = readCookie(req, csrfCookie)
  const requestToken = req.get(csrfHeader)
  if (!cookieToken || !requestToken) {
    return res.status(403).json({ success: false, message: 'Invalid CSRF token.' })
  }
  const cookieBuffer = Buffer.from(cookieToken)
  const requestBuffer = Buffer.from(requestToken)
  if (cookieBuffer.length !== requestBuffer.length || !crypto.timingSafeEqual(cookieBuffer, requestBuffer)) {
    return res.status(403).json({ success: false, message: 'Invalid CSRF token.' })
  }
  next()
}
