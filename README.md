# Forward Competition Decision App

Vercel-ready React + Vite app for comparing disposal economics between:
- Lovelace Transfer Station
- North County Landfill
- Forward Landfill

It includes:
- production-style map UI
- scenario presets
- facility assumption editor
- competitive surface map
- selected origin cost stack
- Gemini-powered executive summary endpoint

## Local setup

1. Install dependencies
   `npm install`

2. Create local env file
   Copy `.env.example` to `.env.local`

3. Add your Gemini API key
   `GEMINI_API_KEY=...`

4. Start the app
   `npm run dev`

## Vercel deployment

1. Push this folder to GitHub
2. Import the repo into Vercel
3. Add environment variable:
   - `GEMINI_API_KEY`
4. Redeploy

## Notes

- The map uses OpenStreetMap tiles.
- Routing is still estimated using a road factor.
- To make it fully operational, replace the `routeMinutesProductionReady` stub in `src/App.jsx`
  with a real routing integration such as Google Routes API, Mapbox Directions, HERE, or OpenRouteService.
- The `/api/gemini-summary` endpoint is designed for Vercel serverless functions.

## Suggested next upgrade

- real routing API
- customer or route centroid import
- CSV export of modeled results
- PDF export for executive packets
