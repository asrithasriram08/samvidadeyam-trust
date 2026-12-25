import React from 'react'

const foundingMembers = [
  'Anand Srikumar',
  'Arun Mahalingam',
  'Babu Ravi',
  'Balachandar Venkatraman',
  'Balaji Natarajan',
  'Deepak',
  'Kannan Gopalaswamy',
  'Lakshminarayanan',
  'Mahesh Wudali',
  'Radhakrishnan Viswanathan',
  'Ramakrishnan KR',
  'Ramakrishnan N',
  'Ramamoorthy Ganeshchandar',
  'Ramanarayanan',
  'Ramanathan J',
  'Ramaswamy K V',
  'Sreevatsadhara Sarma G A',
  'Sridhar Subramaniam',
  'Sriram Agoram',
  'Siva Subramanian VB',
  'Venkatraman Easwaran',
]

export default function FoundingMembers() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <span className="eyebrow">About the Trust</span>
          <h1 style={{ marginTop: '0.85rem' }}>Founding Members</h1>
          <p>A circle of people who helped shape the Trust from its beginning.</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <ol className="founding-members-list">
            {foundingMembers.map((member) => (
              <li key={member}>
                <span className="founding-members-list__number" aria-hidden="true" />
                <span>{member}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  )
}
