import React, { useEffect, useMemo, useState } from 'react'
import { gallery } from '../data/siteContent.js'

function galleryTargetId(title) {
  return `gallery-${title.toLowerCase().replace(/\s+/g, '-')}`
}

function getBundledGalleryPhotos() {
  return gallery.items.flatMap((album) =>
    album.images.map((image) => ({
      id: `bundled-${image}`,
      title: '',
      caption: '',
      album: album.title,
      image,
      event_date: null,
    })),
  )
}

function mergeGalleryPhotos(serverPhotos) {
  const photosByImage = new Map(getBundledGalleryPhotos().map((photo) => [photo.image, photo]))
  serverPhotos.forEach((photo) => {
    if (photo?.image) photosByImage.set(photo.image, photo)
  })
  return [...photosByImage.values()]
}

function formatPhotoDate(value) {
  if (!value) return ''
  const datePart = String(value).slice(0, 10)
  const date = new Date(`${datePart}T12:00:00`)
  return Number.isNaN(date.getTime())
    ? datePart
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
}

function groupGalleryPhotos(photos) {
  const groups = new Map()
  const albumNotes = new Map(gallery.items.map((item) => [item.title.toLowerCase(), item.note]))
  photos.forEach((photo) => {
    const album = String(photo.album || 'General').trim()
    const key = album.toLowerCase()
    if (!groups.has(key)) {
      groups.set(key, {
        title: album,
        note: String(photo.caption || '').trim() || albumNotes.get(key) || '',
        image: photo.image,
        main: photo.image,
        images: [],
      })
    }
    const group = groups.get(key)
    if (!group.note && photo.caption) group.note = String(photo.caption).trim()
    group.images.push(photo)
  })

  return [...groups.values()]
}

function CameraScene({ items, onSelect }) {
  const uploadedItems = items.slice(0, 4)

  const handleFanClick = (event) => {
    if (!window.matchMedia('(max-width: 620px)').matches) return

    event.preventDefault()
    const strips = [...event.currentTarget.querySelectorAll('.photo-strip')]
    const strip = strips.find((candidate) => {
      const bounds = candidate.getBoundingClientRect()
      return event.clientX >= bounds.left && event.clientX <= bounds.right &&
        event.clientY >= bounds.top && event.clientY <= bounds.bottom
    })
    if (strip) onSelect(strip.dataset.title)
  }

  return (
    <div className="camera-scene" onClick={handleFanClick}>
      <div className="photo-fan">
        {uploadedItems.map((item) => (
          <a
            href={`#${galleryTargetId(item.title)}`}
            className="photo-strip"
            key={item.title}
            data-title={item.title}
            onClick={(event) => {
              event.preventDefault()
              if (!window.matchMedia('(max-width: 620px)').matches) onSelect(item.title)
            }}
          >
            <img src={item.main || item.images[0]} alt={item.title} />
            <span className="strip-label">{item.title}</span>
          </a>
        ))}
      </div>
      <div className="camera-body" aria-hidden="true">
        <svg viewBox="0 0 260 160" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="20" y="28" width="220" height="118" rx="14" fill="#4B3025" />
          <rect x="36" y="14" width="68" height="24" rx="7" fill="#4B3025" />
          <circle cx="128" cy="92" r="44" fill="#1a1410" />
          <circle cx="128" cy="92" r="36" fill="#222" />
          <circle cx="128" cy="92" r="28" fill="#111" />
          <circle cx="128" cy="92" r="18" fill="#1a1410" />
          <circle cx="120" cy="84" r="5" fill="var(--sky)" opacity=".55" />
          <circle cx="133" cy="99" r="2" fill="var(--sky)" opacity=".35" />
          <circle cx="192" cy="46" r="9" fill="var(--rose)" />
          <circle cx="192" cy="46" r="6" fill="var(--gold)" />
          <circle cx="60" cy="46" r="12" fill="#333" />
          <circle cx="60" cy="46" r="8" fill="#444" />
          <rect x="46" y="18" width="28" height="10" rx="3" fill="#555" />
          <rect x="148" y="18" width="36" height="16" rx="3" fill="#333" />
          <rect x="36" y="48" width="34" height="6" rx="2" fill="var(--sky)" opacity=".2" />
          <rect x="36" y="58" width="22" height="4" rx="2" fill="var(--sky)" opacity=".12" />
          <ellipse cx="54" cy="152" rx="42" ry="22" fill="var(--gold-soft)" />
          <rect x="14" y="138" width="80" height="28" rx="12" fill="var(--gold-soft)" />
          <ellipse cx="28" cy="128" rx="12" ry="8" fill="var(--gold-soft)" transform="rotate(-20 28 128)" />
          <ellipse cx="206" cy="152" rx="42" ry="22" fill="var(--gold-soft)" />
          <rect x="166" y="138" width="80" height="28" rx="12" fill="var(--gold-soft)" />
          <ellipse cx="232" cy="128" rx="12" ry="8" fill="var(--gold-soft)" transform="rotate(20 232 128)" />
          <path d="M30 146 Q40 140 54 143 Q68 140 78 146M182 146 Q196 140 210 143 Q224 140 234 146" stroke="var(--gold)" strokeOpacity=".4" strokeWidth="1.5" />
        </svg>
      </div>
      <div className="photo-hit-layer" aria-hidden="true">
        {uploadedItems.map((item) => (
          <button
            className="photo-hit-strip"
            type="button"
            key={item.title}
            aria-label={`Open ${item.title}`}
            onClick={(event) => {
              event.stopPropagation()
              onSelect(item.title)
            }}
          />
        ))}
      </div>
    </div>
  )
}

