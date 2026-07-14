# Praxis — Mock SCA prototype

Clickable prototype of the Mock OSCE / Mock SCA extension to Praxis.
No backend — all data is in-memory mock data. This is for walkthroughs
and design review, not production use.

## What's in it
- **Admin**: dashboard, exam settings, invite people + role codes, stations & rotation, reminders
- **Live session**: full timed flow (lobby → room → rotation) on one shared clock — everything except the video tracks (Twilio/Daily), which are stubbed
- **Marking**: RCGP SCA marking form with synced clickable transcript
- **Results**: trainee released view + supervisor comment view

## Run locally
```bash
npm install
npm run dev
```
Then open the URL it prints (usually http://localhost:5173).

## Deploy to GitHub Pages (recommended for sharing with Ian)
1. Create a GitHub repo named **`praxis-mock-sca`** (the name must match
   `base` in `vite.config.js` — if you use a different name, update that line).
2. Push this folder to the repo's `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Praxis Mock SCA prototype"
   git branch -M main
   git remote add origin https://github.com/<you>/praxis-mock-sca.git
   git push -u origin main
   ```
3. In the repo on GitHub: **Settings → Pages → Build and deployment →
   Source: GitHub Actions**.
4. The included workflow builds and publishes automatically on every push.
   Your link will be:
   `https://<you>.github.io/praxis-mock-sca/`

That link is what you share with Ian. Every push to `main` redeploys it.

## Notes
- If you deploy under a different repo name or a custom domain, change
  `base` in `vite.config.js` to match (`"/your-repo-name/"` or `"/"`).
- The live session runs on real 20-minute slots — use the demo bar's
  10× / 60× speed and skip-phase controls to move through it quickly.
