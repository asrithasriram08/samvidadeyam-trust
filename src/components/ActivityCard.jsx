import React from 'react'
import { NavLink } from 'react-router-dom'

export default function ActivityCard({
  number,
  title,
  body,
  note,
  link,
  filled = true,
}) {
  return (
    <article className="activity-card">
      <div className="activity-card__content">
        <span className="activity-card__number">{number}</span>
        <h3 className="activity-card__title">{title}</h3>
        <p className="activity-card__description">{body}</p>
        {!filled && note && <p className="activity-card__note">{note}</p>}
      </div>
      {link && <NavLink className="activity-card__link" to={link.to}>{link.label}</NavLink>}
    </article>
  )
}
