import React, { useState } from 'react'
import { NavLink } from 'react-router-dom'
import DetailModal from './DetailModal.jsx'

export default function ActivityCard({
  number,
  title,
  body,
  note,
  link,
  image,
  imageAlt = '',
  showCardImage = true,
  showDetailPrompt = true,
  galleryTarget,
  filled = true,
}) {
  const [expanded, setExpanded] = useState(false)
  const galleryAction = galleryTarget
    ? { label: 'View related photos', to: `/gallery#gallery-${galleryTarget}` }
    : null
  const displayImage = showCardImage && Boolean(image)

  return (
    <>
      <article className={`activity-card${displayImage ? ' activity-card--interactive' : ' activity-card--text-only'}`}>
        <button
          className="activity-card__trigger"
          type="button"
          aria-haspopup="dialog"
          onClick={() => setExpanded(true)}
        >
          {displayImage && <img className="activity-card__image" src={image} alt={imageAlt} loading="lazy" />}
          <span className="activity-card__number">{number}</span>
          <span className="activity-card__title">{title}</span>
          <span className="activity-card__description">{body}</span>
          {!filled && note && <span className="activity-card__note">{note}</span>}
          {showDetailPrompt && (
            <span className="activity-card__prompt">View details <span aria-hidden="true">→</span></span>
          )}
        </button>
        {link && <NavLink className="activity-card__link" to={link.to}>{link.label}</NavLink>}
      </article>
      {expanded && (
        <DetailModal
          title={title}
          image={image}
          imageAlt={imageAlt}
          action={galleryAction}
          onClose={() => setExpanded(false)}
        >
          <p>{body}</p>
          {!filled && note && <p className="activity-card__note">{note}</p>}
        </DetailModal>
      )}
    </>
  )
}
