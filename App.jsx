import React, { useMemo, useState } from "react";
import { MapContainer, TileLayer, CircleMarker, Marker, Popup, Tooltip } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const DEFAULT_SITES = [
  { id: "lovelace", name: "Lovelace Transfer Station", lat: 37.957, lng: -121.165, tipRate: 67, unloadMinutes: 18, queueMinutes: 6, color: "#2563eb" },
  { id: "northcounty", name: "North County Landfill", lat: 38.215, lng: -121.225, tipRate: 40, unloadMinutes: 20, queueMinutes: 8, color: "#16a34a" },
  { id: "forward", name: "Forward Landfill", lat: 37.900, lng: -121.370, tipRate: 55, unloadMinutes: 22, queueMinutes: 10, color: "#dc2626" },
];

const PRESET_SCENARIOS = {
  commercial_front_loader: { label: "Commercial Front Loader", truckHourlyCost: 185, payloadTons: 6.5, averageMph: 26, otherDelayMinutes: 8, roadFactor: 1.28 },
  residential_side_loader: { label: "Residential Side Loader", truckHourlyCost: 210, payloadTons: 9.5, averageMph: 24, otherDelayMinutes: 10, roadFactor: 1.30 },
  roll_off: { label: "Roll-Off", truckHourlyCost: 195, payloadTons: 8.0, averageMph: 30, otherDelayMinutes: 6, roadFactor: 1.22 },
};

const EXEC_SUMMARY_TEXT = `This decision surface estimates the lowest-cost disposal destination for each service origin based on tip fee, travel, unload time, and queue assumptions. The production deployment path is to replace the estimated travel engine with a routing API and score actual customer clusters or route centroids.`;

const mapCenter = [38.0, -121.27];
const bounds = { minLat: 37.7, maxLat: 38.35, minLng: -121.55, maxLng: -121.0 };