export default function Gallery() {
  const [selectedGalleryItem, setSelectedGalleryItem] = useState(null)
  const [selectedImage, setSelectedImage] = useState(null)
  const [highlightedGalleryTitle, setHighlightedGalleryTitle] = useState(null)
  const [serverPhotos, setServerPhotos] = useState([])
  const [galleryLoading, setGalleryLoading] = useState(true)
  const [galleryError, setGalleryError] = useState('')
  const galleryItems = useMemo(() => groupGalleryPhotos(mergeGalleryPhotos(serverPhotos)), [serverPhotos])
  const selectedPhoto = selectedImage?.photo
  const selectedPhotoTitle = String(selectedPhoto?.title || '').trim()
  const selectedPhotoCaption = String(selectedPhoto?.caption || '').trim()
  const selectedPhotoEventDate = selectedPhoto?.event_date

  useEffect(() => {
    let active = true
    fetch('/api/content', { cache: 'no-store' })
      .then(async (response) => {
        const contentType = response.headers.get('content-type') || ''
        if (!contentType.toLowerCase().includes('application/json')) {
          throw new Error('The gallery API returned a web page instead of JSON. Check that Render is running the Express web service.')
        }
        const content = await response.json()
        if (!response.ok) throw new Error(content.message || 'Unable to load new gallery photos.')
        return content
      })
      .then((content) => {
        if (!Array.isArray(content.gallery)) throw new Error('The gallery response was not valid.')
        if (active) setServerPhotos(content.gallery)
      })
      .catch((error) => {
        console.error('Gallery load failed:', error)
        if (active) setGalleryError(error.message || 'The gallery could not be loaded. Please refresh the page to try again.')
      })
      .finally(() => {
        if (active) setGalleryLoading(false)
      })
    return () => { active = false }
  }, [])

  const selectGalleryItem = (title) => {
    const target = document.getElementById(galleryTargetId(title))
    if (!target) return

    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setHighlightedGalleryTitle(title)
    const highlightDuration = title === 'Vedic chant events' ? 3000 : 1800
    window.setTimeout(() => setHighlightedGalleryTitle(null), highlightDuration)
  }

  const navigatePhoto = (direction) => {
    const photos = selectedGalleryItem?.images || []
    if (!photos.length) return

    setSelectedImage((current) => {
      if (!current) return current
      const index = (current.index + direction + photos.length) % photos.length
      return { photo: photos[index], index }
    })
  }

  useEffect(() => {
    if (!selectedGalleryItem) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (selectedImage) {
          setSelectedImage(null)
        } else {
          setSelectedGalleryItem(null)
        }
        return
      }
      if (!selectedImage || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return

      event.preventDefault()
      const photos = selectedGalleryItem.images
      const direction = event.key === 'ArrowLeft' ? -1 : 1
      setSelectedImage((current) => {
        if (!current) return current
        const index = (current.index + direction + photos.length) % photos.length
        return { photo: photos[index], index }
      })
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [selectedGalleryItem, selectedImage])

  return (
    <>
      <section className="page-hero gallery-hero">
        <div className="container">
          <span className="eyebrow">{gallery.eyebrow}</span>
          <h1 style={{ marginTop: '0.85rem' }}>{gallery.title}</h1>
          <p>{gallery.body}</p>
          <CameraScene items={galleryItems} onSelect={selectGalleryItem} />
        </div>
      </section>

      <section className="section">
        <div className="container">
          {galleryLoading && <p role="status">Loading gallery photos…</p>}
          {galleryError && <p className="form-message form-message--error" role="status">{galleryError}</p>}
          <div className="gallery-grid" id="gallery-destinations">
            {galleryItems.map((item) => (
              <div
                className={`gallery-destination${highlightedGalleryTitle === item.title ? ' is-highlighted' : ''}`}
                id={galleryTargetId(item.title)}
                key={item.title}
              >
                <button
                  className="gallery-card gallery-card--text"
                  type="button"
                  aria-haspopup={item.images?.length > 0 ? 'dialog' : undefined}
                  onClick={() => item.images?.length > 0 && setSelectedGalleryItem(item)}
                >
                  <h2>{item.title}</h2>
                  {item.note && <p>{item.note}</p>}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
      {selectedGalleryItem && (
        <div
          className="gallery-modal"
          role="presentation"
          onClick={() => setSelectedGalleryItem(null)}
        >
          <div
            className="gallery-modal__content"
            role="dialog"
            aria-modal="true"
            aria-labelledby="gallery-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="gallery-modal__header">
              <h2 id="gallery-modal-title">{selectedGalleryItem.title}</h2>
              <button
                className="gallery-modal__close"
                type="button"
                aria-label="Close gallery"
                onClick={() => setSelectedGalleryItem(null)}
              >
                &times;
              </button>
            </div>
            <div className="gallery-photo-grid">
              {selectedGalleryItem.images.map((photo, index) => (
                <button
                  key={`${photo.id || photo.image}-${index}`}
                  className="gallery-photo-button"
                  type="button"
                  aria-label={`View ${photo.title || selectedGalleryItem.title} photo ${index + 1}`}
                  onClick={() => setSelectedImage({ photo, index })}
                >
                  <img
                    src={photo.image}
                    alt={photo.title || `${selectedGalleryItem.title} ${index + 1}`}
                    loading="lazy"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {selectedImage && selectedGalleryItem && (
        <div className="gallery-lightbox" onClick={() => setSelectedImage(null)}>
          <div
            className="gallery-lightbox__content"
            role="dialog"
            aria-modal="true"
            aria-label={selectedPhotoTitle || `${selectedGalleryItem.title} photo ${selectedImage.index + 1}`}
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="gallery-modal__close gallery-lightbox__close"
              type="button"
              aria-label="Close photo"
              onClick={() => setSelectedImage(null)}
            >
              &times;
            </button>
            <figure className="gallery-lightbox__figure">
              <img
                src={selectedPhoto.image}
                alt={selectedPhotoTitle || `${selectedGalleryItem.title} ${selectedImage.index + 1}`}
              />
              {(selectedPhotoTitle || selectedPhotoCaption || selectedPhotoEventDate) && (
                <figcaption className="gallery-lightbox__caption">
                  {selectedPhotoTitle && <h2>{selectedPhotoTitle}</h2>}
                  {selectedPhotoCaption && <p>{selectedPhotoCaption}</p>}
                  {selectedPhotoEventDate && (
                    <p><strong>Event date:</strong> {formatPhotoDate(selectedPhotoEventDate)}</p>
                  )}
                </figcaption>
              )}
            </figure>
            {selectedGalleryItem.images.length > 1 && (
              <>
                <button
                  className="gallery-lightbox__nav gallery-lightbox__nav--previous"
                  type="button"
                  aria-label="Previous photo"
                  onClick={() => navigatePhoto(-1)}
                >
                  ‹
                </button>
                <button
                  className="gallery-lightbox__nav gallery-lightbox__nav--next"
                  type="button"
                  aria-label="Next photo"
                  onClick={() => navigatePhoto(1)}
                >
                  ›
                </button>
              </>
            )}
          </div>
        </div>
      )}
      <div className="gallery-manifesto" aria-label="A message about conscious giving">
        <div className="gallery-manifesto__track">श्रद्धया देयम् · संविदा देयम् · Give with understanding · श्रद्धया देयम् · संविदा देयम् · Give with understanding · श्रद्धया देयम् · संविदा देयम् · Give with understanding · श्रद्धया देयम् · संविदा देयम् · Give with understanding · श्रद्धया देयम् · संविदा देयम् · Give with understanding · श्रद्धया देयम् · संविदा देयम् · Give with understanding · श्रद्धया देयम् · संविदा देयम् · Give with understanding · श्रद्धया देयम् · संविदा देयम् · Give with understanding · श्रद्धया देयम् · संविदा देयम् · Give with understanding · श्रद्धया देयम् · संविदा देयम् · Give with understanding ·</div>
      </div>
    </>
  )
}
