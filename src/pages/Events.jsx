import React, { useEffect, useMemo, useState } from 'react'
import { NavLink } from 'react-router-dom'
import DetailModal from '../components/DetailModal.jsx'

export default function Events() {
  const [contentEvents, setContentEvents] = useState([])
  const [contentError, setContentError] = useState('')
  const [eventsLoading, setEventsLoading] = useState(true)
  const [selectedStatus, setSelectedStatus] = useState('upcoming')
  const [selectedEvent, setSelectedEvent] = useState(null)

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
      .finally(() => {
        if (active) setEventsLoading(false)
      })
    return () => { active = false }
  }, [])

  const eventsByStatus = useMemo(() => {
    const grouped = { upcoming: [], completed: [] }
    contentEvents.forEach((event) => {
      const status = String(event.status || 'upcoming').toLowerCase()
      if (status === 'upcoming' || status === 'completed') grouped[status].push(event)
    })
    return grouped
  }, [contentEvents])
  const selectedEvents = eventsByStatus[selectedStatus]
  const selectedStatusLabel = selectedStatus === 'upcoming' ? 'Upcoming events' : 'Completed events'

  const formatEventDate = (date) => {
    if (!date) return ''
    return new Date(`${String(date).slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }
  const selectedEventMetadata = selectedEvent
    ? [formatEventDate(selectedEvent.date), selectedEvent.time, selectedEvent.location].filter(Boolean).join(' · ')
    : ''

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="eyebrow">Events</span>
          <h1 style={{ marginTop: '0.85rem' }}>Vedic gatherings and learning events</h1>
          <p>
            Browse upcoming and completed events hosted and supported by Samvidadeyam.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {contentError && <p className="form-message form-message--error" role="status">{contentError}</p>}
          <div className="grid grid--2 events-grid" aria-label="Event categories">
            {['upcoming', 'completed'].map((status) => {
              const label = status === 'upcoming' ? 'Upcoming Events' : 'Completed Events'
              const count = eventsByStatus[status].length
              return (
                <button
                  className="card event-category-card"
                  key={status}
                  type="button"
                  aria-pressed={selectedStatus === status}
                  onClick={() => setSelectedStatus(status)}
                >
                  <span className="event-category-card__title">{label}</span>
                  <span className="event-category-card__count">
                    {eventsLoading ? 'Loading…' : `${count} ${count === 1 ? 'event' : 'events'}`}
                  </span>
                </button>
              )
            })}
          </div>
          <section className="event-results" aria-live="polite" aria-labelledby="event-results-heading">
            <h2 id="event-results-heading" className="event-results__heading">{selectedStatusLabel}</h2>
            {eventsLoading ? (
              <p className="events-empty">Loading events…</p>
            ) : !contentError && selectedEvents.length === 0 ? (
              <p className="events-empty">No {selectedStatus} events have been published yet.</p>
            ) : !contentError ? (
              <div className="event-results__list">
                {selectedEvents.map((event) => {
                  const metadata = [
                    formatEventDate(event.date),
                    event.time,
                    event.location,
                  ].filter(Boolean).join(' · ')
                  return (
                    <button
                      className="event-entry"
                      key={event.id ?? `${event.title}-${event.date}`}
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => setSelectedEvent(event)}
                    >
                      <span className="event-entry__title" role="heading" aria-level="3">{event.title}</span>
                      {metadata && <span className="event-entry__meta">{metadata}</span>}
                      {event.description && <span className="event-entry__description">{event.description}</span>}
                    </button>
                  )
                })}
              </div>
            ) : null}
          </section>
          <div className="events-gallery-action">
            <NavLink to="/gallery" className="btn btn--outline">View gallery</NavLink>
          </div>
        </div>
      </section>
      {selectedEvent && (
        <DetailModal
          title={selectedEvent.title}
          image={selectedEvent.image}
          imageAlt={selectedEvent.image ? `${selectedEvent.title} event photo` : ''}
          imageClassName="detail-modal__image--event"
          onClose={() => setSelectedEvent(null)}
        >
          {selectedEventMetadata && <p className="event-detail__meta">{selectedEventMetadata}</p>}
          {selectedEvent.description && <p>{selectedEvent.description}</p>}
        </DetailModal>
      )}
    </>
  )
}
