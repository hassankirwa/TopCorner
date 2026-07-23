import { useEffect, useRef } from 'react';

interface Props {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}

function srcDoc(lat: number, lng: number): string {
  return `<!doctype html><html><head>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<style>html,body,#map{height:100%;margin:0}</style></head>
<body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
  var map = L.map('map').setView([${lat}, ${lng}], 14);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
  var marker = L.marker([${lat}, ${lng}], { draggable: true }).addTo(map);
  function send(ll){ parent.postMessage({ type: 'map-pick', lat: ll.lat, lng: ll.lng }, '*'); }
  map.on('click', function(e){ marker.setLatLng(e.latlng); send(e.latlng); });
  marker.on('dragend', function(){ send(marker.getLatLng()); });
  window.addEventListener('message', function(e){
    if (e.data && e.data.type === 'map-set') {
      var ll = L.latLng(e.data.lat, e.data.lng);
      marker.setLatLng(ll); map.setView(ll, map.getZoom());
    }
  });
</script></body></html>`;
}

export default function MapPicker({ lat, lng, onChange }: Props) {
  const ref = useRef<HTMLIFrameElement>(null);
  const initial = useRef({ lat, lng });

  useEffect(() => {
    function handler(e: MessageEvent) {
      if (e.data?.type === 'map-pick') onChange(Number(e.data.lat), Number(e.data.lng));
    }
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onChange]);

  // Push external lat/lng edits into the map without reloading the iframe.
  useEffect(() => {
    ref.current?.contentWindow?.postMessage({ type: 'map-set', lat, lng }, '*');
  }, [lat, lng]);

  return (
    <iframe
      ref={ref}
      title="Pick location"
      srcDoc={srcDoc(initial.current.lat, initial.current.lng)}
      style={{ width: '100%', height: 280, border: '1px solid var(--border)', borderRadius: 14 }}
    />
  );
}
