# SamvidaDeyam Trust — Website

A modern, responsive website for SamvidaDeyam Trust — "Give with Understanding: A Vedic
Path to Conscious Giving." Built with React + Vite, sourced strictly from the Trust's
presentation (`Samvidadeyam-Trust.pptx`) and the existing public site
(https://samvidadeyam.in/).

This is a **local-first** project: it runs on `localhost` in VS Code and does not touch
the live public website. Nothing here is deployed anywhere automatically.

---

## 1. Install & run locally

You'll need [Node.js](https://nodejs.org) 18+ installed.

```bash
npm install
```

Run the local API and website in two terminals. The API launcher forces SQLite and an
isolated `data/cms-local` directory; it does not connect to the database configured in
`.env`.

**Terminal 1 — API and local database (PowerShell):**

```powershell
$env:ADMIN_USERNAME = 'admin'
$env:ADMIN_PASSWORD = 'choose-a-strong-local-password'
npm run dev:api
```

**Terminal 2 — website:**

```bash
npm run dev
```

Vite will start the website (usually **http://localhost:5173**) and print the URL in
your terminal. Open it in a browser. The page hot-reloads as you edit files. Sign in
to `/admin` using the local username and password you set in Terminal 1.
The Account area lets you change both credentials after signing in; the development
environment values seed the first local admin account and do not overwrite saved
account changes on later restarts.

If you forget the local admin password, run `npm run reset-local-admin` from the
repository. It resets the local SQLite admin in `data/cms-local`, prompts for a new
username and password without echoing the password, and leaves website content intact.

To build a production bundle (for later deployment — see §7):

```bash
npm run build     # outputs to /dist
npm run preview   # serve the production build locally, to sanity-check it
```

---

## 2. Project structure

```
/
├─ index.html                 Page shell, fonts, meta/SEO tags
├─ vite.config.js
├─ package.json
├─ public/
│  ├─ assets/
│  │  ├─ logo.png             Trust emblem, extracted from the PPT
│  │  └─ favicon.svg
│  ├─ robots.txt
│  └─ sitemap.xml
└─ src/
   ├─ main.jsx                Entry point
   ├─ App.jsx                 Routes + layout shell (Ticker, Navbar, Footer)
   ├─ data/
   │  └─ siteContent.js       ⭐ ALL editable Trust copy lives here
   ├─ components/              Reusable UI: Navbar, Ticker, Footer, Button-less
   │                           buttons (see styles), Card variants, Accordion,
   │                           Tabs, DonationCard, LineageThread (signature SVG),
   │                           WordCycle, ScrollReveal, SectionHeader
   ├─ pages/
   │  ├─ Home.jsx
   │  ├─ About.jsx             Essence, Core Belief, Vision, Knowledge Lineage
   │  ├─ Activities.jsx        Mission, Focus Areas (with filter), Approach
   │  ├─ Contribute.jsx        Ways to contribute, bank details, Get Involved
   │  └─ Contact.jsx           Contact details + message form (UI only)
   └─ styles/
      ├─ tokens.css            Design tokens: color, type scale, spacing
      ├─ base.css              Reset, global typography, layout utilities
      ├─ components.css        Component-level styles
      └─ layout.css            Hero / page-level layout styles
```

---

## 3. Editing content

**Almost everything text-based lives in one file: `src/data/siteContent.js`.**
Open it, find the section you want (each export matches a section of the site —
`hero`, `essence`, `coreBelief`, `vision`, `mission`, `activities`, `contributePage`,
`donation`, `contact`, etc.), edit the strings, and save. The dev server updates
instantly.

### Adding the Trust's mobile number

The source PPT and public website list "Email" and "Mobile" as fields under
**Connect with us**. The Trust's email is configured; to add the mobile number:

Open `src/data/siteContent.js`, find the `contact` export, and fill in:

```js
export const contact = {
  ...
  email: 'samvidadeyamtrust@gmail.com',
  mobile: '+91 90000 00000',    // <-- add the real number
  ...
};
```

The Contact page will automatically show them as clickable `mailto:` / `tel:` links
once filled in.

### Adding Cultural Preservation / Vedic Events detail

The PPT explicitly flags "Cultural Preservation" as needing further input from the
Trust, and lists "Vedic Events" with only a one-line description. Both are shown on
the Activities page with an honest "more detail coming soon" note rather than invented
copy. To fill them in, edit the corresponding items in the `activities.items` array in
`siteContent.js` and set `filled: true` once you've added real detail.

---

## 4. Changing images

- **Logo / emblem:** replace `public/assets/logo.png` with a new file of the same name
  (any reasonably square image works; it's rendered as a circle in the navbar, hero,
  and footer). No code changes needed.
- **Favicon:** edit or replace `public/assets/favicon.svg`.
- The hero and section "visuals" throughout the site are drawn with inline SVG
  (`LineageThread.jsx`, the circular motifs in `About.jsx`) rather than stock photos —
  per the brief's direction to avoid generic religious/NGO stock imagery. If you'd like
  to swap in an approved photograph later, add it to `public/assets/` and reference it
  with an `<img src="/assets/your-file.jpg" />` in the relevant page component.

---

## 5. Changing colours

All colours are CSS custom properties defined once, at the top of
`src/styles/tokens.css`:

```css
--ink: #10162B;        /* deep navy — dark sections, primary text */
--indigo: #1B2D5C;     /* primary brand blue */
--indigo-2: #2E4B8F;   /* mid blue — hover states */
--sky: #9FC0E3;        /* light accent blue */
--gold: #B4863A;       /* turmeric accent — used sparingly */
--rose: #C97C93;       /* lotus accent — rarest use */
--paper: #FBFCFE;      /* background */
```

Change a value here and it updates everywhere that variable is used — no need to hunt
through individual components.

---

## 6. Changing navigation

Edit the `nav` array near the top of `src/data/siteContent.js`:

```js
export const nav = [
  { label: 'Home', to: '/' },
  { label: 'About', to: '/about' },
  ...
];
```

To add a new page: create a new file in `src/pages/`, add a `<Route>` for it in
`src/App.jsx`, and add an entry to `nav`.

---

## 7. Contact form messages

The Contact form submits to the Express `/api/contact` endpoint. Messages are stored
directly in the trustee Admin under **Messages**. No email or SMTP configuration is
required.

The form requires a name, valid email, subject, and message. PostgreSQL deployments
must apply the inbox table migration with `npm run db:migrate`; local SQLite creates
it on startup.

---

## 8. Accessibility & responsiveness

- Mobile-first CSS; test at common breakpoints (375px, 768px, 1024px, 1440px+).
- Keyboard navigation and visible focus states are built in globally
  (`src/styles/base.css`).
- All animation (ticker scroll, scroll-reveal, word-cycle, accordion) respects
  `prefers-reduced-motion`.
- Sanskrit text uses "Noto Serif Devanagari" and is marked with `lang`-appropriate
  styling (`.sanskrit` class) for correct rendering of diacritics.

---

## 9. Render production deployment

The production site must run as one **Render Web Service**, not a Static Site. Express
serves both the Vite `dist/` build and the `/api` endpoints. The root `render.yaml`
records the service's build/start commands and health-check path:

- Build command: `npm ci && npm run build`
- Start command: `npm start`
- Health check: `/api/health`

Set `DATABASE_URL` to the intended PostgreSQL database and set `SESSION_SECRET` in
Render's environment settings. Render supplies `PORT` and `RENDER_EXTERNAL_URL`; the
server listens on `PORT` and includes its exact Render URL in the CORS allowlist.
`ALLOWED_ORIGINS` should contain any additional public/custom site origins, separated
by commas. Never place secret values in this repository.

Production startup checks the database connection and migration state but does not
apply migrations. Review the migration files and take a database backup before
explicitly running `npm run db:migrate` against the intended database. This applies
all pending migrations, including the legacy gallery seed/metadata migration and the
PostgreSQL session table migration. Do not run it until those database changes are
approved. Then provision the trustee account with `npm run provision-admin` using the
same intended `DATABASE_URL`; the script prompts for credentials and stores a bcrypt
hash.

Permanent photo uploads require `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
`CLOUDINARY_API_SECRET` in Render. Existing database gallery rows remain readable
without them, but new production uploads are explicitly disabled.

---

## 10. Content accuracy note

Every fact, activity, mission statement, and figure of speech on this site is sourced
from `Samvidadeyam-Trust.pptx` or https://samvidadeyam.in/. Nothing has been invented —
where a source was incomplete (Cultural Preservation detail, Contact email/mobile),
the site says so honestly rather than filling the gap with plausible-sounding text.
If you add new content later, please keep to this standard.
## Production database and security foundation

The application keeps SQLite as a local-development fallback, but production requires
`DATABASE_URL` pointing to PostgreSQL. Set a random `SESSION_SECRET` (at least 32
characters) and `ALLOWED_ORIGINS` before starting the production service. PostgreSQL
migrations are versioned under `server/migrations/` and can be applied with:

```bash
npm run db:migrate
```

Do not run that command against production until the database backup and deployment
change have been reviewed. To import the preserved SQLite database into a separate
PostgreSQL database, apply migrations first and then run:

```bash
npm run db:import-sqlite
```

The import command requires an explicit `DATABASE_URL`, reads `data/samvida.db` in
read-only mode, preserves bcrypt password hashes, and uses a transaction. Back up
both databases before importing. Rollback is performed by restoring the PostgreSQL
backup or dropping only the test database; never delete the SQLite source.

Production administrators must be created explicitly, without credentials in source
control. Run the provisioning command only with the intended production
`DATABASE_URL`:

```bash
npm run provision-admin
```

The command prompts for the username and password and stores a bcrypt hash. The
browser admin uses a PostgreSQL-backed session store when PostgreSQL is configured,
secure cookies behind Render's proxy, CSRF tokens, login rate limiting, Helmet
security headers, and an allowlisted CORS origin.

If you forget a published site's admin password, run `npm run provision-admin` from
a trusted shell with that site's production `DATABASE_URL`. Enter the existing
username to reset its password, or choose a new username if the old one is unknown.
This is an operator-only recovery path; there is no public password-reset endpoint.

Production photo uploads require permanent Cloudinary storage. Configure
`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in the
hosting environment before enabling uploads. The production upload API returns an
explicit unavailable error until these are configured; local uploads are stored only
in the local development data directory.

The public gallery renders gallery records returned by `/api/content`; it does not use
client-side bundled photos as a fallback. Migration `003_seed_legacy_gallery.sql`
seeds the existing legacy photographs into the gallery table only when that table is
empty. Trustee uploads are persisted in the database and use Cloudinary URLs in
production.
