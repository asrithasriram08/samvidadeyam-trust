import React, { useEffect, useMemo, useState } from 'react'
import { NavLink } from 'react-router-dom'
import ScrollReveal from '../components/ScrollReveal.jsx'
import DetailModal from '../components/DetailModal.jsx'
import { events } from '../data/siteContent.js'

export default function Events() {
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [contentEvents, setContentEvents] = useState([])
  const [contentError, setContentError] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/content', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Unable to check for new events.')))
      .then((content) => {
        if (!Array.isArray(content.events)) throw new Error('The events response was not valid.')
        if (active) setContentEvents(content.events)
      })
      .catch(() => {
        if (active) setContentError('Newly published events are temporarily unavailable.')
      })
    return () => { active = false }
  }, [])

  const visibleEvents = useMemo(() => {
    const merged = new Map(events.map((event) => [event.title.toLowerCase(), event]))
    contentEvents.forEach((event) => {
      const key = String(event.title || '').toLowerCase()
      if (!key) return
      const existing = merged.get(key)
      const date = event.date ? String(event.date).slice(0, 10) : ''
      const dateLabel = date
        ? new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
        : ''
      merged.set(key, {
        ...existing,
        ...event,
        title: event.title,
        body: [
          event.description,
          [dateLabel, event.time].filter(Boolean).join(' · '),
          event.location,
          event.status && event.status !== 'upcoming' ? event.status : '',
        ].filter(Boolean).join(' · '),
      })
    })
    return [...merged.values()]
  }, [contentEvents])

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="eyebrow">Events</span>
          <h1 style={{ marginTop: '0.85rem' }}>Upcoming gatherings and Vedic learning events</h1>
          <p>
            Samvidadeyam hosts and supports events that deepen understanding, strengthen community,
            and keep Vedic teaching alive in practice.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {contentError && <p className="form-message form-message--error" role="status">{contentError}</p>}
          <div className="grid grid--3 events-grid">
            {visibleEvents.map((event, index) => (
              <ScrollReveal key={event.title} delay={index * 70}>
                <article className="card card--plain event-card">
                  <button
                    className="event-card__trigger"
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setSelectedEvent(event)}
                  >
                    <span className="event-card__title">{event.title}</span>
                    <span className="event-card__body">{event.body}</span>
                  </button>
                </article>
              </ScrollReveal>
            ))}
          </div>
          <div className="events-gallery-action">
            <NavLink to="/gallery" className="btn btn--outline">View gallery</NavLink>
          </div>
        </div>
      </section>
      {selectedEvent && (
        <DetailModal
          title={selectedEvent.title}
          image={selectedEvent.image}
          imageAlt={selectedEvent.imageAlt}
          action={{
            label: 'View event gallery',
            to: `/gallery#gallery-${selectedEvent.galleryTarget}`,
          }}
          onClose={() => setSelectedEvent(null)}
        >
          <p>{selectedEvent.body}</p>
        </DetailModal>
      )}
    </>
  )
}
