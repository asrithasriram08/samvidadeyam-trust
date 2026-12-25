import React, { useEffect, useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { brand, nav } from '../data/siteContent.js'
import BrandMark from './BrandMark.jsx'

function CloseIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
    </svg>
  )
}
function MenuIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
    </svg>
  )
}

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!open) return undefined

    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    menuRef.current?.querySelector('button[aria-label="Close menu"]')?.focus()

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setClosing(true)
        return
      }

      if (event.key !== 'Tab') return
      const focusable = [...menuRef.current.querySelectorAll('a[href], button:not([disabled])')]
      if (event.shiftKey && document.activeElement === focusable[0]) {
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
  }, [open])

  const closeMenu = () => setClosing(true)
  const finishClosing = (event) => {
    if (event.target !== event.currentTarget || event.animationName !== 'mobile-out') return
    setOpen(false)
    setClosing(false)
  }

  const renderNavItem = (item, mobile = false) => {
    if (item.children) {
      if (mobile) {
        return (
          <div key={item.to} className="navbar__mobile-group">
            <NavLink to={item.to} onClick={closeMenu} end={item.to === '/'}>
              {item.label}
            </NavLink>
            {item.children.map((child) => (
              <NavLink key={child.to} to={child.to} onClick={closeMenu} className="navbar__mobile-subitem">
                {child.label}
              </NavLink>
            ))}
          </div>
        )
      }

      return (
        <div key={item.to} className="navbar__dropdown">
          <NavLink
            to={item.to}
            className={({ isActive }) => 'navbar__link' + (isActive ? ' navbar__link--active' : '')}
            end={item.to === '/'}
          >
            {item.label}
          </NavLink>
          <div className="navbar__dropdown-menu">
            {item.children.map((child) => (
              <NavLink key={child.to} to={child.to} onClick={() => setOpen(false)}>
                {child.label}
              </NavLink>
            ))}
          </div>
        </div>
      )
    }

    return (
      <NavLink
        key={item.to}
        to={item.to}
        className={({ isActive }) => 'navbar__link' + (isActive ? ' navbar__link--active' : '')}
        end={item.to === '/'}
        onClick={() => mobile && closeMenu()}
      >
        {item.label}
      </NavLink>
    )
  }

  return (
    <header className={`navbar${scrolled ? ' navbar--scrolled' : ''}`}>
      <div className="container navbar__row">
        <NavLink to="/" className="navbar__brand" onClick={() => open && closeMenu()}>
          <BrandMark size="sm" alt={`${brand.name} emblem`} />
          <span>{brand.name}</span>
        </NavLink>

        <nav className="navbar__links" aria-label="Primary">
          {nav.map((item) => renderNavItem(item))}
        </nav>

        <div className="navbar__actions">
          <NavLink to="/contribute" className="btn btn--primary btn--sm">Contribute</NavLink>
          <button
            className="navbar__hamburger"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="mobile-navigation"
            onClick={() => {
              if (open) {
                closeMenu()
              } else {
                setClosing(false)
                setOpen(true)
              }
            }}
          >
            {open ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>

      {open && (
        <div
          id="mobile-navigation"
          ref={menuRef}
          className={`navbar__mobile${closing ? ' navbar__mobile--closing' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          onAnimationEnd={finishClosing}
        >
          <div className="navbar__mobile-head">
            <div className="navbar__brand">
              <BrandMark size="sm" alt="" />
              <span>{brand.name}</span>
            </div>
            <button className="navbar__hamburger" aria-label="Close menu" onClick={closeMenu}>
              <CloseIcon />
            </button>
          </div>
          <div className="navbar__mobile-links">
            {nav.map((item) => renderNavItem(item, true))}
          </div>
          <div className="navbar__mobile-actions">
            <NavLink to="/contribute" className="btn btn--primary btn--block" onClick={closeMenu}>
              Contribute
            </NavLink>
          </div>
        </div>
      )}
    </header>
  )
}
