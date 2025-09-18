let map;
let currentMarker = null;
let polygonLayer = null;
let districtPolygons = null;
let dippusLayer = L.layerGroup();
let lpgLayer = L.layerGroup();
let godownsLayer = L.layerGroup();
let liquorShopLayer = L.layerGroup();

document.addEventListener("DOMContentLoaded", () => {
  const defaultCoordinates = [31.9292352, 77.1828462];
  map = L.map("map", {
    minZoom: 7.4,
    center: defaultCoordinates,
  });
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(map);

  // currentMarker = L.marker(defaultCoordinates).addTo(map);

  // getLocationName(defaultCoordinates[0], defaultCoordinates[1]).then(
  //   (locationName) => {
  //     currentMarker.bindPopup(`${locationName}`).openPopup();
  //   }
  // );

  fetch("boundary.json")
    .then((response) => response.json())
    .then((data) => {
      loadAllDistrictPolygons(data);
      fitMapToBoundaries(data);
      maskOutsideBoundaryForAllDistricts(data);
    })
    .catch((error) => console.error("Error loading boundary.json:", error));

  fetch("data.json")
    .then((response) => response.json())
    .then((data) => {
      populateDistrictSelect(data.himachal);
      setupDistrictAndLocationChangeHandlers(data);
      updateCategoryCards(data.himachal);
    })
    .catch((error) => console.error("Error loading data.json:", error));
});

function populateDistrictSelect(districtData) {
  const districtSelect = document.getElementById("districtSelect");

  // const allOption = document.createElement("option");
  // allOption.value = "ALL";
  // allOption.textContent = "ALL";
  // districtSelect.appendChild(allOption);

  districtData.sort((a, b) => a.label.localeCompare(b.label));

  districtData.forEach((district) => {
    const option = document.createElement("option");
    option.value = district.value;
    option.textContent = district.value;
    districtSelect.appendChild(option);
  });
}

function setupDistrictAndLocationChangeHandlers(data) {
  window.updateLocations = function () {
    const districtSelect = document.getElementById("districtSelect");
    const selectedDistrict = districtSelect.value;

    clearAllLayers();

    if (currentMarker) map.removeLayer(currentMarker);
    if (polygonLayer) map.removeLayer(polygonLayer);
    if (districtPolygons) map.removeLayer(districtPolygons);

    if (selectedDistrict === "ALL") {
      const defaultCoordinates = [31.9292352, 77.1828462];
      map.setView(defaultCoordinates, 7.4);

      // currentMarker = L.marker(defaultCoordinates).addTo(map);

      // getLocationName(defaultCoordinates[0], defaultCoordinates[1]).then(
      //   (locationName) => {
      //     currentMarker.bindPopup(`${locationName}`).openPopup();
      //   }
      // );

      fetch("boundary.json")
        .then((response) => response.json())
        .then((boundaryData) => {
          loadAllDistrictPolygons(boundaryData);
          fitMapToBoundaries(boundaryData);
          maskOutsideBoundaryForAllDistricts(boundaryData);
        });

      updateCategoryCards(data.himachal);

      return;
    }

    const districtData = data.himachal.find(
      (district) => district.value === selectedDistrict
    );

    if (!districtData) return;

    map.setView([districtData.latitude, districtData.longitude]);

    // currentMarker = L.marker([
    //   districtData.latitude,
    //   districtData.longitude,
    // ]).addTo(map);

    // getLocationName(districtData.latitude, districtData.longitude).then(
    //   (locationName) => {
    //     currentMarker.bindPopup(`${locationName}`).openPopup();
    //   }
    // );

    fetchBoundary(districtData.id);

    const categories = districtData.categories || {};

    const wsValue = categories["WS (DW)"] ?? 0;
    const wsCard = document.querySelector(".boxNumber");
    wsCard.querySelector("h3").textContent = wsValue;
    wsCard.style.display = wsValue === 0 ? "none" : "flex";

    const rsValue = categories["RS (DW)"] ?? 0;
    const rsCard = document.querySelector(".boxNumber.gold");
    rsCard.querySelector("h3").textContent = rsValue;
    rsCard.style.display = rsValue === 0 ? "none" : "flex";

    const cardHs = document.querySelectorAll(".card h3");

    const msValue = categories["MS (DW)"] ?? 0;
    cardHs[0].textContent = msValue;
    cardHs[0].closest(".card").style.display = msValue === 0 ? "none" : "flex";

    const lpgValue = categories["LPG (DW)"] ?? 0;
    cardHs[1].textContent = lpgValue;
    cardHs[1].closest(".card").style.display = lpgValue === 0 ? "none" : "flex";

    const ppValue = categories["PP (DW)"] ?? 0;
    cardHs[2].textContent = ppValue;
    cardHs[2].closest(".card").style.display = ppValue === 0 ? "none" : "flex";
  };
}

