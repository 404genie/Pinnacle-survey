# Pinnacle Survey & Environmental Services — website

A small Node/Express site: a homepage, a `/works` page, and a private `/ops` page where the owner posts recent works (pictures + title + caption).

## Run locally

```bash
npm install
OPS_PASSWORD=choose-a-password npm start      # Windows PowerShell: $env:OPS_PASSWORD="choose-a-password"; npm start
```

Open http://localhost:3000 and http://localhost:3000/ops

## Deploy on Railway

1. Push this folder to a GitHub repo and create a new Railway service from it (or run `railway up` inside the folder).
2. **Add a volume** to the service, mount path `/data`. Without it, uploaded posts are wiped on every redeploy.
3. Set these variables:
   - `DATA_DIR=/data`
   - `OPS_PASSWORD=` a strong password for the owner
   - `SESSION_SECRET=` any long random string (keeps the owner signed in across restarts)
4. Generate a domain (Settings → Networking), or attach the company's own domain.

## Posting a work (for the owner)

Go to `yoursite.com/ops`, sign in, pick pictures, add a title and caption, press **Publish**. It shows up on the homepage and `/works` straight away. Big phone photos are shrunk automatically before upload. Delete posts from the same page.

## Editing the site content

- Text: `public/index.html` (look for the `PHOTO:` and `CONTACT:` comments)
- Photos: put them in `public/images/`
- Colours and fonts: top of `public/styles.css`

Posts live in `DATA_DIR/posts.json` and pictures in `DATA_DIR/uploads/`.
