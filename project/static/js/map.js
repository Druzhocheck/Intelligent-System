// Map initialization and management
let map = null;
let markers = [];
let polyline = null;
let distanceLabels = [];

// (content copied from existing js/map.js)
// Calculate distance between two points using Haversine formula
function calculateDistance(lat1, lng1, lat2, lng2) {
    const R = 6371; // Earth's radius in kilometers
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = 
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    return distance; // in kilometers
}

function formatDistance(km) {
    if (km < 1) {
        return (km * 1000).toFixed(0) + ' м';
    }
    return km.toFixed(2) + ' км';
}

function initializeMap() {
    if (typeof L === 'undefined') {
        console.error('Leaflet library not loaded');
        return;
    }
    const mapContainer = document.getElementById('map');
    if (!mapContainer) {
        console.error('Map container not found');
        return;
    }
    mapContainer.style.width = '100%';
    mapContainer.style.height = '100%';
    mapContainer.style.minHeight = '500px';
    mapContainer.style.position = 'relative';

    try {
        map = L.map('map', { zoomControl: true, attributionControl: true }).setView([30, 0], 2);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors', maxZoom: 19 }).addTo(map);
    } catch (error) { console.error('Error initializing map:', error); return; }

    map.on('click', function(e) { addMarker(e.latlng.lat, e.latlng.lng); });
    map.on('contextmenu', function(e) { L.DomEvent.preventDefault(e); removeMarkerAtPoint(e.latlng); });
    map.on('mousemove', function(e) { const coordinatesElement = document.getElementById('coordinates'); if (coordinatesElement) coordinatesElement.innerText = `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}`; });

    const coordsInput = document.getElementById('coords-input');
    const addMarkerBtn = document.getElementById('add-marker-btn');
    const saveMapBtn = document.getElementById('saveMapBtn');

    if (coordsInput) coordsInput.addEventListener('keypress', function(event) { if (event.key === 'Enter') addMarkerFromInput(); });
    if (coordsInput) coordsInput.addEventListener('click', function(event){ event.stopPropagation(); });
    if (addMarkerBtn) addMarkerBtn.addEventListener('click', function(event){ event.stopPropagation(); addMarkerFromInput(); });
    if (saveMapBtn) saveMapBtn.addEventListener('click', saveMapData);
}

function addMarker(lat, lng) {
    // Используем встроенную иконку Leaflet или создаем собственную с divIcon
    const markerIcon = L.divIcon({ 
        className: 'marker-number',
        html: `<div class="marker-number">${markers.length + 1}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 24],
        popupAnchor: [0, -24]
    });
    
    const marker = L.marker([lat, lng], { icon: markerIcon, draggable: true }).addTo(map);
    markers.push(marker);
    marker.on('dragend', function() { updatePolyline(); updateDistanceLabels(); });
    marker.on('click', function(e){ L.DomEvent.stopPropagation(e); removeMarker(marker); });
    marker.on('contextmenu', function(e){ L.DomEvent.preventDefault(e); L.DomEvent.stopPropagation(e); removeMarker(marker); });
    updatePolyline(); updateDistanceLabels(); updateMarkersCount();
}

function removeMarker(marker) { map.removeLayer(marker); markers = markers.filter(m => m !== marker); updatePolyline(); updateDistanceLabels(); updateMarkersCount(); }

function removeMarkerAtPoint(latlng) {
    let closestMarker = null; let closestDistance = Infinity;
    markers.forEach(marker => { const markerLatLng = marker.getLatLng(); const distance = latlng.distanceTo(markerLatLng); if (distance < closestDistance && distance < 50) { closestDistance = distance; closestMarker = marker; } });
    if (closestMarker) removeMarker(closestMarker);
}

function updatePolyline() { if (polyline) map.removeLayer(polyline); const latLngs = markers.map(m => m.getLatLng()); if (latLngs.length > 1) polyline = L.polyline(latLngs, { color: 'blue', weight: 3, opacity: 0.7 }).addTo(map); }

function updateDistanceLabels() {
    distanceLabels.forEach(label => { if (label && label.remove) label.remove(); }); distanceLabels = [];
    const latLngs = markers.map(marker => marker.getLatLng());
    for (let i = 0; i < latLngs.length - 1; i++) {
        const from = latLngs[i]; const to = latLngs[i+1]; const distance = calculateDistance(from.lat, from.lng, to.lat, to.lng); const distanceText = formatDistance(distance);
        const midLat = (from.lat + to.lat) / 2; const midLng = (from.lng + to.lng) / 2;
        const distanceLabel = L.marker([midLat, midLng], { icon: L.divIcon({ className: 'distance-label', html: `<div class="distance-popup">${distanceText}</div>`, iconSize: [80,30], iconAnchor: [40,15] }), interactive: false }).addTo(map);
        distanceLabels.push(distanceLabel);
    }
    try { const lastDistEl = document.getElementById('lastDistances'); if (lastDistEl) { if (distanceLabels.length === 0) lastDistEl.textContent = '—'; else { const texts = distanceLabels.map((d, idx) => (`${idx+1}: ${d.getElement ? d.getElement().innerText : ''}`)); lastDistEl.textContent = texts.join('  '); } } } catch (e) { console.warn('Ошибка обновления UI дистанций', e); }
}

function updateMarkersCount() { try { const el = document.getElementById('markersCount'); if (el) el.textContent = String(markers.length); } catch (e) {} }

function addMarkerFromInput() { const input = document.getElementById('coords-input'); const coords = input.value.trim().split(','); if (coords.length === 2) { const lat = parseFloat(coords[0].trim()); const lng = parseFloat(coords[1].trim()); if (!isNaN(lat) && !isNaN(lng)) { addMarker(lat, lng); input.value = ''; } else { alert('Некорректные координаты. Введите широту и долготу через запятую.'); } } else { alert('Некорректный формат. Введите широту и долготу через запятую.'); } }

function getCoordinates() { return markers.map(marker => { const latLng = marker.getLatLng(); return { lat: latLng.lat, lng: latLng.lng }; }); }

function saveMapData() { const coordinates = getCoordinates(); const mapData = { markers: coordinates, timestamp: new Date().toISOString() }; localStorage.setItem('mapData', JSON.stringify(mapData)); if (window.showNotification) window.showNotification('Координаты маршрута сохранены', 'success'); else alert('Координаты маршрута сохранены'); }

function loadMapData() { /* auto-load disabled */ }

document.addEventListener('DOMContentLoaded', function() { setTimeout(function(){ initializeMap(); loadMapData(); }, 100); });
