import React from 'react'
import { trustees } from '../data/siteContent.js'

export default function Trustees() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="eyebrow">About the Trust</span>
          <h1 style={{ marginTop: '0.85rem' }}>Trustees</h1>
          <p>
            Stewarding the mission with guidance and care.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="grid grid--3">
            {trustees.preview.map((trustee) => (
              <article className="card card--plain" key={trustee.name}>
                <img className="trustee-card__image" src={trustee.image} alt={trustee.name} />
                <h3>{trustee.name}</h3>
                <span className="eyebrow">{trustee.role}</span>
                <p className="trustee-card__bio">{trustee.bio}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
