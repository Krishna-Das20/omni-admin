# Omni admin

The web panel for the Omni app: announcements (push, Buzz or both), featured events, societies and
who may post for them. It is a static site. Everything it shows or does goes through the `/admin`
API of the Omni backend, which decides who may do what;
the panel only hides what a person couldn't use.

| | Omni admin | Society admin |
|---|---|---|
| Announcements | To everyone, some branches, years or sections, or a society | To their own society's followers |
| Pushes | No limit | 2 a day, in India time |
| Pull a post from Buzz | Any post | Their society's |
| Featured events | Yes | No |
| Societies and roles | Yes | No |

Signing in lasts until the tab is closed, an hour passes unused, or 12 hours at most. Sending a push
or giving someone access asks for Google again when the last sign-in is over 15 minutes old. What
the server checks is in omni-backend's README, under "Admin panel".

A push that has been delivered can't be taken back. Times are typed and shown in India time and
stored as UTC.

## Run it

Needs Node 24 and a local omni-backend on port 8000 with `http://localhost:5173` in its
`ALLOWED_ORIGINS`.

```
npm install
npm run dev
```

`npm test` runs the tests, `npm run build` checks the types and writes the site to `dist/`.

## Settings

All of them end up in the published page, so none may be a secret.

| Setting | File | What it is |
|---|---|---|
| `VITE_GOOGLE_CLIENT_ID` | `.env` | The panel's Google OAuth client ID |
| `VITE_API_URL` | `.env.development`, `.env.production` | Where the backend is |

## Set it up

1. **Google sign-in.** In Google Cloud Console, make an OAuth client of type *Web application*. Add
   the panel's address and `http://localhost:5173` as authorised JavaScript origins. No redirect
   address is needed. Put the client ID in `.env` here and in `GOOGLE_ADMIN_CLIENT_IDS` on the
   backend.
2. **Backend.** Add the panel's address to `ALLOWED_ORIGINS` and deploy a version that has the
   `/admin` API.
3. **The first Omni admin.** On the server:

   ```
   python -m backend.staff add-admin someone@kiit.ac.in
   ```

   Use a `@gmail.com` address or a Google Workspace one such as `@kiit.ac.in`: those are the ones
   Google vouches for. Omni admins can only be added and removed this way. They add society admins in the
   panel. Everyone with
   a role should have 2-Step Verification on their Google account.
4. **Event images.** Make a *public* R2 bucket just for them, never the private papers bucket, and
   set the `EVENT_IMAGES_*` values on the backend. The browser uploads straight to the bucket, so
   give it this CORS rule:

   ```json
   [
     {
       "AllowedOrigins": ["https://the-panel's-address"],
       "AllowedMethods": ["PUT"],
       "AllowedHeaders": ["content-type"]
     }
   ]
   ```

   Without this the rest of the panel works and image uploads say they aren't set up.
5. **Publish** the contents of `dist/` on any static host, over HTTPS. Links use `#/`, so the host
   needs no rewrite rules. Give it an address of its own rather than a folder on a shared one: pages
   on the same origin can read each other's sessions.

## How it's made

React and TypeScript with Vite, one stylesheet, and no component library. `src/api.ts` has the
API's shapes and the one function that calls it. The look is Pixel Orbit, the Omni app's own: white
cards with black borders on a dark grid, and pink only for the main action on a screen.
