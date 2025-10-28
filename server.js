const express = require("express");
const app = express();

// Salli frontend-kutsut (kaikkialta)
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  next();
});

// Kaupungin nimi koordinaateista
async function getCity(lat, lng) {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`
  );
  const data = await response.json();
  return data.address?.city || data.address?.town || "Tuntematon";
}

// Säätiedot koordinaateista
async function getWeather(lat, lng) {
  const response = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current_weather=true`
  );
  const data = await response.json();
  return {
    temperature: Math.round(data.current_weather.temperature),
    description: data.current_weather.weathercode < 3 ? "selkeää" : "pilvistä",
  };
}

// Laivojen haku 10 min ajalta + epoch
async function fetchShips() {
  const fromEpoch = Date.now() - 10 * 60 * 1000;
  const response = await fetch(`https://meri.digitraffic.fi/api/ais/v1/locations?from=${fromEpoch}`);
  const data = await response.json();
  return data.features.map((ship) => ({
    shipNumber: ship.properties.mmsi,                // muutettu shipNumberiksi
    name: ship.properties.name || "Tuntematon",
    location: { coordinates: [ship.geometry.coordinates[0], ship.geometry.coordinates[1]] }, // [lon, lat]
    speed: ship.properties.sog || 0,                // muutettu speedksi
    cog: ship.properties.cog,
    timestamp: ship.properties.timestamp,
  }));
}

// Kaikki laivat
app.get("/api/ships", async (req, res) => {
  try {
    const ships = await fetchShips();
    res.json(ships);
  } catch (err) {
    console.error("Virhe haettaessa laivoja:", err);
    res.status(500).json({ error: "Virhe haettaessa laivojen tietoja" });
  }
});

// Laivojen määrä
app.get("/api/ships/count", async (req, res) => {
  try {
    const ships = await fetchShips();
    res.json({ count: ships.length });
  } catch (err) {
    console.error("Virhe haettaessa laivojen määrää:", err);
    res.status(500).json({ error: "Virhe haettaessa laivojen määrää" });
  }
});

// Nopeimmat laivat
app.get("/api/ships/fastest", async (req, res) => {
  try {
    const ships = await fetchShips();
    ships.sort((a, b) => b.speed - a.speed); // muutettu speedksi
    res.json(ships.slice(0, 5));
  } catch (err) {
    console.error("Virhe haettaessa nopeimpia laivoja:", err);
    res.status(500).json({ error: "Virhe haettaessa nopeimpia laivoja" });
  }
});

// Yksi laiva + kaupunki + sää
app.get("/api/ships/:id", async (req, res) => {
  const response = await fetch(
    `https://meri.digitraffic.fi/api/ais/v1/locations?mmsi=${req.params.id}`
  );
  const ships = await response.json();
  const ship = ships[0];
  const [lng, lat] = ship.geometry.coordinates;
  const city = await getCity(lat, lng);
  const weather = await getWeather(lat, lng);
  res.json({
    shipNumber: ship.properties.mmsi,
    name: ship.properties.name || "Tuntematon",
    location: { coordinates: [lng, lat] },
    speed: ship.properties.sog || 0,
    cog: ship.properties.cog,
    timestamp: ship.properties.timestamp,
    city,
    weather
  });
});

app.listen(3000, () => console.log("Backend käynnissä: http://localhost:3000"));