// Clear all layers from the map
function clearAllLayers() {
  dippusLayer.clearLayers();
  lpgLayer.clearLayers();
  godownsLayer.clearLayers();
  liquorShopLayer.clearLayers();
}

// Fetch location name from latitude and longitude
async function getLocationName(lat, lon) {
  const url = `https://nominatim.openstreetmap.org/reverse.php?format=jsonv2&lat=${lat}&lon=${lon}`;

  try {
    const response = await fetch(url);
    const data = await response.json();
    return data?.display_name || "Unknown location";
  } catch (error) {
    console.error("Error fetching location name:", error);
    return "Unable to fetch location";
  }
}

// Fit the map to the boundary coordinates
function fitMapToBoundaries(data) {
  let southwest = [Infinity, Infinity];
  let northeast = [-Infinity, -Infinity];

  data.features.forEach((feature) => {
    feature.geometry.coordinates[0].forEach((polygon) => {
      polygon.forEach((coord) => {
        const [lon, lat] = coord;
        southwest = [Math.min(southwest[0], lat), Math.min(southwest[1], lon)];
        northeast = [Math.max(northeast[0], lat), Math.max(northeast[1], lon)];
      });
    });
  });

  map.fitBounds([southwest, northeast]);
}

// Fetch and display the boundary of the selected district
function fetchBoundary(districtId) {
  fetch("boundary.json")
    .then((response) => response.json())
    .then((data) => {
      const districtBoundary = data.features.find(
        (feature) => feature.id === districtId
      );

      if (!districtBoundary) {
        console.error("District boundary not found for ID:", districtId);
        return;
      }

      const multiPolygonCoordinates = districtBoundary.geometry.coordinates[0];

      // Compute bounds for zooming
      let minLat = Infinity,
        minLon = Infinity,
        maxLat = -Infinity,
        maxLon = -Infinity;
      multiPolygonCoordinates.forEach((polygonCoordinates) => {
        polygonCoordinates.forEach(([lon, lat]) => {
          minLat = Math.min(minLat, lat);
          minLon = Math.min(minLon, lon);
          maxLat = Math.max(maxLat, lat);
          maxLon = Math.max(maxLon, lon);
        });
      });

      const bounds = [
        [minLat, minLon],
        [maxLat, maxLon],
      ];
      map.fitBounds(bounds);

      // Clear previous polygon layer
      if (polygonLayer) {
        map.removeLayer(polygonLayer);
      }

      polygonLayer = L.layerGroup();

      // === Mask: white area outside district ===
      const outerBounds = [
        [-90, -180],
        [-90, 180],
        [90, 180],
        [90, -180],
      ];

      const holes = multiPolygonCoordinates.map((polygonCoordinates) =>
        polygonCoordinates.map(([lon, lat]) => [lat, lon])
      );

      const whiteMask = L.polygon([outerBounds, ...holes], {
        color: "#ffffff",
        weight: 0,
        fillOpacity: 0.9,
        fillColor: "#f5ecc4",
        interactive: false,
      });

      polygonLayer.addLayer(whiteMask);

      // === Add district boundary as visible line ===
      holes.forEach((hole) => {
        const border = L.polygon(hole, {
          weight: 2,
          fillOpacity: 0,
        });

        polygonLayer.addLayer(border);
      });

      polygonLayer.addTo(map);
    })
    .catch((error) => console.error("Error loading boundary.json:", error));
}

