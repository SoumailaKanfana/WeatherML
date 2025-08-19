// ======== CONFIG ========
const OWM_KEY = "c170f967962e2e064aeada66309f2d27"; // Ta clé API
const API_BASE = "https://api.openweathermap.org/data/2.5";
const UNITS = "metric";  // "metric" pour °C
const LANG = "fr";

// ======== HELPERS ========
// Convertit "ML" -> drapeau 🇲🇱
function countryCodeToFlagEmoji(cc) {
  if (!cc) return "🏳️";
  const codePoints = [...cc.toUpperCase()].map(c => 127397 + c.charCodeAt());
  return String.fromCodePoint(...codePoints);
}
// Format du vent en km/h
const msToKmh = ms => Math.round(ms * 3.6);

// Choisit 1 élément par jour autour de 12:00 pour la prévision
function pickDailyNoon(list) {
  const byDay = {};
  list.forEach(item => {
    const d = new Date(item.dt * 1000);
    const dayKey = d.toISOString().slice(0,10);
    const hour = d.getHours();
    const score = Math.abs(hour - 12);
    if (!byDay[dayKey] || score < byDay[dayKey].score) {
      byDay[dayKey] = { score, item };
    }
  });
  return Object.values(byDay)
    .map(v => v.item)
    .slice(0,5);
}

// Affichage message
function showMessage(text, type="info"){
  const box = document.getElementById("message");
  box.textContent = text;
  box.hidden = false;
  box.style.borderColor = type==="error" ? "var(--danger)" : "#2b3750";
}

// Cache message
function hideMessage(){
  const box = document.getElementById("message");
  box.hidden = true;
  box.textContent = "";
}

// ======== RENDERS ========
function renderCurrent(data){
  const place = document.getElementById("place");
  const desc = document.getElementById("desc");
  const badgeTime = document.getElementById("badge-time");
  const badgeCountry = document.getElementById("badge-country");
  const icon = document.getElementById("icon");
  const temp = document.getElementById("temp");
  const feels = document.getElementById("feels");
  const humidity = document.getElementById("humidity");
  const wind = document.getElementById("wind");
  const pressure = document.getElementById("pressure");
  const clouds = document.getElementById("clouds");

  const name = `${data.name || "—"}`;
  const cc = data.sys?.country || "";
  const flag = countryCodeToFlagEmoji(cc);
  const weather = data.weather?.[0] || {};
  const iconCode = weather.icon || "01d";

  place.textContent = `${name} ${cc ? `(${cc})` : ""}`;
  desc.textContent = (weather.description || "—").replace(/^\w/, c => c.toUpperCase());

  // 🟢 Heure locale de la ville (utilise le champ timezone de l'API)
  const utc = Date.now() + (new Date().getTimezoneOffset() * 60000);
  const localTime = new Date(utc + data.timezone * 1000);
  badgeTime.textContent = localTime.toLocaleString("fr-FR", { hour: "2-digit", minute:"2-digit" });

  badgeCountry.textContent = `${flag} ${cc || ""}`;
  icon.src = `https://openweathermap.org/img/wn/${iconCode}@2x.png`;
  icon.referrerPolicy = "no-referrer";

  temp.textContent = `${Math.round(data.main.temp)}°C`;
  feels.textContent = `Ressenti ${Math.round(data.main.feels_like)}°C`;
  humidity.textContent = `${data.main.humidity}%`;
  wind.textContent = `${msToKmh(data.wind.speed)} km/h`;
  pressure.textContent = `${data.main.pressure} hPa`;
  clouds.textContent = `${data.clouds?.all ?? 0}%`;
}

function renderForecast(list){
  const root = document.getElementById("forecast");
  root.innerHTML = "";
  const days = pickDailyNoon(list);

  days.forEach(item => {
    const d = new Date(item.dt * 1000);
    const label = d.toLocaleDateString("fr-FR", { weekday:"short", day:"2-digit", month:"2-digit" });
    const icon = item.weather?.[0]?.icon || "01d";
    const temp = Math.round(item.main?.temp ?? 0);

    const el = document.createElement("div");
    el.className = "day";
    el.innerHTML = `
      <div class="d-label">${label}</div>
      <img alt="" src="https://openweathermap.org/img/wn/${icon}@2x.png" referrerpolicy="no-referrer">
      <div class="d-temp">${temp}°C</div>
      <div class="d-desc">${(item.weather?.[0]?.description || "").replace(/^\w/, c => c.toUpperCase())}</div>
    `;
    root.appendChild(el);
  });
}

// ======== API CALLS ========
async function fetchCurrentByCity(city){
  const url = `${API_BASE}/weather?q=${encodeURIComponent(city)}&appid=${OWM_KEY}&units=${UNITS}&lang=${LANG}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Ville introuvable");
  return res.json();
}

async function fetchForecastByCoords(lat, lon){
  const url = `${API_BASE}/forecast?lat=${lat}&lon=${lon}&appid=${OWM_KEY}&units=${UNITS}&lang=${LANG}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Prévision indisponible");
  return res.json();
}

async function fetchCurrentByCoords(lat, lon){
  const url = `${API_BASE}/weather?lat=${lat}&lon=${lon}&appid=${OWM_KEY}&units=${UNITS}&lang=${LANG}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Données indisponibles");
  return res.json();
}

// ======== CONTROLLER ========
async function loadByCity(city){
  hideMessage();
  try{
    const current = await fetchCurrentByCity(city);
    renderCurrent(current);
    const { coord } = current;
    const forecast = await fetchForecastByCoords(coord.lat, coord.lon);
    renderForecast(forecast.list || []);
  }catch(err){
    showMessage(err.message || "Erreur réseau", "error");
  }
}

async function loadByGeolocation(){
  hideMessage();
  if (!("geolocation" in navigator)) {
    showMessage("Géolocalisation non disponible sur cet appareil.", "error");
    return;
  }
  navigator.geolocation.getCurrentPosition(async (pos) => {
    try{
      const { latitude, longitude } = pos.coords;
      const current = await fetchCurrentByCoords(latitude, longitude);
      renderCurrent(current);
      const forecast = await fetchForecastByCoords(latitude, longitude);
      renderForecast(forecast.list || []);
    }catch(err){
      showMessage(err.message || "Erreur géolocalisation", "error");
    }
  }, () => {
    showMessage("Accès à la position refusé.", "error");
  }, { enableHighAccuracy:true, timeout:8000, maximumAge:60000 });
}

// ======== UI EVENTS ========
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("search-form");
  const input = document.getElementById("city-input");
  const locBtn = document.getElementById("loc-btn");

  form.addEventListener("submit", e => {
    e.preventDefault();
    const city = input.value.trim();
    if (!city) {
      showMessage("Entre un nom de ville (ex : Bamako, Paris, Dakar).", "error");
      return;
    }
    loadByCity(city);
  });

  locBtn.addEventListener("click", () => loadByGeolocation());

  // Valeur par défaut : Bamako
  input.value = "Bamako";
  loadByCity("Bamako");
});
