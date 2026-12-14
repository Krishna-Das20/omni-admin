# Omni admin

The web panel for the Omni app: announcements (push, Buzz or both), featured events, sponsor posters
(images or GIFs), societies and who may post for them. It is a static site. Everything it shows or
does goes through the `/admin` API of the Omni backend, which decides who may do what; the panel
only hides what a person couldn't use.

| | Omni admin | Society admin |
|---|---|---|
| Announcements | To everyone, some branches, years or sections, or a society | To their own society's followers |
| Pushes | No limit | 2 a day, in India time |
| Pull a post from Buzz | Any post | Their society's |
| Featured events | Yes | No |
| Sponsor posters | Yes | No |
| Societies and roles | Yes | No |

Signing in lasts until the tab is closed, an hour passes unused, or 12 hours at most. Sending a push
or giving someone access asks for Google again when the last sign-in is over 15 minutes old. What
the server checks is in the backend's README, under "Admin panel".

A push that has been delivered can't be taken back. Times are typed and shown in India time and
stored as UTC.

## Run it

Needs Node 24 and the Omni backend running locally, set to allow `http://localhost:5173`.

```
cp .env.example .env.development
npm install
npm run dev
```

`npm test` runs the tests, `npm run build` checks the types and writes the site to `dist/`.

## Settings

Copy `.env.example` to `.env.development` for running locally and to `.env.production` for building,
then fill them in. Git ignores both. The values can be read in the published site, so none may be a
secret.

| Setting | What it is |
|---|---|
| `VITE_API_URL` | Where the backend is |
| `VITE_GOOGLE_CLIENT_ID` | The panel's Google OAuth client ID |

## Publish it

1. Set up the backend's side first: its README covers that under "Admin panel", from the Google OAuth
   client to the first Omni admin.
2. On Vercel: link the folder with `vercel link`, add both settings with
   `vercel env add <name> production`, and connect the repository with `vercel git connect`. Every
   push to `main` then goes live; other branches aren't deployed. `vercel.json` sets the headers that
   keep other sites from framing the panel.
3. Anywhere else: fill in `.env.production`, run `npm run build` and put `dist/` on any static host,
   over HTTPS, with the same headers. Links use `#/`, so the host needs no
   rewrite rules. Give it an address of its own rather than a folder on a shared one: pages on the
   same origin can read each other's sessions.

## How it's made

React and TypeScript with Vite, one stylesheet, and no component library. `src/api.ts` has the
API's shapes and the one function that calls it. The look is Pixel Orbit, the Omni app's own: white
cards with black borders on a dark grid, and pink only for the main action on a screen.