// Load all district polygons onto the map
function loadAllDistrictPolygons(data) {
  const colors = [
    "#FF5733",
    "#33FF57",
    "#3357FF",
    "#40E0D0",
    "#FFC433",
    "#FF69B4",
    "#B533FF",
    "#FF8C33",
    "#800080",
    "#33A1FF",
    "#FF3333",
    "#00CED1",
  ];

  districtPolygons = L.layerGroup();

  data.features.forEach((feature, index) => {
    const color = colors[index % colors.length];
    const multiPolygonCoordinates = feature.geometry.coordinates[0];

    multiPolygonCoordinates.forEach((polygonCoordinates) => {
      const polygon = L.polygon(
        polygonCoordinates.map((coord) => [coord[1], coord[0]]),
        {
          color: color,
          weight: 2,
          fillOpacity: 0.3,
        }
      ).addTo(districtPolygons);

      // polygon.id = feature.id;

      polygon.on("mouseover", function () {
        this.setStyle({
          weight: 4,
          fillOpacity: 0.5,
        });
      });

      polygon.on("mouseout", function () {
        this.setStyle({
          weight: 2,
          fillOpacity: 0.3,
        });
      });
    });
  });

  districtPolygons.addTo(map);
}

function updateCategoryCards(districts) {
  const totals = {
    "WS (DW)": 0,
    "RS (DW)": 0,
    "MS (DW)": 0,
    "LPG (DW)": 0,
    "PP (DW)": 0,
  };

  districts.forEach((district) => {
    const cats = district.categories || {};
    for (let key in totals) {
      totals[key] += cats[key] || 0;
    }
  });

  const wsCard = document.querySelector(".boxNumber");
  wsCard.querySelector("h3").textContent = totals["WS (DW)"];
  wsCard.style.display = totals["WS (DW)"] === 0 ? "none" : "flex";

  const rsCard = document.querySelector(".boxNumber.gold");
  rsCard.querySelector("h3").textContent = totals["RS (DW)"];
  rsCard.style.display = totals["RS (DW)"] === 0 ? "none" : "flex";

  const cardHs = document.querySelectorAll(".card h3");

  const msValue = totals["MS (DW)"];
  cardHs[0].textContent = msValue;
  cardHs[0].closest(".card").style.display = msValue === 0 ? "none" : "flex";

  const lpgValue = totals["LPG (DW)"];
  cardHs[1].textContent = lpgValue;
  cardHs[1].closest(".card").style.display = lpgValue === 0 ? "none" : "flex";

  const ppValue = totals["PP (DW)"];
  cardHs[2].textContent = ppValue;
  cardHs[2].closest(".card").style.display = ppValue === 0 ? "none" : "flex";
}

function maskOutsideBoundaryForAllDistricts(boundaryData) {
  const outerBounds = [
    [-90, -360], // southwest corner of the globe
    [90, 360], // northeast corner of the globe
  ];

  const outerRing = [
    [outerBounds[0][0], outerBounds[0][1]],
    [outerBounds[1][0], outerBounds[0][1]],
    [outerBounds[1][0], outerBounds[1][1]],
    [outerBounds[0][0], outerBounds[1][1]],
    [outerBounds[0][0], outerBounds[0][1]],
  ];

  // Combine all district polygons into one big hole
  const allHoles = [];

  boundaryData.features.forEach((feature) => {
    feature.geometry.coordinates[0].forEach((poly) => {
      const hole = poly.map((coord) => [coord[1], coord[0]]); // [lat, lng]
      allHoles.push(hole);
    });
  });

  // Final mask polygon with big outer ring and all inner holes
  const maskPolygon = L.polygon([outerRing, ...allHoles], {
    stroke: false,
    fillColor: "#f5ecc4", // Or use rgba for semi-transparency or blur effect
    fillOpacity: 0.9, // 1 for solid white, or try 0.6 for semi-transparent
    interactive: false, // Prevents it from intercepting mouse events
  });

  maskPolygon.addTo(map);
  polygonLayer = maskPolygon;
}
