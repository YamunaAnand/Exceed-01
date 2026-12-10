# Exceed

Exceed is an ID-authenticated Java execution system built for isolated code evaluation, daily consistency tracking, and role-based access control.

## System Overview

Users log in using a dedicated member ID and PIN, keeping administrative controls separate from standard member sessions. Submitted Java code is sent to a configurable Judge0 execution endpoint for sandboxed compilation and runtime verification, while daily activity streaks and role-level progress metrics are stored in the backend.

## Architecture and Stack

The application runs on a single Express and TypeScript server (`server.ts`) that serves a React 19 and Vite frontend styled with Tailwind CSS. Data persistence and authentication are handled through PostgreSQL with Drizzle ORM alongside Firebase, with server-side Gemini API integration built in.

## Environment Setup

Create a `.env.local` file in the root directory and configure the required variables:

- `GEMINI_API_KEY`: Required for server-side Gemini API requests.
- `APP_URL`: Base URL of the deployed service for callbacks and internal links.
- `ADMIN_MEMBER_ID`: Optional initial admin ID. If left blank, admin access can be claimed on first launch.
- `ADMIN_PIN`: Optional initial admin PIN.
- `JUDGE0_API_URL`: Custom Judge0 endpoint URL. Defaults to `https://api.onlinecompiler.io/api/judge0`.
- `JUDGE0_API_KEY`: Authentication token passed via the `X-Auth-Token` header.

Client-side Firebase settings are configured in `firebase-applet-config.json`.

## Running Locally

Install dependencies and start the development server:

```bash
npm install
npm run dev
