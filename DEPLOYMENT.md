# GitHub Pages

The `gadtac.github.io` repository deploys the Vite app to GitHub Pages on pushes
to `main`. The workflow builds the app and publishes `dist/`.

The repository's Pages source must be set to **GitHub Actions**. The `404.html`
fallback and startup redirect preserve React Router paths on direct navigation.

Build locally with `npm ci` followed by `npm run build`.
