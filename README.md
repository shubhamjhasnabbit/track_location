# FamCircle

Family or friends join a private group and see each other's live location on a map.

    npm install
    npm run dev     # open the site on this computer
    npm test        # check the privacy rules on a local database

- `src/`: the website (React + Vite)
- `supabase/migrations/`: database tables and privacy rules, run in number order
- `tests/`: two made-up families, checking neither can see the other

Copy `.env.example` to `.env` for your Supabase settings. `.env` is never pushed.
