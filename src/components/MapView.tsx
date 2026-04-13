import { useEffect } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import { Location, TrafficReport } from '../types';
import { Utensils, AlertTriangle, MapPin, Navigation, Camera, Star } from 'lucide-react';
import { renderToString } from 'react-dom/server';

// Fix for default marker icons in Leaflet with React
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

const createCustomIcon = (loc: Location) => {
  const isFood = loc.type === 'food';
  const color = loc.isFamous ? '#0d9488' : (isFood ? '#0f766e' : '#7c3aed');
  const iconHtml = renderToString(
    <div style={{
      backgroundColor: 'white',
      padding: '6px',
      borderRadius: '50%',
      border: `2px solid ${color}`,
      boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative'
    }}>
      {isFood ? <Utensils size={16} color={color} /> : <Camera size={16} color={color} />}
      {loc.isFamous && (
        <div style={{
          position: 'absolute',
          top: '-6px',
          right: '-6px',
          backgroundColor: '#f59e0b',
          borderRadius: '50%',
          padding: '2px',
          border: '1px solid white'
        }}>
          <Star size={8} fill="white" color="white" />
        </div>
      )}
    </div>
  );

  return L.divIcon({
    className: 'custom-div-icon',
    html: iconHtml,
    iconSize: [32, 32],
    iconAnchor: [16, 16]
  });
};

interface MapViewProps {
  locations: Location[];
  trafficReports: TrafficReport[];
  center: [number, number];
  onMarkerClick: (location: Location) => void;
  onMapClick: (latlng: { lat: number, lng: number }) => void;
  userLocation: [number, number] | null;
}

function ChangeView({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom());
  }, [center, map]);
  return null;
}

function MapEvents({ onMapClick }: { onMapClick: (latlng: { lat: number, lng: number }) => void }) {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng);
    },
  });
  return null;
}

export default function MapView({ locations, trafficReports, center, onMarkerClick, onMapClick, userLocation }: MapViewProps) {
  return (
    <MapContainer 
      center={center} 
      zoom={14} 
      style={{ height: '100%', width: '100%', background: '#e0f2f1' }}
      zoomControl={false}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      
      <ChangeView center={center} />
      <MapEvents onMapClick={onMapClick} />

      {userLocation && (
        <Marker position={userLocation}>
          <Popup>Bạn đang ở đây</Popup>
        </Marker>
      )}

      {locations.map(loc => (
        <Marker 
          key={loc.id} 
          position={[loc.coordinates.lat, loc.coordinates.lng]}
          icon={createCustomIcon(loc)}
          eventHandlers={{
            click: () => onMarkerClick(loc),
          }}
        >
          <Popup>
            <div className="p-1">
              <h3 className="font-bold text-teal-800">{loc.name}</h3>
              <p className="text-xs text-gray-600">{loc.category}</p>
              <div className="flex items-center mt-1">
                <span className="text-yellow-500 text-xs">★ {loc.rating.toFixed(1)}</span>
              </div>
            </div>
          </Popup>
        </Marker>
      ))}

      {trafficReports.map(report => (
        <Marker 
          key={report.id} 
          position={[report.coordinates.lat, report.coordinates.lng]}
          icon={L.divIcon({
            className: 'custom-div-icon',
            html: `<div style="background-color: ${report.type === 'heavy' ? '#ef4444' : report.type === 'police' ? '#3b82f6' : '#f59e0b'}; padding: 4px; border-radius: 50%; border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.2);"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg></div>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12]
          })}
        >
          <Popup>
            <div className="p-1">
              <h3 className="font-bold text-red-600">
                {report.type === 'heavy' ? 'Tắc đường' : report.type === 'police' ? 'Chốt giao thông' : 'Sự cố'}
              </h3>
              <p className="text-xs">{report.description}</p>
              <p className="text-[10px] text-gray-400 mt-1">
                {new Date(report.createdAt?.seconds * 1000).toLocaleTimeString()}
              </p>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
