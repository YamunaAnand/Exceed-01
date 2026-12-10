# Exceed — Private Java Practice Platform

**Exceed** is a dark-mode, invite-only Java coding practice platform built with React, TypeScript, Express, Drizzle ORM (PostgreSQL), and the OnlineCompiler Judge0 execution API.

- **Role-based portals**: Separate views for **Students** (practice workspace, code editor, sample/hidden test runs, daily streak & leaderboard), **Teachers** (read-only student progress and code review), and **Admins** (single & batch Student/Teacher ID + PIN generation, credential CSV export, problem authoring, and admin ID management).
- **Private ID + PIN authentication**: No public sign-up—Administrators issue Member IDs (`STU-101`, `TCH-101`, etc.) and PINs.
- **Java code execution**: Runs `Main.java` against sample and hidden test suites using the OnlineCompiler Judge0 endpoint (`X-Auth-Token`).

---

## Prerequisites

Before running locally in VS Code, make sure you have:

1. **Node.js v20.19+ or v22+** (required for Vite 8 and JSON import attributes; check with `node -v`).
2. **PostgreSQL** installed locally (or a hosted PostgreSQL database such as Neon, Supabase, or Cloud SQL).
3. **OnlineCompiler Judge0 API key** (`JUDGE0_API_KEY`) for compiling and running Java submissions.

---

## Running Locally in VS Code

> **Important:** Do **not** open `index.html` with VS Code Live Server or click the VS Code Play/Code Runner button on individual `.ts` files. Always start the app from the terminal via **`npm run dev`** (which runs `server.ts`, serving both the backend API and the React frontend).

### 1. Clone and install dependencies

Open the project folder in VS Code, then open the integrated terminal (**Terminal → New Terminal**):

```bash
npm install
```

### 2. Configure environment variables (`.env`)

Copy `.env.example` to `.env` in the project root:

```bash
cp .env.example .env
```

Fill in `.env` with your local PostgreSQL and code-runner settings:

```env
PORT=3000

# Local or hosted PostgreSQL connection
SQL_HOST=localhost
SQL_USER=postgres
SQL_PASSWORD=your_postgres_password
SQL_DB_NAME=exceed

# Used by drizzle-kit when pushing the schema
SQL_ADMIN_USER=postgres
SQL_ADMIN_PASSWORD=your_postgres_password

# Java code execution (OnlineCompiler Judge0-compatible endpoint)
JUDGE0_API_URL=https://api.onlinecompiler.io/api/judge0
JUDGE0_API_KEY=your_onlinecompiler_api_key

# Optional: pre-configure Admin credentials (leave blank to claim Admin in UI on first launch)
ADMIN_MEMBER_ID=
ADMIN_PIN=
```

*(Make sure the database named in `SQL_DB_NAME` already exists in PostgreSQL before pushing the schema.)*

### 3. Push the database schema (first time only)

```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```

### 4. Start the application

```bash
npm run dev
```

Once you see `Exceed server listening on http://0.0.0.0:3000`, open **`http://localhost:3000`** in your browser.

To run a production build instead (requires Node.js 22+):

```bash
npm run build
npm start
```

---

## First-Time Sign-In Flow

1. On the landing page, select your role (**Student**, **Teacher**, or **Admin**).
2. **Admin setup**:
   - If `ADMIN_MEMBER_ID` and `ADMIN_PIN` are set in `.env`, sign in under **Admin** using those credentials.
   - If they are left blank, select **Admin** and complete the one-time initial Admin setup form directly in the browser.
3. **Create Student & Teacher IDs**:
   - Inside the Admin portal, generate individual or batch Student/Teacher IDs and PINs, then export credentials to CSV if needed.
   - Share the Member ID and PIN with Students and Teachers so they can sign in under their respective roles.

---

## Project Structure

- `server.ts` — Main Express server entry point (API routes, auth, Judge0 proxy, Vite middleware / static serving)
- `index.html` — HTML entry point
- `src/App.tsx` & `src/components/` — React UI (`LoginView`, `StudentView`, `TeacherView`, `AdminView`, `JavaCodeEditor`, `StreakLeaderboard`)
- `src/db/` — Drizzle ORM PostgreSQL connection (`index.ts`), schema (`schema.ts`), queries (`repository.ts`), and starter Java problems (`seedProblems.ts`)
- `src/server/` — Session/PIN auth (`auth.ts`) and OnlineCompiler Judge0 runner (`judge0.ts`)
- `src/utils/` — Pure helpers and `node:test` unit tests

---

## Troubleshooting

- **Database connection error on startup**: Verify PostgreSQL is running, the database exists, and `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, and `SQL_DB_NAME` are set in `.env`.
- **`tsx` or module syntax errors**: Ensure you ran `npm install`, are using Node.js 20.19+ / 22+, and started the app with `npm run dev` (not VS Code's Play button).
- **Port 3000 already in use**: Set `PORT=3001` in `.env` and open `http://localhost:3001`.
- **Service Error when running Java code**: Verify `JUDGE0_API_KEY` is valid and `JUDGE0_API_URL` is set to `https://api.onlinecompiler.io/api/judge0`.
- **Never commit `.env`**: `.gitignore` excludes `.env*` files so your passwords and API keys stay private when pushing or forking on GitHub.
