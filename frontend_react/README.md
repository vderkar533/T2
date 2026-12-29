# Integrated Service Management (React)

Login UI for the Facility/Integrated Service Management system.

## Prereqs

- Node.js 18+ recommended
- Backend running on the configured complaint API URL.

## Setup

```bash
cd frontend_react
npm.cmd install
npm.cmd run build
npm.cmd start
```

The production server runs on the configured complaint frontend URL.
It serves the React `build` folder so PM2 can manage it directly.

The configured host and port come from `.env`:

```bash
HOST=0.0.0.0
PORT=85
```

For local React development with hot reload, use:

```bash
npm.cmd run dev
```

## Notes (Windows PowerShell)

If you see `npm.ps1 cannot be loaded because running scripts is disabled`, use `npm.cmd ...` as shown above (or change your PowerShell execution policy).

## Backend connection

Set `REACT_APP_API_BASE_URL` to the complaint backend URL when it differs from the current host.

To override (e.g., different host), create an env var:

```bash
set REACT_APP_API_BASE_URL=http://45.114.143.183:5003
```
