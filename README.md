# 2027 Greet

A lightweight, single-page New Year greeting with animated fireworks, an adaptive countdown, optional synthesized sound, and recipient-specific links. Built with React, TypeScript, and Vite; the production build is bundled into a single HTML file.

## Requirements

- Node.js 20.19+ or 22.12+ (Node.js 22 recommended)
- npm

## Local development

```bash
npm ci
npm run dev
```

Open the URL printed by Vite. The experience can read a recipient from the `to` query parameter, for example `/?to=Friends`. The parameter is displayed as text and is not interpreted as HTML.

## Quality checks

```bash
npm run typecheck
npm run build
npm audit --audit-level=high
```

`npm run check` runs the type-check, production build, and bundle smoke test together. `npm run preview` serves the generated bundle locally. `npm run package:production` builds and tests the app, then creates `2027-greet-production.zip` with the complete source, MIT license, project configuration, CI files, docs, and a ready-to-deploy `dist/index.html`. It intentionally excludes Git history and installed `node_modules`.

## Deployment

Run `npm ci && npm run build` and publish the contents of `dist/` to any static host. The output is self-contained; no application server or environment secrets are required. Configure the host to serve `index.html` for the site root. Set a custom domain and HTTPS at the hosting provider if desired.

The GitHub Actions workflow in `.github/workflows/ci.yml` verifies pull requests and pushes to `main` or `master`. It installs from the lockfile, type-checks, builds, smoke-tests, and fails on high or critical dependency advisories. Dependabot keeps npm packages and GitHub Actions updated.

### GitHub Pages

`.github/workflows/deploy-pages.yml` builds and deploys the `main` branch to GitHub Pages. In repository **Settings → Pages → Build and deployment**, choose **GitHub Actions** as the source. Then push to `main` or run **Deploy GitHub Pages** from the Actions tab. The Vite base path is configured for the `/2027-greet/` project-site URL.

## License

This project is distributed under the MIT License. See [LICENSE](LICENSE).

## Notes

- Audio requires an explicit user interaction and may be blocked by browser autoplay policy until then.
- The page respects the operating system's reduced-motion preference.
- There are no backend services, analytics, or required secrets.

