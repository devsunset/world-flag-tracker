import React from 'react'
import ReactDOM from 'react-dom/client'
import * as maplibregl from 'maplibre-gl'
import mapLibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import App from './App.tsx'
import './index.css'

// MapLibre 6 ships its renderer worker as a separate ESM asset. Vite must
// provide the asset URL explicitly in both development and production builds.
maplibregl.setWorkerUrl(mapLibreWorkerUrl)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
