import 'leaflet/dist/leaflet.css';
import './map.css';
import { Box } from '@mui/material';
import L from 'leaflet';
import { type ReactNode, type Ref, useMemo } from 'react';
import { Circle, MapContainer, Marker, TileLayer, Tooltip, useMapEvents } from 'react-leaflet';
import { DEFAULT_TILE_URL } from '../lib/tile-url.js';

export interface Position {
  latitude: number;
  longitude: number;
}

export interface Pin extends Position {
  key: string;
  name: string;
  radiusMeters: number;
  tone?: 'visited' | 'manual' | 'missed';
}

const TILES = import.meta.env.VITE_TILE_URL ?? DEFAULT_TILE_URL;
const BRAZIL: L.LatLngTuple = [-14.2, -51.9];
const colors = { visited: '#1b7a43', manual: '#a85b00', missed: '#b3261e', plain: '#2446c0' };

export function RoundMap({
  pins,
  label,
  height = 460,
  onAdd,
  onMove,
  children,
  mapRef,
  extraBounds = [],
}: {
  pins: Pin[];
  label: string;
  height?: number;
  onAdd?: (position: Position) => void;
  onMove?: (key: string, position: Position) => void;
  children?: ReactNode;
  mapRef?: Ref<L.Map>;
  extraBounds?: Position[];
}) {
  // Só enquadra ao abrir. Depois disso, quem move o mapa é a pessoa.
  const start = useMemo((): L.MapOptions => {
    const all = [...pins, ...extraBounds];
    if (all.length === 0) return { center: BRAZIL, zoom: 4 };
    const bounds = L.latLngBounds(all.map((p) => [p.latitude, p.longitude]));
    return { bounds: bounds.pad(0.2), boundsOptions: { maxZoom: 17 } } as L.MapOptions;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- calculado uma vez, de propósito
  }, []);

  return (
    <Box
      role="region"
      aria-label={label}
      sx={{ '& .leaflet-container': { height, borderRadius: 1, font: 'inherit', zIndex: 0 } }}
    >
      <MapContainer {...start} ref={mapRef ?? null}>
        <TileLayer
          url={TILES}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
        {onAdd && <ClickToAdd onAdd={onAdd} />}
        {pins.map((pin, index) => (
          <PinMarker key={pin.key} pin={pin} number={index + 1} onMove={onMove} />
        ))}
        {children}
      </MapContainer>
    </Box>
  );
}

function ClickToAdd({ onAdd }: { onAdd: (position: Position) => void }) {
  useMapEvents({ click: (e) => onAdd(toPosition(e.latlng)) });
  return null;
}

function PinMarker({
  pin,
  number,
  onMove,
}: {
  pin: Pin;
  number: number;
  onMove: ((key: string, position: Position) => void) | undefined;
}) {
  const at: L.LatLngTuple = [pin.latitude, pin.longitude];
  const icon = useMemo(
    () =>
      L.divIcon({
        className: `map-pin ${pin.tone ? `map-pin--${pin.tone}` : ''}`,
        html: String(number),
        iconSize: [28, 28],
      }),
    [number, pin.tone],
  );
  return (
    <>
      <Circle
        center={at}
        radius={pin.radiusMeters}
        interactive={false}
        pathOptions={{ color: colors[pin.tone ?? 'plain'], weight: 1.5, fillOpacity: 0.15 }}
      />
      <Marker
        position={at}
        icon={icon}
        alt={pin.name || `Ponto ${number}`}
        draggable={onMove !== undefined}
        eventHandlers={{
          dragend: (e) => onMove?.(pin.key, toPosition((e.target as L.Marker).getLatLng())),
        }}
      >
        <Tooltip>{pin.name || `Ponto ${number}`}</Tooltip>
      </Marker>
    </>
  );
}

/** Seis casas decimais já dão cerca de dez centímetros. */
export function toPosition({ lat, lng }: L.LatLng): Position {
  const wrapped = L.latLng(lat, lng).wrap();
  return { latitude: Number(lat.toFixed(6)), longitude: Number(wrapped.lng.toFixed(6)) };
}
