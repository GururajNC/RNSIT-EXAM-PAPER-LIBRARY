# RNSIT Exam Paper Library

A web app where RNSIT students and staff share question papers, internal assessments and notes, and use AI to find repeated questions and generate worked solutions.

## Features

- **Shared library:** upload question papers, internal assessments (PDF) and notes (PDF, PPT, PPTX), up to 15 MB each.
- **Search and filter:** by type, department, semester, subject code, year, IA number, module, or your own uploads.
- **Duplicate check:** warns you if a matching paper is already in the library.
- **Solve a paper:** generates step-by-step answers, with diagrams, for every question in a paper.
- **Deep analysis:** compares two or more papers and groups duplicate and similar questions.
- **PDF reports:** save AI results as a PDF.
- **Accounts:** sign-up with an `@rnsit.ac.in` email and a one-time code, Google sign-in, and password reset by email.
- **Admin dashboard:** manage users and documents.
- **Dark mode**

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, Tailwind CSS (CDN), Mermaid, jsPDF |
| Backend | Node.js, Express 4, Mongoose 8, Multer |
| Database | MongoDB (uploaded files are stored in it too) |
| Auth | JWT in an HTTP-only cookie, bcrypt, Google Identity Services |
| AI | Google Gemini (`gemini-3.1-flash-lite` by default) |
| Email | Gmail (Nodemailer) or the Brevo API |

## Architecture

```mermaid
flowchart LR
    U([Student / Admin])

    subgraph FE["Frontend: React + Vite, port 5173"]
        UI["App and components"]
        SVC["Services (apiClient)"]
        UI --> SVC
    end

    subgraph BE["Backend: Express, port 5000"]
        AUTH["/api/auth<br/>/api/password-resets"]
        DOCS["/api/documents"]
        USERS["/api/users"]
        AI["/api/ai"]
    end

    DB[("MongoDB<br/>users, papers, files")]
    GEM["Google Gemini API"]
    MAIL["Gmail or Brevo"]
    GID["Google Identity"]

    U --> UI
    UI -. "Google sign-in" .-> GID
    SVC -- "REST + JWT cookie" --> BE
    AUTH --> DB
    AUTH -- "codes and reset links" --> MAIL
    AUTH -- "verify token" --> GID
    DOCS --> DB
    USERS --> DB
    AI -- "load papers" --> DB
    AI -- "papers + prompt" --> GEM
```

### How solving a paper works

```mermaid
sequenceDiagram
    actor S as Student
    participant F as React app
    participant B as Express API
    participant D as MongoDB
    participant G as Gemini

    S->>F: Choose a paper to solve
    F->>B: POST /api/ai/solve
    B->>D: Load the stored file
    D-->>B: File data
    B->>G: Upload file and send prompt
    G-->>B: Questions and answers
    B->>G: Delete the uploaded file
    B-->>F: JSON list of solutions
    F-->>S: Show answers, save as PDF
```

### How sign-up works

```mermaid
sequenceDiagram
    actor S as Student
    participant F as React app
    participant B as Express API
    participant D as MongoDB
    participant M as Email service

    S->>F: Name, RNSIT email, password
    F->>B: POST /api/auth/signup-init
    B->>D: Save pending user and code (10 min expiry)
    B->>M: Send the 6-digit code
    M-->>S: Email with the code
    S->>F: Enter the code
    F->>B: POST /api/auth/signup-complete
    B->>D: Create user, remove pending record
    B-->>F: Set JWT cookie, signed in
```

## Project structure

The app lives in `RNSIT EXAM PAPER LIBRARY(2025)/fixed_project final/fixed_project/`:

```text
fixed_project/
├── backend/
│   └── src/
│       ├── index.js        # Express entry point
│       ├── config/         # Environment settings, MongoDB connection
│       ├── middleware/     # Login checks, rate limits
│       ├── models/         # User, TempUser, Document, ResetRequest
│       ├── routes/         # auth, documents, users, ai, reset
│       └── utils/          # Email, Gemini and file helpers
├── components/             # Auth, DocumentList, UploadModal, AIAnalysis
├── frontend/
│   ├── App.jsx             # Main app and admin dashboard
│   ├── index.html
│   └── services/           # API clients
├── package.json            # Frontend dependencies and scripts
└── vite.config.js
```

## Getting started

### You will need