const siteIcon = (color) =>
  L.divIcon({
    className: "",
    html: `<div style="width:18px;height:18px;border-radius:9999px;background:${color};border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,.35)"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });

function haversineMiles(aLat, aLng, bLat, bLng) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 3958.8;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const sin1 = Math.sin(dLat / 2);
  const sin2 = Math.sin(dLng / 2);
  const h = sin1 * sin1 + Math.cos(lat1) * Math.cos(lat2) * sin2 * sin2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function estimateDriveMinutes(origin, site, averageMph, roadFactor) {
  const straightLine = haversineMiles(origin.lat, origin.lng, site.lat, site.lng);
  const roadMiles = straightLine * roadFactor;
  return (roadMiles / averageMph) * 60;
}

function routeMinutesProductionReady(origin, site, assumptions) {
  return estimateDriveMinutes(origin, site, assumptions.averageMph, assumptions.roadFactor);
}

function totalCost({ origin, site, assumptions, routingMode }) {
  const driveMinutes =
    routingMode === "apiReady"
      ? routeMinutesProductionReady(origin, site, assumptions)
      : estimateDriveMinutes(origin, site, assumptions.averageMph, assumptions.roadFactor);

  const operatingMinutes = driveMinutes + site.unloadMinutes + site.queueMinutes + assumptions.otherDelayMinutes;
  const timeCost = (operatingMinutes / 60) * assumptions.truckHourlyCost;
  const disposalCost = site.tipRate * assumptions.payloadTons;

  return { driveMinutes, operatingMinutes, total: timeCost + disposalCost, timeCost, disposalCost };
}

function buildGeoGrid(bounds, density, sites, assumptions, routingMode) {
  const latStep = (bounds.maxLat - bounds.minLat) / density;
  const lngStep = (bounds.maxLng - bounds.minLng) / density;
  const cells = [];

  for (let r = 0; r < density; r += 1) {
    for (let c = 0; c < density; c += 1) {
      const lat = bounds.minLat + r * latStep + latStep / 2;
      const lng = bounds.minLng + c * lngStep + lngStep / 2;
      const origin = { lat, lng };
      const scored = sites.map((site) => ({ ...site, ...totalCost({ origin, site, assumptions, routingMode }) }));
      scored.sort((a, b) => a.total - b.total);
      const winner = scored[0];
      const second = scored[1];
      cells.push({ id: `${r}-${c}`, lat, lng, winner, second, scored, advantage: second.total - winner.total });
    }
  }
  return cells;
}

function StatCard({ title, value, sub }) {
  return (
    <div className="card">
      <div className="card-body">
        <div className="section-label">{title}</div>
        <div className="stat-value">{value}</div>
        <div className="stat-sub">{sub}</div>
      </div>
    </div>
  );
}

function SiteEditor({ site, onChange }) {
  return (
    <div className="facility-card">
      <div className="facility-grid">
        <div>
          <label className="section-label">Name</label>
          <input value={site.name} onChange={(e) => onChange({ ...site, name: e.target.value })} />
        </div>
        <div>
          <label className="section-label">Tip $/ton</label>
          <input type="number" value={site.tipRate} onChange={(e) => onChange({ ...site, tipRate: Number(e.target.value) })} />
        </div>
        <div>
          <label className="section-label">Unload Min</label>
          <input type="number" value={site.unloadMinutes} onChange={(e) => onChange({ ...site, unloadMinutes: Number(e.target.value) })} />
        </div>
        <div>
          <label className="section-label">Queue Min</label>
          <input type="number" value={site.queueMinutes} onChange={(e) => onChange({ ...site, queueMinutes: Number(e.target.value) })} />
        </div>
        <div>
          <label className="section-label">Lat / Lng</label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <input type="number" step="0.0001" value={site.lat} onChange={(e) => onChange({ ...site, lat: Number(e.target.value) })} />
            <input type="number" step="0.0001" value={site.lng} onChange={(e) => onChange({ ...site, lng: Number(e.target.value) })} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState("operations");
  const [sites, setSites] = useState(DEFAULT_SITES);
  const [scenario, setScenario] = useState("commercial_front_loader");
  const [truckHourlyCost, setTruckHourlyCost] = useState(PRESET_SCENARIOS.commercial_front_loader.truckHourlyCost);
  const [payloadTons, setPayloadTons] = useState(PRESET_SCENARIOS.commercial_front_loader.payloadTons);
  const [averageMph, setAverageMph] = useState(PRESET_SCENARIOS.commercial_front_loader.averageMph);
  const [otherDelayMinutes, setOtherDelayMinutes] = useState(PRESET_SCENARIOS.commercial_front_loader.otherDelayMinutes);
  const [roadFactor, setRoadFactor] = useState(PRESET_SCENARIOS.commercial_front_loader.roadFactor);
  const [gridDensity, setGridDensity] = useState(24);
  const [routingMode, setRoutingMode] = useState("estimated");
  const [showDenseSurface, setShowDenseSurface] = useState(true);
  const [selectedCell, setSelectedCell] = useState(null);
  const [executiveNotes, setExecutiveNotes] = useState(EXEC_SUMMARY_TEXT);
  const [aiStatus, setAiStatus] = useState("idle");
  const [aiError, setAiError] = useState("");

  const assumptions = { truckHourlyCost, payloadTons, averageMph, otherDelayMinutes, roadFactor };

  const cells = useMemo(
    () => buildGeoGrid(bounds, gridDensity, sites, assumptions, routingMode),
    [gridDensity, sites, truckHourlyCost, payloadTons, averageMph, otherDelayMinutes, roadFactor, routingMode]
  );

  const summary = useMemo(() => {
    const counts = { lovelace: 0, northcounty: 0, forward: 0 };
    let avgAdvantage = 0;
    let totalWinnerCost = 0;
    cells.forEach((cell) => {
      counts[cell.winner.id] += 1;
      avgAdvantage += cell.advantage;
      totalWinnerCost += cell.winner.total;
    });
    return {
      counts,
      avgAdvantage: cells.length ? avgAdvantage / cells.length : 0,
      avgWinnerCost: cells.length ? totalWinnerCost / cells.length : 0,
    };
  }, [cells]);

  const totalCells = cells.length || 1;

  const applyScenario = (key) => {
    const s = PRESET_SCENARIOS[key];
    setScenario(key);
    setTruckHourlyCost(s.truckHourlyCost);
    setPayloadTons(s.payloadTons);
    setAverageMph(s.averageMph);
    setOtherDelayMinutes(s.otherDelayMinutes);
    setRoadFactor(s.roadFactor);
  };

  const generateExecutiveNotes = async () => {
    try {
      setAiStatus("loading");
      setAiError("");
      const payload = {
        assumptions,
        facilities: sites,
        summary: {
          lovelaceCoverage: ((summary.counts.lovelace / totalCells) * 100).toFixed(1),
          northCountyCoverage: ((summary.counts.northcounty / totalCells) * 100).toFixed(1),
          forwardCoverage: ((summary.counts.forward / totalCells) * 100).toFixed(1),
          averageWinningCost: summary.avgWinnerCost.toFixed(2),
          averageWinningMargin: summary.avgAdvantage.toFixed(2),
          modeledOrigins: totalCells,
        },
      };

      const response = await fetch("/api/gemini-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) throw new Error(`Request failed: ${response.status}`);
      const data = await response.json();
      setExecutiveNotes(data.summary || EXEC_SUMMARY_TEXT);
      setAiStatus("success");
    } catch (error) {
      setAiStatus("error");
      setAiError(error instanceof Error ? error.message : "Unknown error");
    }
  };

  return (
    <div className="app-shell">
      <div className="topbar">
        <div>
          <h1 className="title">Forward Competition Decision App</h1>
          <div className="subtitle">
            Production-style prototype for scoring Lovelace Transfer Station, North County Landfill, and Forward Landfill across a modeled service area using disposal economics and routing assumptions.
          </div>
        </div>
        <div className="badges">
          <div className="badge">Executive View</div>
          <div className="badge">Scenario Engine</div>
          <div className="badge">Routing API Ready</div>
        </div>
      </div>

      <div className="grid-4">
        <StatCard title="Lovelace Coverage" value={`${((summary.counts.lovelace / totalCells) * 100).toFixed(1)}%`} sub="Modeled origins won" />
        <StatCard title="North County Coverage" value={`${((summary.counts.northcounty / totalCells) * 100).toFixed(1)}%`} sub="Modeled origins won" />
        <StatCard title="Forward Coverage" value={`${((summary.counts.forward / totalCells) * 100).toFixed(1)}%`} sub="Modeled origins won" />
        <StatCard title="Average Winning Cost" value={`$${summary.avgWinnerCost.toFixed(2)}`} sub="Across all modeled origins" />
      </div>

      <div className="tabs">
        {["operations", "map", "facilities", "exports"].map((tab) => (
          <button key={tab} className={activeTab === tab ? "active" : ""} onClick={() => setActiveTab(tab)}>
            {tab[0].toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      <div className={`tab-panel ${activeTab === "operations" ? "active" : ""}`}>
        <div className="grid-2">
          <div className="card">
            <div className="card-header">Scenario Controls</div>
            <div className="card-body">
              <label className="section-label">Preset Scenario</label>
              <div className="pill-buttons" style={{ marginBottom: 18 }}>
                {Object.entries(PRESET_SCENARIOS).map(([key, value]) => (
                  <button key={key} className={scenario === key ? "active" : ""} onClick={() => applyScenario(key)}>
                    {value.label}
                  </button>
                ))}
              </div>

              <div className="control-grid">
                <div><label className="section-label">Truck Cost per Hour</label><input type="number" value={truckHourlyCost} onChange={(e) => setTruckHourlyCost(Number(e.target.value))} /></div>
                <div><label className="section-label">Payload Tons</label><input type="number" value={payloadTons} onChange={(e) => setPayloadTons(Number(e.target.value))} /></div>
                <div><label className="section-label">Average Road Speed</label><input type="number" value={averageMph} onChange={(e) => setAverageMph(Number(e.target.value))} /></div>
                <div><label className="section-label">Other Delay Minutes</label><input type="number" value={otherDelayMinutes} onChange={(e) => setOtherDelayMinutes(Number(e.target.value))} /></div>
                <div><label className="section-label">Road Factor</label><input type="number" step="0.01" value={roadFactor} onChange={(e) => setRoadFactor(Number(e.target.value))} /></div>
                <div><label className="section-label">Grid Density</label><input type="number" step="1" value={gridDensity} onChange={(e) => setGridDensity(Number(e.target.value))} /></div>
              </div>

              <div className="note-box" style={{ marginTop: 18 }}>
                Queue time is tracked per facility. The scenario inputs model route economics, while the routing mode determines how travel time is sourced.
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">Routing Configuration</div>
            <div className="card-body">
              <label className="section-label">Routing Mode</label>
              <select value={routingMode} onChange={(e) => setRoutingMode(e.target.value)} style={{ marginBottom: 18 }}>
                <option value="estimated">Estimated Road Factor</option>
                <option value="apiReady">Production API Ready</option>
              </select>

              <div className="row note-box" style={{ marginBottom: 18 }}>
                <div>
                  <div style={{ fontWeight: 600 }}>Dense competitive surface</div>
                  <div className="muted">Show broad cost zones instead of lighter point display.</div>
                </div>
                <label className="toggle">
                  <input type="checkbox" checked={showDenseSurface} onChange={(e) => setShowDenseSurface(e.target.checked)} />
                  Enabled
                </label>
              </div>

              <div className="mini-grid">
                <StatCard title="Avg Winning Margin" value={`$${summary.avgAdvantage.toFixed(2)}`} sub="Vs. second-best site" />
                <StatCard title="Modeled Origins" value={String(totalCells)} sub="Cells currently scored" />
                <StatCard title="AI Summary" value={aiStatus} sub="Gemini narrative status" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={`tab-panel ${activeTab === "map" ? "active" : ""}`}>
        <div className="grid-main">
          <div className="card">
            <div className="card-header">Competitive Surface Map</div>
            <div className="card-body">
              <div className="legend" style={{ marginBottom: 14 }}>
                <div className="badge"><span className="blue">Blue</span> = Lovelace</div>
                <div className="badge"><span className="green">Green</span> = North County</div>
                <div className="badge"><span className="red">Red</span> = Forward</div>
                <div className="badge">Opacity = stronger margin</div>
              </div>
              <div className="map-box">
                <MapContainer center={mapCenter} zoom={10} scrollWheelZoom className="leaflet-container">
                  <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                  {cells.map((cell) => (
                    <CircleMarker
                      key={cell.id}
                      center={[cell.lat, cell.lng]}
                      radius={showDenseSurface ? 8 : 5}
                      pathOptions={{
                        color: cell.winner.color,
                        fillColor: cell.winner.color,
                        fillOpacity: showDenseSurface ? Math.min(0.88, 0.34 + cell.advantage / 40) : 0.58,
                        weight: 0,
                      }}
                      eventHandlers={{ click: () => setSelectedCell(cell) }}
                    >
                      <Popup>
                        <div style={{ fontSize: 14 }}>
                          <div style={{ fontWeight: 700 }}>{cell.winner.name} wins</div>
                          <div>Winning margin: ${cell.advantage.toFixed(2)}</div>
                          <div>{cell.lat.toFixed(4)}, {cell.lng.toFixed(4)}</div>
                        </div>
                      </Popup>
                    </CircleMarker>
                  ))}
                  {sites.map((site) => (
                    <Marker key={site.id} position={[site.lat, site.lng]} icon={siteIcon(site.color)}>
                      <Tooltip direction="top" offset={[0, -8]} opacity={1} permanent>{site.name}</Tooltip>
                      <Popup>
                        <div style={{ fontSize: 14 }}>
                          <div style={{ fontWeight: 700 }}>{site.name}</div>
                          <div>Tip Rate: ${site.tipRate}/ton</div>
                          <div>Unload: {site.unloadMinutes} min</div>
                          <div>Queue: {site.queueMinutes} min</div>
                        </div>
                      </Popup>
                    </Marker>
                  ))}
                </MapContainer>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">Selected Origin Analysis</div>
            <div className="card-body">
              {selectedCell ? (
                <div style={{ display: "grid", gap: 12 }}>
                  <div className="note-box">
                    Origin {selectedCell.lat.toFixed(4)}, {selectedCell.lng.toFixed(4)} · Winning margin <strong>${selectedCell.advantage.toFixed(2)}</strong>
                  </div>
                  {selectedCell.scored.map((site) => (
                    <div key={site.id} className="analysis-card">
                      <div className="row">
                        <div>
                          <div style={{ fontWeight: 700 }}>{site.name}</div>
                          <div className="muted">Drive {site.driveMinutes.toFixed(1)} min · Queue {site.queueMinutes} min · Unload {site.unloadMinutes} min</div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontSize: 28, fontWeight: 700 }}>${site.total.toFixed(2)}</div>
                          <div className="stat-sub">Modeled total trip cost</div>
                        </div>
                      </div>
                      <div className="mini-grid" style={{ marginTop: 12 }}>
                        <div className="note-box">Operating time: {site.operatingMinutes.toFixed(1)} min</div>
                        <div className="note-box">Time cost: ${site.timeCost.toFixed(2)}</div>
                        <div className="note-box">Tip cost: ${site.disposalCost.toFixed(2)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="note-box">Select a map point to inspect detailed cost ranking.</div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className={`tab-panel ${activeTab === "facilities" ? "active" : ""}`}>
        <div className="card">
          <div className="card-header">Facility Assumptions</div>
          <div className="card-body">
            <div className="button-row" style={{ marginBottom: 14 }}>
              <button onClick={() => setSites(DEFAULT_SITES)}>Reset Facility Inputs</button>
            </div>
            <div style={{ display: "grid", gap: 12 }}>
              {sites.map((site, idx) => (
                <SiteEditor
                  key={site.id}
                  site={site}
                  onChange={(updated) => {
                    const next = [...sites];
                    next[idx] = updated;
                    setSites(next);
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className={`tab-panel ${activeTab === "exports" ? "active" : ""}`}>
        <div className="grid-2">
          <div className="card">
            <div className="card-header">Executive Narrative</div>
            <div className="card-body">
              <div className="button-row" style={{ marginBottom: 12 }}>
                <button className="primary" onClick={generateExecutiveNotes}>Generate AI Summary</button>
                <div className="badge">AI status: {aiStatus}</div>
                {aiError ? <div className="badge">{aiError}</div> : null}
              </div>
              <label className="section-label">Summary Notes</label>
              <textarea value={executiveNotes} onChange={(e) => setExecutiveNotes(e.target.value)} />
              <div className="note-box" style={{ marginTop: 12 }}>
                Use this area for Board-ready narrative, recommendation language, market competitiveness notes, or rate sensitivity observations.
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">Export Center</div>
            <div className="card-body">
              <div className="note-box" style={{ marginBottom: 12 }}>{executiveNotes}</div>
              <div className="button-row" style={{ marginBottom: 12 }}>
                <button>Export Executive PDF</button>
                <button>Export Scenario CSV</button>
              </div>
              <div className="note-box">
                Export buttons are UI placeholders in this prototype. In production, connect them to PDF/PNG generation and CSV export of cell-level or customer-level scoring.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
