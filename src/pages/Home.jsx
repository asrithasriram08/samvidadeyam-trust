import React, { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import SectionHeader from '../components/SectionHeader.jsx'
import ScrollReveal from '../components/ScrollReveal.jsx'
import MissionCard from '../components/MissionCard.jsx'
import ActivityCard from '../components/ActivityCard.jsx'
import { AccordionItem } from '../components/Accordion.jsx'
import BrandMark from '../components/BrandMark.jsx'
import DetailModal from '../components/DetailModal.jsx'
import { hero, coreBelief, essence, vision, mission, vedicChanting, activities, inAction, whyItMatters, media, trustees, impactThemes } from '../data/siteContent.js'

function HomeAnnouncement() {
  const [announcement, setAnnouncement] = useState(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/content', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Announcement request failed.')))
      .then((content) => {
        if (!active) return
        const current = Array.isArray(content.announcements) ? content.announcements[0] : null
        if (!current) return
        try {
          if (window.sessionStorage.getItem(`dismissed-announcement-${current.id}`) === '1') {
            setDismissed(true)
            return
          }
        } catch (error) {
          console.error('Unable to read announcement dismissal state:', error)
        }
        setAnnouncement(current)
      })
      .catch((error) => console.error('Unable to load public announcements:', error))
    return () => { active = false }
  }, [])

  if (!announcement || dismissed) return null

  const dismiss = () => {
    try {
      window.sessionStorage.setItem(`dismissed-announcement-${announcement.id}`, '1')
    } catch (error) {
      console.error('Unable to save announcement dismissal state:', error)
    }
    setDismissed(true)
  }

  return (
    <aside className="home-announcement" aria-label="Website announcement">
      {announcement.image && <img src={announcement.image} alt="" className="home-announcement__image" />}
      <div className="home-announcement__content">
        <strong>{announcement.title}</strong>
        <p>{announcement.message}</p>
        {announcement.buttonText && announcement.buttonLink && (
          <a href={announcement.buttonLink} className="home-announcement__link">
            {announcement.buttonText}
          </a>
        )}
      </div>
      <button className="home-announcement__close" type="button" onClick={dismiss} aria-label="Dismiss announcement">
        &times;
      </button>
    </aside>
  )
}