- Node.js 20 or later
- MongoDB, either local, in Docker or on [Atlas](https://www.mongodb.com/atlas)
- A [Gemini API key](https://aistudio.google.com/apikey)
- A Gmail account with an [App Password](https://myaccount.google.com/apppasswords), for sign-up codes and password resets

### 1. Clone and install

```bash
git clone https://github.com/GururajNC/RNSIT-EXAM-PAPER-LIBRARY.git
cd "RNSIT-EXAM-PAPER-LIBRARY/RNSIT EXAM PAPER LIBRARY(2025)/fixed_project final/fixed_project"

npm install
npm install --prefix backend
```

### 2. Set the environment variables

Copy the example files, then fill in your own values:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Both `.env` files are ignored by git. Never commit real keys or passwords.

**`backend/.env`**

| Variable | Purpose |
|---|---|
| `PORT` | API port, `5000` by default |
| `CLIENT_ORIGIN` | Frontend URL, `http://localhost:5173` by default |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Long random string used to sign logins |
| `ADMIN_EMAIL` | Admin login email |
| `ADMIN_PASSWORD` | Admin login password |
| `GEMINI_API_KEY` | Gemini API key |
| `GEMINI_MODEL` | Optional, Gemini model to use |
| `EMAIL_USER` | Gmail address that sends the emails |
| `EMAIL_PASS` | App Password for that Gmail account |
| `BREVO_API_KEY` | Optional, sends email through Brevo instead of Gmail |
| `EMAIL_FROM` | Sender address verified in Brevo |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID, same as the frontend one |

**`frontend/.env`**

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | API URL, `http://localhost:5000/api` by default |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client ID |

### 3. Start MongoDB

Skip this if you use Atlas or already have MongoDB running.

```bash
docker run -d --name rnsit-mongo -p 127.0.0.1:27017:27017 -v rnsit-mongo-data:/data/db mongo:7
```

### 4. Run the app

Use two terminals, both starting in `fixed_project/`:

```bash
# Terminal 1: backend
cd backend
npm run dev
```

```bash
# Terminal 2: frontend
npm run dev
```

Open <http://localhost:5173>.

> **On macOS:** AirPlay Receiver often uses port 5000. If the backend reports `EADDRINUSE`, set `PORT=5001` in `backend/.env` and `VITE_API_BASE_URL=http://localhost:5001/api` in `frontend/.env`.

## API overview

All routes start with `/api`. Document, AI and change-password routes need a login, and user routes need the admin login.

| Method | Route | Purpose |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/auth/signup-init` | Start sign-up and email a code |
| POST | `/auth/signup-complete` | Confirm the code and create the account |
| POST | `/auth/login` | Student or admin login |
| POST | `/auth/google` | Google sign-in |
| GET | `/auth/verify` | Get the current session |
| POST | `/auth/logout` | Log out |
| POST | `/auth/change-password` | Change password |
| POST | `/password-resets/request` | Email a reset link |
| POST | `/password-resets/confirm` | Set a new password |
| GET | `/documents` | List documents |
| POST | `/documents` | Upload a document |
| POST | `/documents/check-duplicate` | Check for an existing match |
| GET | `/documents/:id/file` | View or download a file |
| DELETE | `/documents/:id` | Delete a document (uploader or admin) |
| GET | `/users` | List users |
| DELETE | `/users/:id` | Delete a user |
| POST | `/ai/solve` | Solve one paper |
| POST | `/ai/deep-analyze` | Group repeated questions across papers |
| POST | `/ai/repeats` | Find repeated questions |
| POST | `/ai/solutions` | Answer a list of questions |

## Deployment

In production one service runs everything: Express serves the built React app and the API from the same address.

```mermaid
flowchart LR
    B([Browser]) -- HTTPS --> R["Render web service<br/>Express + built React app"]
    R --> A[("MongoDB Atlas")]
    R --> G["Gemini API"]
    R --> E["Brevo email API"]
```

`render.yaml` describes the service for [Render](https://render.com).

1. **Database:** create a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas), add a database user, and allow access from `0.0.0.0/0`, because Render's free plan has no fixed IP address. Copy the connection string and add the database name: `...mongodb.net/exam-library`.
2. **Email:** create a [Brevo](https://www.brevo.com) account, verify a sender address and create an API key. Render's free plan blocks the SMTP ports that Gmail needs.
3. **App:** in Render, choose **New > Blueprint**, select this repository and fill in the values it asks for. `JWT_SECRET` is generated for you.
4. **Google sign-in:** in Google Cloud Console, add your Render URL to the OAuth client's authorised JavaScript origins.

In production the app won't start if `MONGODB_URI`, `JWT_SECRET` or `ADMIN_PASSWORD` is missing.

On a custom domain, also set `CLIENT_ORIGIN` to the full address, because password reset links use it.

## Scripts

| Run from | Command | What it does |
|---|---|---|
| Repo root | `npm run build` | Install everything and build for production |
| Repo root | `npm start` | Start the production server |
| `fixed_project/` | `npm run dev` | Start the frontend dev server |
| `fixed_project/` | `npm run build` | Build the frontend into `dist/` |
| `fixed_project/` | `npm run preview` | Preview the production build |
| `fixed_project/backend/` | `npm run dev` | Start the API with auto-reload |
| `fixed_project/backend/` | `npm start` | Start the API |
