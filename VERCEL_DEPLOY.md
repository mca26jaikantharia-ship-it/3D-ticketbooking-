# Deploying CricPass to Vercel

CricPass is a pure static Vite + React + Three.js SPA with client-side Firebase Authentication and Firestore, ready for zero-configuration deployment on Vercel.

## 1. Deploy via GitHub or Vercel CLI

- **Vercel Dashboard**: Push this repository to GitHub/GitLab/Bitbucket, import it in [vercel.com/new](https://vercel.com/new), and click **Deploy**. Vercel automatically reads `vercel.json` (`framework: "vite"`, `buildCommand: "npm run build"`, `outputDirectory: "dist"`).
- **Vercel CLI**:
  ```bash
  npm i -g vercel
  vercel --prod
  ```

## 2. Enable Google Sign-In on Your Vercel Domain

After your first deploy, Vercel assigns a domain such as `your-project.vercel.app`:

1. Open the [Firebase Console](https://console.firebase.google.com/) for your project.
2. Go to **Authentication → Settings → Authorized domains**.
3. Click **Add domain** and enter your Vercel hostname (e.g., `your-project.vercel.app` and any custom domain).

Without this step, Guest Mode works normally, while Google Sign-In will show an `unauthorized-domain` notice until the hostname is added.

## 3. Optional: Use Your Own Firebase Project

By default, CricPass reads `firebase-applet-config.json`. To override it in Vercel without editing code, add the `VITE_FIREBASE_*` variables listed in `.env.example` under **Vercel → Project Settings → Environment Variables** and redeploy.
