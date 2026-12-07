# Language of Computation — Week 6 Assignment (Frontend)

The React + Vite frontend for a small library with **books**, **members** and **loans**.
It talks to the FastAPI backend:
<https://github.com/MForte-AI/language-of-computation-week6-assignment-backend>

## Run it

1. Run the backend from its README, in a **sister folder** of this repository
   (never inside it). It serves the API on `http://127.0.0.1:8000`, described at
   `http://127.0.0.1:8000/openapi.json`.
2. In this folder:
   ```bash
   npm install
   npm run dev
   ```
3. Open <http://localhost:5173>.

If the backend runs on another port, create `.env.local` with
`VITE_API_URL=http://127.0.0.1:<port>` and restart `npm run dev`.

## How the code is split

- `src/api.js`: one `api(path, options)` helper that calls the backend and turns
  `{"detail": ...}` errors into readable messages.
- `src/pages/Books.jsx`, `src/pages/Members.jsx`, `src/pages/Loans.jsx`: one page
  each. Each teammate builds one page on their own branch, then merges into `main`.
