# RoktoBondhu 🩸

**RoktoBondhu** ("blood friend" in Bengali) is a blood donor network for Bangladesh. It connects people who urgently need blood with verified volunteer donors nearby — and in a real emergency, anyone can request blood **without creating an account**.

- 🌐 **Live site:** https://rokto-bondhu-gamma.vercel.app
- ⚙️ **API:** https://roktobondhu.onrender.com

## Features

### For blood seekers
- **Emergency request without an account** — fill in patient, blood group, hospital and phone; matching available donors are alerted instantly, and you get a private tracking link to follow responses.
- **Find donors** — search by blood group, district and city, with availability and last-donation info.
- **Direct requests** — send a request to a specific donor, or post an open request that every matching donor can accept.
- **Phone privacy** — a donor's phone number is revealed only after they accept your request (emergencies are the exception, so donors can call immediately).

### For donors
- Donor profile with blood group, district/city, availability toggle and last donation date.
- **Requests for me** — direct requests plus open requests matching your blood group, nearest first.
- **Emergency alerts** — the site pops up an alert when an emergency matches your blood group.

### Accounts & verification
- **Normal sign-up, verified by Google** — register with name, email, phone and password, then verify that email with the Google button (choose the same email in the Google popup). No verification emails are sent, so nothing can get lost in spam.
- **Sign in with Google** — one click for existing accounts; new Google users add phone (and blood group/area for donors) once.
- Passwords are hashed with bcrypt; sessions use JWT. Login and sign-up are rate-limited.
- Note: because verification is done by Google, the sign-up email must be a Google account email.

### Events & admin
- Public events page (donation camps, blood grouping, health check-ups) with registration.
- Admin panel: dashboard stats, user management (block/unblock), event management, and request oversight. Admins log in on the normal login page and land in the panel automatically.
- Dark/light theme, fully responsive, installable icons/favicon set.

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | React 18 + Vite, React Router, Leaflet (maps) |
| Backend | Node.js + Express, JWT auth, bcrypt, Helmet, rate limiting |
| Database | MySQL-compatible (TiDB Cloud in production, XAMPP/MySQL locally) |
| Sign-in | Google Identity Services + `google-auth-library` (server-side token verification) |
| Hosting | Vercel (frontend) · Render (backend) · TiDB Cloud (database) |

## Project structure

```
RoktoBondhu/
├── frontend/            React + Vite app
│   ├── public/          favicons, gallery images
│   └── src/
│       ├── components/  Navbar, GoogleButton, DatePicker, maps, …
│       ├── context/     Auth, Theme, Toast
│       └── pages/       Home, FindDonors, Emergency, Events, admin/, …
├── backend/             Express API
│   ├── config/          db.js (pool), migrate.js (auto DB updates)
│   ├── middleware/      authMiddleware.js
│   ├── routes/          auth, donors, blood-requests, events, admin
│   └── scripts/         setupDb.js, createAdmin.js
└── database/
    └── schema.sql       complete fresh database
```

## Running locally

You need Node.js 18+ and MySQL (XAMPP works).

**1. Database** — run `database/schema.sql` in phpMyAdmin, or:

```bash
cd backend
npm install
npm run setup-db
```

**2. Backend**

```bash
cd backend
cp .env.example .env   # then fill in your values (see below)
npm run dev            # http://localhost:5000
```

**3. Frontend**

```bash
cd frontend
npm install
cp .env.example .env   # set VITE_GOOGLE_CLIENT_ID
npm run dev            # http://localhost:5173
```

**4. First admin** (optional)

```bash
cd backend
npm run create-admin   # uses ADMIN_* values from backend/.env
```

The backend also runs `config/migrate.js` on every start: it adds any missing columns/tables to an older database automatically and never deletes data.

## Environment variables

### Backend (`backend/.env`)

| Variable | What it is |
| --- | --- |
| `PORT` | API port (default `5000`) |
| `CLIENT_URL` | Frontend origin(s) allowed by CORS, comma-separated |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL/TiDB connection |
| `JWT_SECRET` | Long random secret for signing login tokens |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID (see below) |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First admin, used by `npm run create-admin` |

### Frontend (`frontend/.env`)

| Variable | What it is |
| --- | --- |
| `VITE_API_URL` | Backend address (default `http://localhost:5000`) |
| `VITE_GOOGLE_CLIENT_ID` | Same Google client ID as the backend |

> Vite variables are baked in at build time — after changing one on Vercel, redeploy the frontend.

## Google sign-in setup

1. In [Google Cloud Console](https://console.cloud.google.com), create a project and open **Google Auth platform**.
2. Configure the consent screen, choose **External** audience, and **Publish** the app (in Testing mode only listed test users can sign in).
3. Create an **OAuth client ID → Web application**.
4. Add authorized JavaScript origins: `http://localhost:5173` and your deployed site origin. Redirect URIs stay empty.
5. Put the client ID in `GOOGLE_CLIENT_ID` (backend) and `VITE_GOOGLE_CLIENT_ID` (frontend). No client secret is needed.

## API overview

| Route | Purpose |
| --- | --- |
| `POST /api/auth/register` | Normal sign-up (account starts unverified) |
| `POST /api/auth/login` | Email + password login (verified accounts only) |
| `POST /api/auth/google` | Google sign-in / sign-up / email verification |
| `GET /api/auth/me` | Current account |
| `GET /api/donors` | Search verified, available donors |
| `POST /api/blood-requests` | Create a request (direct or open) |
| `POST /api/blood-requests/emergency` | Guest emergency request (no account) |
| `GET /api/blood-requests/track/:code` | Guest request tracking |
| `GET /api/events` | Upcoming events |
| `GET /api/stats` | Public home-page numbers |
| `/api/admin/*` | Admin-only management |

## Deployment

- **Frontend → Vercel:** root directory `frontend`, build `npm run build`, output `dist`. Set `VITE_API_URL` and `VITE_GOOGLE_CLIENT_ID`.
- **Backend → Render:** root directory `backend`, start `npm start`. Set all backend variables, with `CLIENT_URL` pointing at the Vercel site.
- **Database → TiDB Cloud** (or any MySQL-compatible host): create the database, run `database/schema.sql` once, and point the `DB_*` variables at it.

## Privacy & safety notes

- Donor phone numbers are hidden until a request is accepted; emergency requests show the seeker's number to matching donors so they can call at once.
- Blocked or unverified accounts never appear in donor search.
- The guest emergency form is rate-limited per IP to prevent abuse.
- There is deliberately **no email-sending service**: verification is done by Google, and alerts happen on-site. That means there is no password-reset email — users who forget their password can sign in with Google instead.

## License

Personal/educational project. Built to help people find blood donors faster in Bangladesh. 🇧🇩
