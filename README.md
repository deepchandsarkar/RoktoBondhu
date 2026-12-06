# RoktoBondhu: fresh start

A blood donor network. Donors register and keep their availability updated.
Seekers search donors, send a request to one donor, or post an open request that
every matching donor can accept.

**Stack:** React (Vite) + Node/Express + **MySQL**. Passwords are hashed (bcrypt), logins use JWT.

---

## 1. Before you start

| You need | Notes |
|---|---|
| Node.js 18 or newer | Check with `node -v` |
| MySQL | XAMPP is fine. Start **MySQL** (and Apache, for phpMyAdmin) in the XAMPP control panel |
| VS Code + a terminal | Git Bash, PowerShell or the VS Code terminal all work |

---

## 2. Step by step

### Step 1: Create the database

1. Open **http://localhost/phpmyadmin**
2. Click the **SQL** tab
3. Open `database/schema.sql`, copy everything, paste it, click **Go**

> **Warning:** the first line deletes your old `roktobondhu` database. That is intended for
> a fresh start. After it runs you should see 6 tables: `users`, `donor_profiles`,
> `blood_requests`, `events`, `event_registrations`, `password_resets`.
>
> **Want to keep your existing data?** Run `database/migration_admin_events.sql` instead.
> It adds the admin role, the blocked flag and the two event tables without deleting anything.

### Step 2: Start the backend

```bash
cd backend
copy .env.example .env        # Git Bash / Mac / Linux:  cp .env.example .env
```

Open `backend/.env` and check:

- `DB_USER=root` and `DB_PASSWORD=` (XAMPP's default is an empty password)
- `JWT_SECRET=` : replace with any long random text
- Leave the `EMAIL_*` lines empty for now (see "Password reset emails" below)

Then:

```bash
npm install
npm run dev
```

You should see `RoktoBondhu server running on port 5000`.

**Create the admin account** (once). Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (8+ characters) in
`backend/.env`, then in a second terminal:

```bash
cd backend
npm run create-admin
```

Admins use the normal login page (**http://localhost:5173/login**). An admin account is sent
straight to the admin panel; everyone else goes to the site. Run the command again any time to reset the password.
Open **http://localhost:5000/db-test**. It should say the database connected successfully.

### Step 3: Start the frontend (a second terminal)

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**.

### Step 4: Try the whole flow

1. **Register** a donor (choose "I want to donate"), e.g. blood group `B+`
2. Log out, then register a **seeker** ("I need blood") with a different email
3. As the seeker, open **Find Donors**, search, click **Request Blood** on the donor card
4. Fill the form, submit. Check **My Requests**: status is "Waiting for donor"
5. Log in as the donor, open the avatar menu → **Requests For Me** → **Accept**
6. Back as the seeker, **My Requests** now shows the donor's phone number

Also try: **Create Request** from the avatar menu without picking a donor. It becomes an
"Open" request, and any donor with the same blood group sees it under **Open requests**.

### Emergency requests (no login)

`/emergency` works without an account:

1. The seeker picks the blood group and enters name, phone, hospital and area.
2. They see **every available donor with that blood group, with phone numbers** (same district first) and can call straight away.
3. **Send request** goes to one donor; **Send to all** goes to every matching donor. Each button turns into a live status (waiting → accepted / declined).
4. The donor gets an email plus an on-site alert within 30 seconds, sees the request under *Requests For Me* with the seeker's phone, and can call, accept or decline.
5. Each request also has a status page (`/track/<code>`) that updates itself.

Limits per device (IP): 20 donor searches and 15 requests every 30 minutes, so the open page can't be used to harvest phone numbers or spam donors.

### Home page extras (for everyone)

- **Hospitals & blood banks nearby**: map + list from OpenStreetMap (Overpass API), around Dhaka by default, "Use my location" or search any area. Directions open in Google Maps. Needs internet in the browser; no API key.
- **Who can give to whom**: blood group compatibility picker, plus basic donor eligibility and the 999 emergency number.

### Admin panel

| Page | What the admin can do |
|---|---|
| Dashboard | User, donor, request and event totals; donors per blood group; newest users |
| Users | Search/filter, **block / unblock** (blocked users are logged out instantly and hidden from search), delete |
| Events | **Launch** events (free medical check-up, free blood group test, donation camp, awareness, other), edit, change status (upcoming / completed / cancelled), delete, see who registered |
| Blood requests | See every request, filter by status, delete spam |

Anyone logged in can register for an event from `/events/:id`; their list is under **My Events**.

### Look & feel

- `frontend/src/index.css` is the only stylesheet. Light and dark are the same token set
  (top of the file), so dark mode always matches light. Change `--primary` to re-brand.
- The theme toggle is remembered, follows the OS until you pick one, and syncs across open tabs.
- Pages are one strip in menu order (Home → Find Donors → Events → How It Works → About): moving forward
  slides the whole page left, going back slides it right, the navbar stays still
  (`RouteEffects.jsx` + View Transitions; plain slide-in on browsers without them).
- Every page uses the same header band (`components/PageHeader.jsx`) and a compact one-row footer.
  Content further down fades in as you scroll. Everything respects "reduce motion".
- Tab logo: `frontend/public/favicon.svg` (+ `.ico`, 32px PNG, Apple touch icon).

---

## 3. Folder map

```
RoktoBondhu/
├── database/
│   └── schema.sql                  all tables
├── backend/
│   ├── server.js                   starts the API
│   ├── .env.example                copy to .env
│   ├── config/db.js                MySQL connection (dates returned as plain text)
│   ├── middleware/authMiddleware.js  checks the login token
│   ├── utils/email.js              password reset email
│   └── routes/
│       ├── authRoutes.js           register, login, forgot/reset password
│       ├── donorRoutes.js          search donors, donor profile, availability
│       └── requestRoutes.js        create/list/cancel requests, donor accept/decline
└── frontend/
    ├── index.html
    └── src/
        ├── main.jsx, App.jsx       routes
        ├── api.js                  one helper for every backend call
        ├── index.css               the ONLY stylesheet (change --primary to re-color)
        ├── context/AuthContext.jsx logged-in user
        ├── components/             Navbar, ProtectedRoute, DatePicker
        └── pages/                  Home, About, HowItWorks, Login, Register,
                                    ForgotPassword, ResetPassword, FindDonors,
                                    DonorDetails, DonorProfile, CreateBloodRequest,
                                    MyRequests, DonorRequests
```

---

## 4. The API

| Method | URL | Who | What it does |
|---|---|---|---|
| POST | `/api/auth/register` | anyone | Create a donor or seeker account |
| POST | `/api/auth/login` | anyone | Log in, returns a token |
| GET | `/api/auth/me` | logged in | Current account |
| POST | `/api/auth/forgot-password` | anyone | Send a reset link |
| POST | `/api/auth/reset-password` | anyone | Set a new password with the link's token |
| GET | `/api/donors?blood_group=&location=` | anyone | Search donors (no phone/email/address) |
| GET | `/api/donors/:userId` | anyone | One donor's public details |
| GET / PUT | `/api/donors/profile` | donor | Read / edit own profile |
| PATCH | `/api/donors/profile/availability` | donor | Available / unavailable |
| POST | `/api/blood-requests` | logged in | Create a request (`donor_id` optional) |
| GET | `/api/blood-requests/mine` | logged in | Requests I created |
| PATCH | `/api/blood-requests/:id/cancel` | logged in | Cancel my open/pending request |
| GET | `/api/blood-requests/incoming` | donor | Requests sent to me |
| GET | `/api/blood-requests/open` | donor | Open requests matching my blood group |
| PATCH | `/api/blood-requests/:id/respond` | donor | `{ "action": "accept" \| "decline" }` |
| POST | `/api/blood-requests/emergency/donors` | anyone | Matching available donors with phones |
| POST | `/api/blood-requests/emergency` | anyone | Send to one donor (`donor_id`) or all |
| GET | `/api/blood-requests/track/:code` | anyone with the link | Emergency status |
| PATCH | `/api/blood-requests/track/:code/cancel` | anyone with the link | Close it |
| GET | `/api/blood-requests/emergency/alerts` | donor | New matching emergencies (polled) |
| GET | `/api/stats` | anyone | Home page numbers |
| GET | `/api/events?type=&when=upcoming\|past\|all` | anyone | List events |
| GET | `/api/events/:id` | anyone | One event |
| GET | `/api/events/mine` | logged in | Events I registered for |
| POST / DELETE | `/api/events/:id/register` | logged in | Register / cancel registration |
| POST | `/api/events` | admin | Launch an event |
| PUT / DELETE | `/api/events/:id` | admin | Edit / delete |
| PATCH | `/api/events/:id/status` | admin | `upcoming` / `completed` / `cancelled` |
| GET | `/api/events/:id/registrations` | admin | Who signed up |
| GET | `/api/admin/stats` | admin | Dashboard numbers |
| GET | `/api/admin/users?q=&role=&status=` | admin | List users |
| PATCH / DELETE | `/api/admin/users/:id` | admin | `{ "is_active": false }` blocks / delete |
| GET / DELETE | `/api/admin/requests[/:id]` | admin | List / delete requests |

**Privacy rules built in:** the public donor list never includes phone, email or address.
A donor's phone is shown to the seeker, and the seeker's contact number to the donor, only
after the donor accepts.

---

## 5. Common problems

| What you see | Fix |
|---|---|
| `Missing JWT_SECRET` | You skipped `copy .env.example .env`, or `JWT_SECRET` is empty |
| `Access denied for user 'root'` | `DB_PASSWORD` in `.env` doesn't match your MySQL password |
| `Unknown database 'roktobondhu'` | Step 1 wasn't run. Run `schema.sql` in phpMyAdmin |
| `/db-test` says connection failed | MySQL isn't started in XAMPP |
| `Cannot find module ...` or `Cannot find package ...` | Run `npm install` inside that folder |
| `EADDRINUSE: port 5000` | Another server is running. Close the old terminal, or change `PORT` in `.env` |
| Page shows "Failed to fetch" | The backend isn't running, or isn't on port 5000 (set `VITE_API_URL` in `frontend/.env`) |
| "Please log in first." everywhere | Log out and log in again (your token expired or the database was reset) |
| Changed `.env` but nothing changed | Restart the backend; `.env` is only read at startup |

---

## 6. Password reset emails

By default no email is sent. The reset link is **printed in the backend terminal**, so you can
test the whole flow. Copy it into the browser. Links work once and expire after 1 hour.

To send real emails, fill `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS` in
`backend/.env` (for Gmail, use an App Password, not your normal password) and restart.

---

## 7. Replacing your old project

1. Copy your old folder somewhere as a backup.
2. Use this `RoktoBondhu` folder as your new project folder.
3. The old `firebase.js`, `dataconnect` and `.agents` folders aren't needed (the project uses MySQL only).
4. All old test accounts and requests are gone. Register again.

## 8. What was tested

The backend was run against a real MySQL-compatible database: **48 checks passed**
(register, login, search, profile and date handling, availability, open and direct requests,
accept / decline / cancel, privacy rules, password reset). The frontend builds with no errors
and every page renders. The browser UI itself should still be clicked through once by you.
