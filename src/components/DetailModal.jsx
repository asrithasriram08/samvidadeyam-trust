import React, { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { NavLink } from 'react-router-dom'

export default function DetailModal({ title, image, imageAlt = '', imageClassName = '', action, onClose, children }) {
  const dialogRef = useRef(null)
  const closeRef = useRef(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onCloseRef.current()
        return
      }

      if (event.key !== 'Tab') return
      const focusable = [...dialogRef.current.querySelectorAll(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )].filter((element) => element.getClientRects().length > 0)

      if (!focusable.length) {
        event.preventDefault()
        dialogRef.current.focus()
      } else if (event.shiftKey && document.activeElement === focusable[0]) {
        event.preventDefault()
        focusable[focusable.length - 1].focus()
      } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
        event.preventDefault()
        focusable[0].focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      if (previousFocus?.isConnected && typeof previousFocus.focus === 'function') {
        previousFocus.focus()
      }
    }
  }, [])

  return createPortal(
    <div
      className="detail-modal"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="detail-modal__content"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-modal-title"
        tabIndex="-1"
        ref={dialogRef}
      >
        <div className="detail-modal__header">
          <h2 id="detail-modal-title">{title}</h2>
          <button
            ref={closeRef}
            className="detail-modal__close"
            type="button"
            aria-label="Close details"
            onClick={onClose}
          >
            &times;
          </button>
        </div>
        {image && (
          <img
            className={imageClassName ? `detail-modal__image ${imageClassName}` : 'detail-modal__image'}
            src={image}
            alt={imageAlt}
          />
        )}
        <div className="detail-modal__body">{children}</div>
        {action && (
          <NavLink className="btn btn--primary detail-modal__action" to={action.to} onClick={onClose}>
            {action.label}
          </NavLink>
        )}
      </section>
    </div>,
    document.body
  )
}
