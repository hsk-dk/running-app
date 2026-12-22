# Running

- Reply to Henrik in Danish. Code and comments are in English; the UI is Danish.
- The app has a Python backend (`backend/`) and a React frontend (`frontend/`). Read `README.md` and `docs/` before changing behaviour.
- Check the frontend with `npm test && npm run build` in `frontend/`, and the backend with `pytest -q` in `backend/` (after `pip install -r requirements-dev.txt`). `npm run test:e2e` in `frontend/` opens the built page in a browser on a seeded backend and checks every view with axe (`PYTHON` picks the interpreter with the backend packages, `CHROMIUM_PATH` an installed Chromium). CI runs the same (`.github/workflows/`).

## Design (hsk-dk/useful-design)

- Use only Useful design tokens (`var(--color-text)` and so on) and `u-` classes from `useful-design/dist/useful.css`, imported in `frontend/src/main.tsx`. No standalone colours, shadows, radii or spacing where a token exists. App-specific styles go in `frontend/src/styles/app.css` and read tokens. Canvas and SVG code that cannot read CSS variables directly should read the token values at run time, not hard-code hex.
- If a token or class is missing, open a pull request in `hsk-dk/useful-design` first, get it into a tagged release, and only then use it here.
- The package is pinned to a tag: `useful-design` in `frontend/package.json` points at `https://github.com/hsk-dk/useful-design/archive/refs/tags/vX.Y.Z.tar.gz`, and `frontend/package-lock.json` locks it with an integrity hash. Never point it at `main`, a branch, a commit or "latest".
- To upgrade: read `CHANGELOG.md` in useful-design for every version between the current pin and the new tag, change the tag in `frontend/package.json`, run `npm install` in `frontend/` (this updates the integrity hash in `package-lock.json`), commit both files together, and run `npm test && npm run build`.
- The open migration steps for Running are in useful-design's `docs/migration.md`.

## Git

- Do not push to `main`; work on a branch and open one pull request. Never merge without Henrik's ok. Do not create tags or releases yourself.