export default function Home() {
  const [selectedTrustee, setSelectedTrustee] = useState(null)

  return (
    <div className="home-page">
      <HomeAnnouncement />
      <section className="home-masthead" aria-label="Samvidadeyam Trust message">
        <div className="container home-masthead__inner">
          <div className="home-masthead__identity">
            <BrandMark size="lg" alt={`${hero.eyebrow} emblem`} />
            <div className="home-masthead__tagline">
              <p className="home-masthead__sanskrit sanskrit">
                संविदादेयम्
              </p>
              <p className="home-masthead__name">Samvidadeyam</p>
              <p className="home-masthead__motto">Give with understanding</p>
              <p className="home-masthead__description">
                “Samvidadeyam” is a phrase derived from the Taittiriya Upanishad, which is a part of the Vedas. It means to give with understanding, implying that the giver should be aware of the situation, the recipient, and the appropriateness of the act.
              </p>
            </div>
          </div>
          <div className="home-masthead__actions">
            <NavLink to={hero.ctaPrimary.to} className="btn btn--outline">{hero.ctaPrimary.label}</NavLink>
            <NavLink to={hero.ctaSecondary.to} className="btn btn--primary">{hero.ctaSecondary.label}</NavLink>
            <NavLink to={hero.ctaTertiary.to} className="btn btn--outline">{hero.ctaTertiary.label}</NavLink>
            <a href={media.youtubeUrl} className="btn btn--primary" target="_blank" rel="noopener noreferrer">
              Visit Youtube Channel
            </a>
          </div>
        </div>
      </section>

      {/* ---------------- Hero ---------------- */}
      <section className="hero">
        <div className="container hero__grid">
          <div>
            <span className="eyebrow hero__eyebrow">{hero.eyebrow}</span>
            <h1 className="hero__headline">{hero.headline}</h1>
            <p className="hero__subhead">{hero.subhead}</p>
            <div className="hero__body">
              <p>{hero.body.join(' ')}</p>
            </div>
          </div>

          <div className="hero__visual">
            <div className="hero__trustees">
              <h2>Our Trustees</h2>
              <div className="hero__trustee-grid">
                {trustees.preview.map((trustee) => (
                  <button
                    className="hero__trustee"
                    key={trustee.name}
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setSelectedTrustee(trustee)}
                  >
                    <img src={trustee.image} alt="" />
                    <div>
                      <h3>{trustee.name}</h3>
                      <p>{trustee.role}</p>
                    </div>
                  </button>
                ))}
              </div>
              <NavLink to="/trustees" className="btn btn--outline btn--sm">Meet the trustees</NavLink>
            </div>
          </div>

        </div>
      </section>

      {/* ---------------- Core belief ---------------- */}
      <section className="section section--tint">
        <div className="container">
          <ScrollReveal>
            <SectionHeader eyebrow={coreBelief.eyebrow} title={coreBelief.title} />
          </ScrollReveal>

          <div className="grid grid--2" style={{ alignItems: 'start' }}>
            <ScrollReveal>
              <div className="sanskrit-block">
                <p style={{ marginBottom: '0.75rem', color: 'var(--text-on-dark-soft)' }}>{coreBelief.intro}</p>
                <p className="sanskrit-block__verse sanskrit">{coreBelief.sanskrit}</p>
                <p className="sanskrit-block__translation">{coreBelief.translation}</p>
              </div>
            </ScrollReveal>

            <ScrollReveal delay={100}>
              <AccordionItem className="accordion-item--meaning" title="What does “Samvidadeyam” mean?" defaultOpen>
                <p>{coreBelief.reveal}</p>
              </AccordionItem>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* ---------------- Essence ---------------- */}
      <section className="section">
        <div className="container">
          <ScrollReveal>
            <SectionHeader eyebrow={essence.eyebrow} title={essence.title} />
          </ScrollReveal>
          <ScrollReveal delay={80}>
            <div className="grid grid--2" style={{ maxWidth: 920 }}>
              {essence.paragraphs.map((p, i) => (
                <p key={i} className="lede" style={{ maxWidth: 'none' }}>{p}</p>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* ---------------- Vision and sacred mission ---------------- */}
      <section className="section section--tint">
        <div className="container">
          <ScrollReveal>
            <SectionHeader title="OUR VISION AND SACRED MISSION" center className="section-header--single-line" />
          </ScrollReveal>
          <div className="vision-mission-layout">
            <ScrollReveal className="vision-mission-layout__vision">
              <p className="lede">{vision.body}</p>
              <ul className="list-plain" style={{ marginTop: '1.5rem' }}>
                {vision.pillars.map((p) => (
                  <li key={p.title}><strong>{p.title}</strong> — {p.note}</li>
                ))}
              </ul>
            </ScrollReveal>
            <div className="vision-mission-layout__mission">
              <div className="vision-mission-layout__cards">
                {mission.pillars.map((m, i) => (
                  <ScrollReveal key={m.title} delay={i * 80}>
                    <MissionCard title={m.title} body={m.body} />
                  </ScrollReveal>
                ))}
                <ScrollReveal delay={160}>
                  <div className="mission-card vedic-chanting">
                  <h3>{vedicChanting.title}</h3>
                  <p className="vedic-chanting__subtitle sanskrit">{vedicChanting.subtitle}</p>
                  {vedicChanting.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                  </div>
                </ScrollReveal>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Focus areas preview ---------------- */}
      <section className="section section--tint">
        <div className="container">
          <ScrollReveal>
            <SectionHeader eyebrow={activities.eyebrow} title={activities.title} />
          </ScrollReveal>
          <div className="grid grid--3">
            {activities.items.slice(0, 3).map((a, i) => (
              <ScrollReveal key={a.id} delay={i * 70}>
                <ActivityCard {...a} />
              </ScrollReveal>
            ))}
          </div>
          <ScrollReveal delay={200}>
            <div style={{ marginTop: '2.5rem', textAlign: 'center' }}>
              <NavLink to="/activities" className="btn btn--outline">See all activities</NavLink>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* ---------------- In Action / trust markers ---------------- */}
      <section className="section section--dark">
        <div className="container">
          <div className="split">
            <ScrollReveal>
              <span className="eyebrow">{inAction.eyebrow}</span>
              <h2 style={{ margin: '0.85rem 0 1.5rem' }}>{inAction.title}</h2>
              <ul className="list-plain">
                {inAction.beliefs.map((b, i) => (
                  <li key={i} style={{ color: 'var(--text-on-dark-soft)' }}>{b}</li>
                ))}
              </ul>
            </ScrollReveal>
            <ScrollReveal delay={100}>
              <div className="marker-row">
                {inAction.markers.map((m) => (
                  <div className="marker" key={m.title}>
                    <h4>{m.title}</h4>
                    <p>{m.body}</p>
                  </div>
                ))}
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* ---------------- Our impact ---------------- */}
      <section className="section section--sky">
        <div className="container">
          <ScrollReveal>
            <SectionHeader
              eyebrow="Our Impact"
              title="Sustaining a living tradition"
              body="The Trust’s stated focus areas centre on Vedic learning, student support and regular practice."
              center
            />
          </ScrollReveal>
          <div className="grid grid--3 impact-grid">
            {impactThemes.map((theme, index) => (
              <ScrollReveal key={theme.title} delay={index * 70}>
                <article className="impact-card">
                  <span className="impact-card__mark" aria-hidden="true">✦</span>
                  <h3>{theme.title}</h3>
                  <p>{theme.body}</p>
                </article>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Vedic wisdom ---------------- */}
      <section className="section">
        <div className="container">
          <ScrollReveal>
            <div className="wisdom-card">
              <span className="eyebrow">Vedic Wisdom of the Day</span>
              <p className="wisdom-card__source">{coreBelief.intro}</p>
              <p className="wisdom-card__verse sanskrit">{coreBelief.sanskrit}</p>
              <p className="wisdom-card__translation">{coreBelief.translation}</p>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* ---------------- Why it matters ---------------- */}
      <section className="section">
        <div className="container">
          <ScrollReveal>
            <SectionHeader eyebrow={whyItMatters.eyebrow} title={whyItMatters.title} body={whyItMatters.body} center className="section-header--single-line why-it-matters-header" />
          </ScrollReveal>
          <div className="grid grid--3">
            {whyItMatters.points.map((pt, i) => (
              <ScrollReveal key={pt} delay={i * 80}>
                <div className="card" style={{ textAlign: 'center' }}>
                  <p style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem', color: 'var(--ink)' }}>{pt}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Contribute CTA ---------------- */}
      <section className="section">
        <div className="container">
          <ScrollReveal>
            <div className="cta-banner">
              <div>
                <h3>Ready to give with understanding?</h3>
                <p>See every way to contribute, and the Trust's bank details for direct donation.</p>
              </div>
              <div className="cta-banner__actions">
                <NavLink to="/contribute" className="btn btn--gold">Go to Contribute</NavLink>
                <NavLink to="/contact" className="btn btn--ghost-dark">Contact us</NavLink>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* ---------------- YouTube ---------------- */}
      <section className="section section--tint">
        <div className="container">
          <ScrollReveal>
            <div className="media-panel">
              <div className="media-panel__content">
                <span className="eyebrow">{media.eyebrow}</span>
                <h3 style={{ color: 'var(--text-on-dark)', margin: '0.85rem 0 1rem' }}>{media.title}</h3>
                <p style={{ color: 'var(--text-on-dark-soft)', lineHeight: 1.65, marginBottom: '1.5rem' }}>{media.body}</p>
                <div className="media-panel__actions" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                  <a href={media.youtubeUrl} target="_blank" rel="noreferrer noopener" className="btn btn--gold">
                    Visit YouTube Channel
                  </a>
                  <a href={media.playlistsUrl} target="_blank" rel="noreferrer noopener" className="btn btn--ghost-dark">
                    Browse Playlists
                  </a>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {selectedTrustee && (
        <DetailModal
          title={selectedTrustee.name}
          image={selectedTrustee.image}
          imageAlt={selectedTrustee.name}
          imageClassName="detail-modal__image--trustee"
          action={{ label: 'Meet the trustees', to: '/trustees' }}
          onClose={() => setSelectedTrustee(null)}
        >
          <p className="detail-modal__role">{selectedTrustee.role}</p>
          <p>{selectedTrustee.bio}</p>
        </DetailModal>
      )}
    </div>
  )
}
