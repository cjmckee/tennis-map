# tennis-map

Interactive map of publicly bookable tennis courts in NYC (all of Manhattan plus indoor courts in the other boroughs), with prices, booking links and rough weather for outdoor courts. Every venue meets the data standard in [DATA.md](DATA.md).

- **Site:** Vite + React + MapLibre, deployed to GitHub Pages (`.github/workflows/deploy.yml`).
- **Data:** scheduled GitHub Actions scrapers write JSON to a `data` branch (coming in M2).
- **Plan:** see `PLAN.md`. Research notes live in `research/`.

```sh
npm install
npm run dev
```
