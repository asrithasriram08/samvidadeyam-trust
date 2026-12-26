import React, { useEffect, useMemo, useRef, useState } from 'react'

const initialNews = { title: '', description: '', date: '', image: '', published: true }
const initialEvent = { title: '', description: '', date: '', time: '', location: '', image: '', status: 'upcoming', published: true }
const initialGalleryForm = { title: '', caption: '', album: '', eventDate: '' }
const initialAnnouncement = {
  title: '',
  message: '',
  image: '',
  buttonText: '',
  buttonLink: '',
  startDate: new Date().toISOString().slice(0, 10),
  endDate: '',
  enabled: true,
  published: false,
}
const acceptedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
const acceptedImageExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp'])
const maximumImageSize = 8 * 1024 * 1024
const maximumGalleryFiles = 20

async function responseData(response) {
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error('The admin API returned a web page instead of JSON. Configure Render to run the Express web service with npm start.')
  }
  try {
    return await response.json()
  } catch {
    throw new Error('The server returned an unexpected response. Check that the admin service is running.')
  }
}

async function getCsrfToken() {
  const response = await fetch('/api/csrf-token', { credentials: 'include' })
  const data = await responseData(response)
  if (!response.ok || !data.token) throw new Error(data.message || 'Unable to start a secure session.')
  return data.token
}

async function apiRequest(url, { method = 'GET', body } = {}) {
  const headers = {}
  const options = { method, headers, credentials: 'include' }
  if (method === 'GET') options.cache = 'no-store'
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    headers['x-csrf-token'] = await getCsrfToken()
  }
  if (body !== undefined) {
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      options.body = body
    } else {
      headers['Content-Type'] = 'application/json'
      options.body = JSON.stringify(body)
    }
  }
  const response = await fetch(url, options)
  const data = await responseData(response)
  if (!response.ok || data.success === false) {
    throw new Error(data.message || 'The request could not be completed.')
  }
  return data
}

function uploadGalleryFiles(formData, onProgress) {
  return getCsrfToken().then((csrfToken) => new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', '/api/admin/gallery/upload')
    request.withCredentials = true
    request.setRequestHeader('x-csrf-token', csrfToken)
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    })
    request.addEventListener('load', () => {
      let data
      try {
        data = JSON.parse(request.responseText)
      } catch {
        reject(new Error('The server returned an unexpected response.'))
        return
      }
      if (request.status < 200 || request.status >= 300 || !data.success) {
        reject(new Error(data.message || 'Photo upload failed.'))
        return
      }
      resolve(data)
    })
    request.addEventListener('error', () => reject(new Error('Could not connect to the server. Check your connection and try again.')))
    request.send(formData)
  }))
}

function validateImageFile(file) {
  if (!file) return 'Choose a photo first.'
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
  if (!acceptedImageExtensions.has(extension) || (file.type && !acceptedImageTypes.has(file.type))) {
    return 'Choose a JPG, PNG, or WebP photo.'
  }
  if (file.size > maximumImageSize) return 'Each photo must be 8 MB or smaller.'
  return ''
}

function useObjectUrl(file) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!file) {
      setUrl('')
      return undefined
    }
    const objectUrl = URL.createObjectURL(file)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file])
  return url
}

function formatDate(value) {
  if (!value) return ''
  const datePart = String(value).slice(0, 10)
  const date = new Date(`${datePart}T12:00:00`)
  return Number.isNaN(date.getTime())
    ? datePart
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function AdminLogin({ onLogin, initialError = '' }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [error, setError] = useState(initialError)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const csrfToken = await getCsrfToken()
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken,
        },
        credentials: 'include',
        body: JSON.stringify({ username, password }),
      })
      const data = await responseData(response)
      if (!response.ok || !data.success) throw new Error(data.message || 'Sign in failed.')
      onLogin(data.admin)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="admin-shell">
      <div className="admin-login">
        <div className="admin-login__brand">
          <img src="/assets/logo.png" alt="Samvidadeyam Trust logo" />
          <span className="eyebrow">Trustee Administration</span>
        </div>
        <div className="admin-login__header">
          <h1>Trustee Administration</h1>
          <p>Manage your website content with ease.</p>
        </div>
        <form onSubmit={handleSubmit} className="admin-form">
          <label>
            Username
            <input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required />
          </label>
          <label>
            Password
            <input
              autoComplete="current-password"
              type={passwordVisible ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <button
            className="admin-password-toggle"
            type="button"
            aria-pressed={passwordVisible}
            onClick={() => setPasswordVisible((visible) => !visible)}
          >
            {passwordVisible ? 'Hide password' : 'Show password'}
          </button>
          {error && <p className="form-message form-message--error" role="alert">{error}</p>}
          <button className="btn btn--primary" type="submit" disabled={loading}>
            {loading ? 'Signing in…' : 'Log in'}
          </button>
        </form>
      </div>
    </div>
  )
}

