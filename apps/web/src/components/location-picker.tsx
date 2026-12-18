'use client';

import 'leaflet/dist/leaflet.css';
import { Circle, CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { useEffect, useEffectEvent } from 'react';
import { latLng } from 'leaflet';

export interface LatLng {
  lat: number;
  lng: number;
}

/** Islamabad, roughly between F-7 and Blue Area. */
export const DEFAULT_CENTER: LatLng = { lat: 33.6938, lng: 73.0652 };

function ClickToPick({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

/**
 * Shows the whole alert circle when the radius changes or the first pin is
 * placed. Later pin moves only pan, so a user who zoomed in to place the pin
 * precisely keeps their zoom.
 */
function FitCircle({ value, radiusKm }: { value: LatLng | null; radiusKm?: number }) {
  const map = useMap();
  const hasPin = value !== null;

  // Reads the current pin without making pin moves re-run the fit.
  const fitToCircle = useEffectEvent(() => {
    if (!value) return;
    if (radiusKm) map.fitBounds(latLng(value.lat, value.lng).toBounds(radiusKm * 2000), { padding: [16, 16] });
    else map.setView([value.lat, value.lng], Math.max(map.getZoom(), 13));
  });

  useEffect(() => {
    fitToCircle();
  }, [radiusKm, hasPin]);

  useEffect(() => {
    if (value) map.panTo([value.lat, value.lng]);
  }, [map, value]);

  return null;
}

/**
 * Click the map to place a pin. With `radiusKm`, a red circle shows how far
 * away a request can be and still alert the donor. Uses OpenStreetMap: no API key.
 */
export default function LocationPicker({
  value,
  onChange,
  radiusKm,
}: {
  value: LatLng | null;
  onChange: (p: LatLng) => void;
  radiusKm?: number;
}) {
  const center = value ?? DEFAULT_CENTER;
  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={value ? 12 : 11}
      scrollWheelZoom={false}
      className="h-80 w-full rounded-xl border border-stone-300"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClickToPick onPick={onChange} />
      <FitCircle value={value} radiusKm={radiusKm} />
      {value && (
        <>
          {radiusKm ? (
            <Circle
              center={[value.lat, value.lng]}
              radius={radiusKm * 1000}
              pathOptions={{ color: '#b91c1c', weight: 1, fillOpacity: 0.08 }}
            />
          ) : null}
          <CircleMarker
            center={[value.lat, value.lng]}
            radius={9}
            pathOptions={{ color: '#fff', weight: 3, fillColor: '#b91c1c', fillOpacity: 1 }}
          />
        </>
      )}
    </MapContainer>
  );
}
