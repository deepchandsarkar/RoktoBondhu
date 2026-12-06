import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import Icon from "./Icons.jsx";

/*
  Nearest hospitals and blood banks, for every visitor (no login).
  Data: OpenStreetMap, live, via the free Overpass API (places) and Nominatim (city search).
  Nothing is stored on our server.
*/

const DHAKA = { lat: 23.8103, lon: 90.4125, label: "Dhaka" };
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
const BLOOD_NAME = /blood|ব্লাড|রক্ত|sandhani|সন্ধানী|badhan|বাঁধন|transfusion/i;

function distanceKm(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

function buildQuery({ lat, lon }, radius) {
  const around = `(around:${radius},${lat},${lon})`;
  return `[out:json][timeout:25];
(
  nwr["amenity"="hospital"]${around};
  nwr["healthcare"="hospital"]${around};
  nwr["healthcare"="blood_donation"]${around};
  nwr["healthcare"="blood_bank"]${around};
  nwr["amenity"="blood_bank"]${around};
  nwr["name"~"blood|ব্লাড|রক্ত",i]${around};
);
out center tags 80;`;
}

async function overpass(query) {
  let lastError;
  for (const url of OVERPASS) {
    try {
      const res = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(query) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastError = err; // try the next server
    }
  }
  throw lastError;
}

function toPlace(el, center) {
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  const name = t["name:en"] || t.name;
  if (!name || lat == null) return null;
  const isBlood =
    t.healthcare === "blood_donation" || t.healthcare === "blood_bank" || t.amenity === "blood_bank" || BLOOD_NAME.test(name);
  return {
    id: `${el.type}/${el.id}`,
    name,
    lat,
    lon,
    kind: isBlood ? "blood" : "hospital",
    phone: t.phone || t["contact:phone"] || t["phone:mobile"] || "",
    address: [t["addr:housenumber"], t["addr:street"], t["addr:suburb"] || t["addr:city"]].filter(Boolean).join(", "),
    emergency: t.emergency === "yes",
    km: distanceKm(center, { lat, lon }),
  };
}

export default function NearbyCare() {
  const [center, setCenter] = useState(DHAKA);
  const [places, setPlaces] = useState([]);
  const [filter, setFilter] = useState("all");
  const [status, setStatus] = useState("idle"); // idle | loading | done | error
  const [search, setSearch] = useState("");
  const [note, setNote] = useState("");
  const [visible, setVisible] = useState(false);

  const sectionRef = useRef(null);
  const mapEl = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);

  // Load only when the section comes into view (keeps the home page fast)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setVisible(true), io.disconnect()), { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const load = useCallback(async (c) => {
    setStatus("loading");
    setNote("");
    const cacheKey = `nearby:${c.lat.toFixed(3)},${c.lon.toFixed(3)}`;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        setPlaces(JSON.parse(cached));
        setStatus("done");
        return;
      }
      let list = [];
      for (const radius of [5000, 15000]) {
        const data = await overpass(buildQuery(c, radius));
        const seen = new Set();
        list = data.elements
          .map((el) => toPlace(el, c))
          .filter((p) => p && !seen.has(p.name) && seen.add(p.name))
          .sort((a, b) => a.km - b.km);
        if (list.length >= 6) break; // enough nearby; otherwise widen the search
      }
      list = list.slice(0, 40);
      setPlaces(list);
      setStatus("done");
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(list));
      } catch {
        // cache is optional
      }
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    if (visible) load(center);
  }, [visible, center, load]);

  // Create the map once
  useEffect(() => {
    if (!visible || !mapEl.current || map.current) return;
    map.current = L.map(mapEl.current, { scrollWheelZoom: false, zoomControl: true }).setView([center.lat, center.lon], 13);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = places.filter((p) => filter === "all" || p.kind === filter);

  // Redraw markers when the list or the filter changes
  useEffect(() => {
    if (!map.current || !layer.current) return;
    layer.current.clearLayers();
    L.circleMarker([center.lat, center.lon], { radius: 8, color: "#fff", weight: 3, fillColor: "#2556c4", fillOpacity: 1 })
      .bindTooltip("You / search point")
      .addTo(layer.current);
    const points = [[center.lat, center.lon]];
    shown.slice(0, 25).forEach((p) => {
      L.circleMarker([p.lat, p.lon], {
        radius: 7,
        color: "#fff",
        weight: 2,
        fillColor: p.kind === "blood" ? "#d42a3c" : "#17864a",
        fillOpacity: 1,
      })
        .bindPopup(`<b>${p.name.replace(/</g, "&lt;")}</b><br>${p.km.toFixed(1)} km away`)
        .addTo(layer.current);
      points.push([p.lat, p.lon]);
    });
    if (points.length > 1) map.current.fitBounds(points.slice(0, 10), { padding: [30, 30], maxZoom: 15 });
    else map.current.setView([center.lat, center.lon], 13);
  }, [places, filter, center]); // eslint-disable-line react-hooks/exhaustive-deps

  function useMyLocation() {
    if (!navigator.geolocation) return setNote("Your browser can't share location. Search a city instead.");
    setNote("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => setCenter({ lat: pos.coords.latitude, lon: pos.coords.longitude, label: "your location" }),
      () => setNote("Location permission was blocked. Search a city or area instead."),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  async function searchPlace(e) {
    e.preventDefault();
    if (!search.trim()) return;
    setNote("Searching…");
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=bd&q=${encodeURIComponent(search)}`;
      const res = await fetch(url, { headers: { "Accept-Language": "en" } });
      const [hit] = await res.json();
      if (!hit) return setNote("Place not found. Try a district or area name, e.g. Mirpur or Sylhet.");
      setCenter({ lat: Number(hit.lat), lon: Number(hit.lon), label: hit.display_name.split(",")[0] });
    } catch {
      setNote("Search failed. Check your connection and try again.");
    }
  }

  const mapsSearch = (q) => `https://www.google.com/maps/search/${encodeURIComponent(q)}/@${center.lat},${center.lon},13z`;

  return (
    <section className="container home-section" ref={sectionRef} id="nearby">
      <div className="section-head reveal">
        <div>
          <p className="eyebrow">Near you</p>
          <h2>Hospitals &amp; blood banks nearby</h2>
          <p className="muted" style={{ margin: 0 }}>Showing places around {center.label}. Live data from OpenStreetMap.</p>
        </div>
        <div className="nearby-controls">
          <button type="button" className="btn btn-outline btn-sm" onClick={useMyLocation}>
            <Icon name="pin" size={16} /> Use my location
          </button>
          <form className="nearby-search" onSubmit={searchPlace}>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="City or area, e.g. Sylhet" aria-label="Search a place" />
            <button type="submit" className="btn btn-primary btn-sm" aria-label="Search"><Icon name="search" size={16} /></button>
          </form>
        </div>
      </div>

      {note && <p className="alert alert-info">{note}</p>}

      <div className="nearby card reveal">
        <div className="nearby-map" ref={mapEl} aria-label="Map of nearby hospitals and blood banks" />

        <div className="nearby-list">
          <div className="chips">
            {[["all", "All"], ["blood", "Blood banks"], ["hospital", "Hospitals"]].map(([k, label]) => (
              <button key={k} type="button" className={`chip${filter === k ? " active" : ""}`} onClick={() => setFilter(k)}>
                {k !== "all" && <span className={`legend-dot ${k}`} />} {label}
                {status === "done" && ` (${k === "all" ? places.length : places.filter((p) => p.kind === k).length})`}
              </button>
            ))}
          </div>

          {status === "loading" && [0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 76 }} />)}

          {status === "error" && (
            <div className="empty" style={{ padding: 28 }}>
              <p>Couldn't load nearby places right now.</p>
              <div className="form-actions" style={{ justifyContent: "center" }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => load(center)}>Try again</button>
                <a className="btn btn-ghost btn-sm" href={mapsSearch("blood bank")} target="_blank" rel="noreferrer">Open Google Maps</a>
              </div>
            </div>
          )}

          {status === "done" && shown.length === 0 && (
            <div className="empty" style={{ padding: 28 }}>
              <p>No {filter === "blood" ? "blood banks" : "places"} mapped near {center.label}.</p>
              <a className="btn btn-outline btn-sm" href={mapsSearch(filter === "hospital" ? "hospital" : "blood bank")} target="_blank" rel="noreferrer">
                Search on Google Maps
              </a>
            </div>
          )}

          {status === "done" &&
            shown.slice(0, 12).map((p) => (
              <div className="place" key={p.id}>
                <span className={`place-icon ${p.kind}`}>
                  <Icon name={p.kind === "blood" ? "drop" : "plus"} size={18} strokeWidth={2.2} />
                </span>
                <div className="grow">
                  <b>{p.name}</b>
                  <small>
                    {p.km < 1 ? `${Math.round(p.km * 1000)} m` : `${p.km.toFixed(1)} km`}
                    {p.address && ` · ${p.address}`}
                    {p.emergency && " · Emergency unit"}
                  </small>
                </div>
                <div className="place-actions">
                  {p.phone && (
                    <a className="btn btn-ghost btn-xs" href={`tel:${p.phone.split(/[;,]/)[0].trim()}`} aria-label={`Call ${p.name}`}>
                      <Icon name="phone" size={14} />
                    </a>
                  )}
                  <a className="btn btn-outline btn-xs" target="_blank" rel="noreferrer"
                    href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`}>
                    Directions
                  </a>
                </div>
              </div>
            ))}
        </div>
      </div>
    </section>
  );
}