function AdminDashboard({ admin, onLogout }) {
  const [activeArea, setActiveArea] = useState('gallery')
  const [news, setNews] = useState([])
  const [events, setEvents] = useState([])
  const [gallery, setGallery] = useState([])
  const [announcements, setAnnouncements] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState({ type: '', message: '' })
  const [newsForm, setNewsForm] = useState(initialNews)
  const [eventForm, setEventForm] = useState(initialEvent)
  const [galleryForm, setGalleryForm] = useState(initialGalleryForm)
  const [announcementForm, setAnnouncementForm] = useState(initialAnnouncement)
  const [editNewsId, setEditNewsId] = useState(null)
  const [editEventId, setEditEventId] = useState(null)
  const [editGalleryId, setEditGalleryId] = useState(null)
  const [editAnnouncementId, setEditAnnouncementId] = useState(null)
  const [selectedPhotos, setSelectedPhotos] = useState([])
  const [selectedGalleryIds, setSelectedGalleryIds] = useState(() => new Set())
  const [eventPoster, setEventPoster] = useState(null)
  const [announcementImage, setAnnouncementImage] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [dragging, setDragging] = useState(false)
  const announcementFormRef = useRef(null)
  const galleryAlbums = useMemo(() => {
    const albums = new Map()
    gallery.forEach((item) => {
      const album = String(item.album || '').trim()
      if (album) albums.set(album.toLowerCase(), album)
    })
    return [...albums.values()].sort((first, second) => first.localeCompare(second))
  }, [gallery])
  const selectedPhotoPreviews = useMemo(
    () => selectedPhotos.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [selectedPhotos],
  )
  const announcementPreviewUrl = useObjectUrl(announcementImage)

  useEffect(() => () => selectedPhotoPreviews.forEach(({ url }) => URL.revokeObjectURL(url)), [selectedPhotoPreviews])

  const loadData = async (showInitialLoading = false) => {
    if (showInitialLoading) setLoading(true)
    try {
      const [newsData, eventData, galleryData, announcementData] = await Promise.all([
        apiRequest('/api/admin/news'),
        apiRequest('/api/admin/events'),
        apiRequest('/api/admin/gallery'),
        apiRequest('/api/admin/announcements'),
      ])
      setNews(Array.isArray(newsData.items) ? newsData.items : [])
      setEvents(Array.isArray(eventData.items) ? eventData.items : [])
      setGallery(Array.isArray(galleryData.items) ? galleryData.items : [])
      setAnnouncements(Array.isArray(announcementData.items) ? announcementData.items : [])
      setStatus((current) => current.type === 'error' ? { type: '', message: '' } : current)
    } catch (error) {
      setStatus({ type: 'error', message: error.message })
    } finally {
      if (showInitialLoading) setLoading(false)
    }
  }

  useEffect(() => {
    loadData(true)
  }, [])

  const saveNews = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      const endpoint = editNewsId ? `/api/admin/news/${editNewsId}` : '/api/admin/news'
      const data = await apiRequest(endpoint, { method: editNewsId ? 'PUT' : 'POST', body: newsForm })
      setNewsForm(initialNews)
      setEditNewsId(null)
      setStatus({ type: 'success', message: editNewsId ? 'News update saved.' : 'News update added.' })
      await loadData()
      return data
    } catch (error) {
      setStatus({ type: 'error', message: error.message })
      return null
    } finally {
      setBusy(false)
    }
  }

  const saveEvent = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      let image = eventForm.image
      if (eventPoster) {
        const formData = new FormData()
        formData.append('image', eventPoster)
        const uploaded = await apiRequest('/api/admin/upload-image', { method: 'POST', body: formData })
        image = uploaded.image
      }
      const endpoint = editEventId ? `/api/admin/events/${editEventId}` : '/api/admin/events'
      await apiRequest(endpoint, {
        method: editEventId ? 'PUT' : 'POST',
        body: { ...eventForm, image },
      })
      setEventForm(initialEvent)
      setEventPoster(null)
      setEditEventId(null)
      setStatus({ type: 'success', message: editEventId ? 'Event saved.' : 'Event added.' })
      await loadData()
    } catch (error) {
      setStatus({ type: 'error', message: error.message })
    } finally {
      setBusy(false)
    }
  }

  const handlePhotoSelection = (fileList) => {
    const incoming = [...fileList]
    if (!incoming.length) return
    const validationError = incoming.map(validateImageFile).find(Boolean)
    if (validationError) {
      setStatus({ type: 'error', message: validationError })
      return
    }
    if (selectedPhotos.length + incoming.length > maximumGalleryFiles) {
      setStatus({ type: 'error', message: `Choose no more than ${maximumGalleryFiles} photos at a time.` })
      return
    }
    setSelectedPhotos((current) => [...current, ...incoming])
    setStatus({ type: '', message: '' })
  }

  const saveGalleryItem = async (event) => {
    event.preventDefault()
    if (!selectedPhotos.length) {
      setStatus({ type: 'error', message: 'Select at least one photo to upload.' })
      return
    }
    setUploading(true)
    setUploadProgress(0)
    const formData = new FormData()
    selectedPhotos.forEach((file) => formData.append('images', file))
    Object.entries(galleryForm).forEach(([key, value]) => formData.append(key, value))
    try {
      const data = await uploadGalleryFiles(formData, setUploadProgress)
      const count = Array.isArray(data.items) ? data.items.length : selectedPhotos.length
      setSelectedPhotos([])
      setGalleryForm(initialGalleryForm)
      setStatus({ type: 'success', message: `${count} photo${count === 1 ? '' : 's'} uploaded to the gallery.` })
      await loadData()
    } catch (error) {
      setStatus({ type: 'error', message: error.message })
    } finally {
      setUploading(false)
    }
  }

  const saveGalleryDetails = async (event) => {
    event.preventDefault()
    if (!editGalleryId) return
    setBusy(true)
    try {
      await apiRequest(`/api/admin/gallery/${editGalleryId}`, { method: 'PUT', body: galleryForm })
      setEditGalleryId(null)
      setGalleryForm(initialGalleryForm)
      setStatus({ type: 'success', message: 'Photo details saved.' })
      await loadData()
    } catch (error) {
      setStatus({ type: 'error', message: error.message })
    } finally {
      setBusy(false)
    }
  }

  const saveAnnouncement = async (published) => {
    setBusy(true)
    try {
      let image = announcementForm.image
      if (announcementImage) {
        const formData = new FormData()
        formData.append('image', announcementImage)
        const uploaded = await apiRequest('/api/admin/upload-image', { method: 'POST', body: formData })
        image = uploaded.image
      }

      const endpoint = editAnnouncementId
        ? `/api/admin/announcements/${editAnnouncementId}`
        : '/api/admin/announcements'
      await apiRequest(endpoint, {
        method: editAnnouncementId ? 'PUT' : 'POST',
        body: { ...announcementForm, image, published },
      })
      setAnnouncementForm(initialAnnouncement)
      setAnnouncementImage(null)
      setEditAnnouncementId(null)
      setStatus({
        type: 'success',
        message: published ? 'Announcement published on the website.' : 'Announcement saved as a draft.',
      })
      await loadData()
    } catch (error) {
      setStatus({ type: 'error', message: error.message })
    } finally {
      setBusy(false)
    }
  }

  const submitAnnouncement = (published) => {
    if (!announcementFormRef.current?.reportValidity()) return
    saveAnnouncement(published)
  }

  const setAnnouncementPublished = async (announcement, published) => {
    setBusy(true)
    try {
      await apiRequest(`/api/admin/announcements/${announcement.id}`, {
        method: 'PUT',
        body: {
          title: announcement.title,
          message: announcement.message,
          image: announcement.image || '',
          buttonText: announcement.buttonText || '',
          buttonLink: announcement.buttonLink || '',
          startDate: String(announcement.startDate).slice(0, 10),
          endDate: announcement.endDate ? String(announcement.endDate).slice(0, 10) : '',
          enabled: published ? true : Boolean(announcement.enabled),
          published,
        },
      })
      setStatus({ type: 'success', message: published ? 'Announcement published.' : 'Announcement unpublished.' })
      await loadData()
    } catch (error) {
      setStatus({ type: 'error', message: error.message })
    } finally {
      setBusy(false)
    }
  }

  const deleteRecord = async (type, item) => {
    if (!window.confirm(`Delete "${item.title}"? This cannot be undone.`)) return
    setBusy(true)
    try {
      await apiRequest(`/api/admin/${type}/${item.id}`, { method: 'DELETE' })
      setStatus({ type: 'success', message: 'Item deleted.' })
      await loadData()
    } catch (error) {
      setStatus({ type: 'error', message: error.message })
    } finally {
      setBusy(false)
    }
  }

  const toggleGallerySelection = (id) => {
    setSelectedGalleryIds((current) => {
      const next = new Set(current)
      if (next.has(Number(id))) next.delete(Number(id))
      else next.add(Number(id))
      return next
    })
  }

  const deleteSelectedPhotos = async () => {
    if (!selectedGalleryIds.size) return
    if (!window.confirm(`Delete ${selectedGalleryIds.size} selected photos permanently?`)) return
    setBusy(true)
    try {
      await apiRequest('/api/admin/gallery', {
        method: 'DELETE',
        body: { ids: [...selectedGalleryIds] },
      })
      setSelectedGalleryIds(new Set())
      setStatus({ type: 'success', message: 'Selected photos deleted.' })
      await loadData()
    } catch (error) {
      setStatus({ type: 'error', message: error.message })
    } finally {
      setBusy(false)
    }
  }

  const logout = async () => {
    setBusy(true)
    try {
      await apiRequest('/api/admin/logout', { method: 'POST' })
      onLogout()
    } catch (error) {
      setStatus({ type: 'error', message: error.message })
    } finally {
      setBusy(false)
    }
  }

  const editGalleryItem = (item) => {
    setSelectedPhotos([])
    setEditGalleryId(item.id)
    setGalleryForm({
      title: item.title,
      caption: item.caption || '',
      album: item.album === 'General' ? '' : (item.album || ''),
      eventDate: item.event_date ? String(item.event_date).slice(0, 10) : '',
    })
    setActiveArea('gallery')
  }

  const editAnnouncement = (item) => {
    setEditAnnouncementId(item.id)
    setAnnouncementImage(null)
    setAnnouncementForm({
      title: item.title,
      message: item.message,
      image: item.image || '',
      buttonText: item.buttonText || '',
      buttonLink: item.buttonLink || '',
      startDate: String(item.startDate).slice(0, 10),
      endDate: item.endDate ? String(item.endDate).slice(0, 10) : '',
      enabled: Boolean(item.enabled),
      published: Boolean(item.published),
    })
    setActiveArea('announcements')
  }

  const areas = [
    { id: 'gallery', label: 'Manage Gallery', description: 'Upload and organize photos' },
    { id: 'events', label: 'Manage Events', description: 'Add and update event details' },
    { id: 'announcements', label: 'Website Announcements', description: 'Publish timely messages' },
    { id: 'account', label: 'Account', description: 'Trustee account and sign out' },
  ]

  return (
    <div className="admin-shell admin-shell--dashboard">
      <div className="admin-dashboard">
        <header className="admin-dashboard__header">
          <div className="admin-dashboard__identity">
            <img src="/assets/logo.png" alt="" />
            <div>
              <span className="eyebrow">Trustee Administration</span>
              <h1>Welcome to Samvidadeyam Administration</h1>
              <p>{admin?.name ? `Welcome, ${admin.name}.` : 'Manage the Trust website content.'}</p>
            </div>
          </div>
          <button className="btn btn--ghost admin-logout" type="button" onClick={logout} disabled={busy}>
            Log out
          </button>
        </header>

        <nav className="admin-navigation" aria-label="Administration areas">
          {areas.map((area) => (
            <button
              className={`admin-navigation__item${activeArea === area.id ? ' is-active' : ''}`}
              key={area.id}
              type="button"
              aria-current={activeArea === area.id ? 'page' : undefined}
              onClick={() => setActiveArea(area.id)}
            >
              <strong>{area.label}</strong>
              <span>{area.description}</span>
            </button>
          ))}
        </nav>

        {status.message && (
          <p className={`form-message form-message--${status.type || 'info'} admin-status`} role="status">
            {status.message}
          </p>
        )}
        {loading ? (
          <div className="admin-loading" role="status">Loading your website content…</div>
        ) : (
          <div className="admin-workspace">
            {activeArea === 'gallery' && (
              <section className="admin-panel" aria-labelledby="gallery-management-heading">
                <h2 id="gallery-management-heading">Manage Gallery</h2>
                <p className="admin-panel__intro">Add photos to the public gallery. Photos are published after the server confirms the upload.</p>

                <form className="admin-form" onSubmit={editGalleryId ? saveGalleryDetails : saveGalleryItem}>
                  {!editGalleryId && (
                    <>
                      <div
                        className={`admin-dropzone${dragging ? ' is-dragging' : ''}`}
                        onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={(event) => {
                          event.preventDefault()
                          setDragging(false)
                          handlePhotoSelection(event.dataTransfer.files)
                        }}
                      >
                        <strong>Upload Photos to Gallery</strong>
                        <p>Select photos from your device or drag and drop them here.</p>
                        <p>JPG, PNG, or WebP · up to 8 MB per photo · up to 20 photos at once</p>
                        <label className="btn btn--outline admin-file-picker">
                          Select Photos
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                            multiple
                            onChange={(event) => {
                              handlePhotoSelection(event.target.files)
                              event.target.value = ''
                            }}
                          />
                        </label>
                      </div>
                      {selectedPhotoPreviews.length > 0 && (
                        <div className="admin-selected-photos" aria-label="Selected photo previews">
                          {selectedPhotoPreviews.map(({ file, url }, index) => (
                            <div className="admin-selected-photo" key={`${file.name}-${index}`}>
                              <img src={url} alt={`Preview: ${file.name}`} />
                              <span title={file.name}>{file.name}</span>
                              <button type="button" className="btn btn--ghost" onClick={() => setSelectedPhotos((items) => items.filter((_, itemIndex) => itemIndex !== index))}>
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  {editGalleryId && <p className="admin-editing">Editing photo details. The photo itself will not be changed.</p>}
                  <div className="admin-form__fields">
                    <label>
                      Photo title (optional)
                      <input value={galleryForm.title} onChange={(event) => setGalleryForm({ ...galleryForm, title: event.target.value })} maxLength="200" />
                    </label>
                    <label>
                      Album or event
                      <select className="admin-gallery-album" value={galleryForm.album} onChange={(event) => setGalleryForm({ ...galleryForm, album: event.target.value })}>
                        <option value="">Choose an album or event</option>
                        {galleryAlbums.map((album) => <option key={album} value={album}>{album}</option>)}
                      </select>
                    </label>
                    <label>
                      Short description (optional)
                      <input value={galleryForm.caption} onChange={(event) => setGalleryForm({ ...galleryForm, caption: event.target.value })} maxLength="500" />
                    </label>
                    <label>
                      Event date (optional)
                      <input type="date" value={galleryForm.eventDate} onChange={(event) => setGalleryForm({ ...galleryForm, eventDate: event.target.value })} />
                    </label>
                  </div>
                  {editGalleryId ? (
                    <div className="admin-form__actions">
                      <button className="btn btn--primary" type="submit" disabled={busy}>Save photo details</button>
                      <button className="btn btn--ghost" type="button" onClick={() => { setEditGalleryId(null); setGalleryForm(initialGalleryForm) }}>Cancel</button>
                    </div>
                  ) : (
                    <>
                      {uploading && <progress className="admin-upload-progress" max="100" value={uploadProgress} aria-label={`Upload progress ${uploadProgress}%`} />}
                      <button className="btn btn--primary admin-primary-action" type="submit" disabled={uploading || selectedPhotos.length === 0}>
                        {uploading ? `Uploading photos… ${uploadProgress}%` : `Upload ${selectedPhotos.length || ''} ${selectedPhotos.length === 1 ? 'Photo' : 'Photos'}`.trim()}
                      </button>
                    </>
                  )}
                </form>

                <div className="admin-list-heading">
                  <div>
                    <h3>Photos on the website</h3>
                    <p>{gallery.length} photo{gallery.length === 1 ? '' : 's'}</p>
                  </div>
                  {gallery.length > 0 && (
                    <label className="admin-select-all">
                      <input
                        type="checkbox"
                        checked={selectedGalleryIds.size === gallery.length}
                        onChange={(event) => setSelectedGalleryIds(event.target.checked ? new Set(gallery.map((item) => Number(item.id))) : new Set())}
                      />
                      Select all
                    </label>
                  )}
                </div>
                {selectedGalleryIds.size > 0 && (
                  <button className="btn btn--ghost danger admin-bulk-delete" type="button" disabled={busy} onClick={deleteSelectedPhotos}>
                    Delete selected ({selectedGalleryIds.size})
                  </button>
                )}
                {gallery.length === 0 ? (
                  <p className="admin-empty">No photos have been uploaded yet.</p>
                ) : (
                  <div className="admin-gallery">
                    {gallery.map((item) => (
                      <article className="admin-gallery__card" key={item.id}>
                        <label className="admin-gallery__select">
                          <input type="checkbox" checked={selectedGalleryIds.has(Number(item.id))} onChange={() => toggleGallerySelection(item.id)} />
                          Select photo
                        </label>
                        {item.image && <img src={item.image} alt={item.title} loading="lazy" />}
                        <div className="admin-gallery__details">
                          <strong>{item.title || 'Untitled photo'}</strong>
                          <p>{item.album}</p>
                          {item.event_date && <p>Event date: {formatDate(item.event_date)}</p>}
                          {item.created_at && <p>Uploaded: {formatDate(item.created_at)}</p>}
                        </div>
                        <div className="admin-actions">
                          <button className="btn btn--ghost" type="button" onClick={() => editGalleryItem(item)}>Edit details</button>
                          <button className="btn btn--ghost danger" type="button" disabled={busy} onClick={() => deleteRecord('gallery', item)}>Delete photo</button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {activeArea === 'events' && (
              <section className="admin-panel" aria-labelledby="events-management-heading">
                <h2 id="events-management-heading">Manage Events</h2>
                <p className="admin-panel__intro">Add an event or update one already on the website. You can save an event as a draft before publishing.</p>
                <form className="admin-form" onSubmit={saveEvent}>
                  <div className="admin-form__fields">
                    <label>
                      Event title
                      <input value={eventForm.title} onChange={(event) => setEventForm({ ...eventForm, title: event.target.value })} maxLength="200" required />
                    </label>
                    <label>
                      Event date
                      <input type="date" value={eventForm.date} onChange={(event) => setEventForm({ ...eventForm, date: event.target.value })} required />
                    </label>
                    <label>
                      Time (optional)
                      <input value={eventForm.time} onChange={(event) => setEventForm({ ...eventForm, time: event.target.value })} maxLength="50" />
                    </label>
                    <label>
                      Venue or location (optional)
                      <input value={eventForm.location} onChange={(event) => setEventForm({ ...eventForm, location: event.target.value })} maxLength="200" />
                    </label>
                    <label>
                      Event status
                      <select value={eventForm.status} onChange={(event) => setEventForm({ ...eventForm, status: event.target.value })}>
                        <option value="upcoming">Upcoming</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </label>
                    <label>
                      Event poster or photo (optional)
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        onChange={(event) => {
                          const file = event.target.files?.[0] || null
                          const error = file ? validateImageFile(file) : ''
                          if (error) setStatus({ type: 'error', message: error })
                          else setEventPoster(file)
                          event.target.value = ''
                        }}
                      />
                      {eventPoster && <span className="admin-file-name">{eventPoster.name}</span>}
                    </label>
                  </div>
                  <label>
                    Short description
                    <textarea value={eventForm.description} onChange={(event) => setEventForm({ ...eventForm, description: event.target.value })} rows="4" maxLength="5000" required />
                  </label>
                  <label className="checkbox-row">
                    <input type="checkbox" checked={eventForm.published} onChange={(event) => setEventForm({ ...eventForm, published: event.target.checked })} />
                    Publish on the website
                  </label>
                  <div className="admin-form__actions">
                    <button className="btn btn--primary" type="submit" disabled={busy}>
                      {busy ? 'Saving…' : editEventId ? 'Save event' : 'Add event'}
                    </button>
                    {editEventId && <button className="btn btn--ghost" type="button" onClick={() => { setEditEventId(null); setEventForm(initialEvent); setEventPoster(null) }}>Cancel</button>}
                  </div>
                </form>
                <div className="admin-list">
                  <h3>Events</h3>
                  {events.length === 0 ? <p className="admin-empty">No events have been added yet.</p> : events.map((item) => (
                    <article className="admin-list__item" key={item.id}>
                      <div>
                        <strong>{item.title}</strong>
                        <p>{formatDate(item.date)}{item.time ? ` · ${item.time}` : ''}</p>
                        <p className="admin-status-label">{item.status || 'upcoming'} · {item.published === true || Number(item.published) === 1 ? 'Published' : 'Draft'}</p>
                      </div>
                      <div className="admin-actions">
                        <button className="btn btn--ghost" type="button" onClick={() => { setEditEventId(item.id); setEventForm({ title: item.title, description: item.description, date: String(item.date).slice(0, 10), time: item.time || '', location: item.location || '', image: item.image || '', status: item.status || 'upcoming', published: item.published === true || Number(item.published) === 1 }); setEventPoster(null) }}>Edit</button>
                        <button className="btn btn--ghost danger" type="button" disabled={busy} onClick={() => deleteRecord('events', item)}>Delete event</button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {activeArea === 'announcements' && (
              <section className="admin-panel" aria-labelledby="announcements-management-heading">
                <h2 id="announcements-management-heading">Website Announcements</h2>
                <p className="admin-panel__intro">Create a short message for the homepage. Review the preview before saving or publishing it.</p>
                <form ref={announcementFormRef} className="admin-form" onSubmit={(event) => { event.preventDefault(); submitAnnouncement(false) }}>
                  <div className="admin-form__fields">
                    <label>
                      Announcement title
                      <input value={announcementForm.title} onChange={(event) => setAnnouncementForm({ ...announcementForm, title: event.target.value })} maxLength="200" required />
                    </label>
                    <label>
                      Display start date
                      <input type="date" value={announcementForm.startDate} onChange={(event) => setAnnouncementForm({ ...announcementForm, startDate: event.target.value })} required />
                    </label>
                    <label>
                      Display end date (optional)
                      <input type="date" value={announcementForm.endDate} onChange={(event) => setAnnouncementForm({ ...announcementForm, endDate: event.target.value })} />
                    </label>
                    <label>
                      Button text (optional)
                      <input value={announcementForm.buttonText} onChange={(event) => setAnnouncementForm({ ...announcementForm, buttonText: event.target.value })} maxLength="80" />
                    </label>
                    <label>
                      Button link (optional)
                      <input value={announcementForm.buttonLink} onChange={(event) => setAnnouncementForm({ ...announcementForm, buttonLink: event.target.value })} placeholder="/events or https://…" maxLength="500" />
                    </label>
                    <label>
                      Announcement image or poster (optional)
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        onChange={(event) => {
                          const file = event.target.files?.[0] || null
                          const error = file ? validateImageFile(file) : ''
                          if (error) setStatus({ type: 'error', message: error })
                          else setAnnouncementImage(file)
                          event.target.value = ''
                        }}
                      />
                      {announcementImage && <span className="admin-file-name">{announcementImage.name}</span>}
                    </label>
                  </div>
                  <label>
                    Short message
                    <textarea value={announcementForm.message} onChange={(event) => setAnnouncementForm({ ...announcementForm, message: event.target.value })} rows="4" maxLength="2000" required />
                  </label>
                  <label className="checkbox-row">
                    <input type="checkbox" checked={announcementForm.enabled} onChange={(event) => setAnnouncementForm({ ...announcementForm, enabled: event.target.checked })} />
                    Show this announcement during its display dates
                  </label>
                  <div className="admin-announcement-preview">
                    <span className="eyebrow">Live preview</span>
                    <div className="admin-announcement-preview__card">
                      {(announcementPreviewUrl || announcementForm.image) && (
                        <img src={announcementPreviewUrl || announcementForm.image} alt="" />
                      )}
                      <div>
                        <strong>{announcementForm.title || 'Announcement title'}</strong>
                        <p>{announcementForm.message || 'Your short announcement message will appear here.'}</p>
                        {announcementForm.buttonText && <span className="btn btn--outline">{announcementForm.buttonText}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="admin-form__actions">
                    <button className="btn btn--ghost" type="button" disabled={busy} onClick={() => submitAnnouncement(false)}>
                      {editAnnouncementId ? 'Save as draft' : 'Save as draft'}
                    </button>
                    <button className="btn btn--primary" type="button" disabled={busy} onClick={() => submitAnnouncement(true)}>
                      {busy ? 'Saving…' : editAnnouncementId ? 'Publish on website' : 'Publish on website'}
                    </button>
                    {editAnnouncementId && <button className="btn btn--ghost" type="button" onClick={() => { setEditAnnouncementId(null); setAnnouncementForm(initialAnnouncement); setAnnouncementImage(null) }}>Cancel</button>}
                  </div>
                </form>

                <div className="admin-list">
                  <h3>Saved announcements</h3>
                  {announcements.length === 0 ? <p className="admin-empty">No announcements yet.</p> : announcements.map((item) => {
                    const published = item.published === true || Number(item.published) === 1
                    const enabled = item.enabled === true || Number(item.enabled) === 1
                    return (
                      <article className="admin-list__item" key={item.id}>
                        <div>
                          <strong>{item.title}</strong>
                          <p>{formatDate(item.startDate)}{item.endDate ? ` – ${formatDate(item.endDate)}` : ''}</p>
                          <p className="admin-status-label">{published && enabled ? 'Published' : published ? 'Paused' : 'Draft'}</p>
                        </div>
                        <div className="admin-actions">
                          <button className="btn btn--ghost" type="button" onClick={() => editAnnouncement(item)}>Edit</button>
                          <button className="btn btn--ghost" type="button" disabled={busy} onClick={() => setAnnouncementPublished(item, !published)}>
                            {published ? 'Unpublish' : 'Publish'}
                          </button>
                          <button className="btn btn--ghost danger" type="button" disabled={busy} onClick={() => deleteRecord('announcements', item)}>Delete</button>
                        </div>
                      </article>
                    )
                  })}
                </div>

                <details className="admin-secondary">
                  <summary>Manage news updates</summary>
                  <p className="admin-panel__intro">These are the existing dated news items shown on the News page.</p>
                  <form className="admin-form" onSubmit={saveNews}>
                    <label>
                      News title
                      <input value={newsForm.title} onChange={(event) => setNewsForm({ ...newsForm, title: event.target.value })} required />
                    </label>
                    <label>
                      News date
                      <input type="date" value={newsForm.date} onChange={(event) => setNewsForm({ ...newsForm, date: event.target.value })} required />
                    </label>
                    <label>
                      Image URL (optional)
                      <input value={newsForm.image} onChange={(event) => setNewsForm({ ...newsForm, image: event.target.value })} placeholder="https://… or /uploads/…" />
                    </label>
                    <label>
                      Description
                      <textarea value={newsForm.description} onChange={(event) => setNewsForm({ ...newsForm, description: event.target.value })} rows="4" required />
                    </label>
                    <label className="checkbox-row">
                      <input type="checkbox" checked={newsForm.published} onChange={(event) => setNewsForm({ ...newsForm, published: event.target.checked })} />
                      Publish this news update
                    </label>
                    <div className="admin-form__actions">
                      <button className="btn btn--primary" type="submit" disabled={busy}>{editNewsId ? 'Save news update' : 'Add news update'}</button>
                      {editNewsId && <button className="btn btn--ghost" type="button" onClick={() => { setEditNewsId(null); setNewsForm(initialNews) }}>Cancel</button>}
                    </div>
                  </form>
                  <div className="admin-list">
                    {news.length === 0 ? <p className="admin-empty">No news updates yet.</p> : news.map((item) => (
                      <article className="admin-list__item" key={item.id}>
                        <div>
                          <strong>{item.title}</strong>
                          <p>{formatDate(item.date)} · {item.published === true || Number(item.published) === 1 ? 'Published' : 'Draft'}</p>
                        </div>
                        <div className="admin-actions">
                          <button className="btn btn--ghost" type="button" onClick={() => { setEditNewsId(item.id); setNewsForm({ title: item.title, description: item.description, date: String(item.date).slice(0, 10), image: item.image || '', published: item.published === true || Number(item.published) === 1 }) }}>Edit</button>
                          <button className="btn btn--ghost danger" type="button" disabled={busy} onClick={() => deleteRecord('news', item)}>Delete</button>
                        </div>
                      </article>
                    ))}
                  </div>
                </details>
              </section>
            )}

            {activeArea === 'account' && (
              <section className="admin-panel admin-account" aria-labelledby="account-heading">
                <h2 id="account-heading">Account</h2>
                <p className="admin-panel__intro">Signed in as a Samvidadeyam Trust administrator.</p>
                <dl>
                  <div><dt>Name</dt><dd>{admin?.name || 'Trustee'}</dd></div>
                  <div><dt>Username</dt><dd>{admin?.username || ''}</dd></div>
                </dl>
                <button className="btn btn--primary" type="button" disabled={busy} onClick={logout}>Log out securely</button>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default function Admin() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [admin, setAdmin] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sessionError, setSessionError] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/admin/session', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 401) return null
        const data = await responseData(response)
        if (!response.ok || !data.success) throw new Error(data.message || 'Unable to check your sign-in.')
        return data
      })
      .then((data) => {
        if (!active || !data) return
        setAdmin(data.admin)
        setIsAuthenticated(true)
      })
      .catch((error) => {
        if (active) setSessionError(error.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  if (loading) {
    return <div className="admin-shell"><div className="admin-loading" role="status">Checking your sign-in…</div></div>
  }

  if (!isAuthenticated) {
    return <AdminLogin initialError={sessionError} onLogin={(user) => { setAdmin(user); setIsAuthenticated(true) }} />
  }

  return <AdminDashboard admin={admin} onLogout={() => { setAdmin(null); setIsAuthenticated(false) }} />
}
