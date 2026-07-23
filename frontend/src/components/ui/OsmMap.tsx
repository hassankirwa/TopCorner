import { StyleSheet, View, type ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';

export interface MapMarker {
  lat: number;
  lng: number;
  label: string;
  id?: string;
}

interface OsmMapProps {
  markers: MapMarker[];
  height?: number;
  radius?: number;
  /** Fires with a marker's id when tapped. */
  onMarkerPress?: (id: string) => void;
  style?: ViewStyle;
}

function html(markers: MapMarker[]): string {
  const data = JSON.stringify(markers);
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#map{height:100%;margin:0;background:#0f1210}</style>
</head><body><div id="map"></div><script>
  var markers = ${data};
  var map = L.map('map',{zoomControl:true,attributionControl:false});
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19}).addTo(map);
  var group = L.featureGroup();
  var first = null;
  markers.forEach(function(m){
    var mk = L.marker([m.lat,m.lng]).addTo(group).bindPopup('<b>'+m.label+'</b>');
    if (!first) first = mk;
    mk.on('click', function(){
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(m.id || '');
    });
  });
  group.addTo(map);
  if (markers.length === 1) { map.setView([markers[0].lat, markers[0].lng], 15); if (first) first.openPopup(); }
  else if (markers.length > 1) map.fitBounds(group.getBounds().pad(0.3));
  else map.setView([-1.286389, 36.817223], 12);
  setTimeout(function(){ map.invalidateSize(); }, 250);
</script></body></html>`;
}

/** OpenStreetMap via Leaflet in a WebView — works in Expo Go. */
export function OsmMap({ markers, height = 180, radius = 16, onMarkerPress, style }: OsmMapProps) {
  return (
    <View style={[{ height, borderRadius: radius, overflow: 'hidden' }, style]}>
      <WebView
        originWhitelist={['*']}
        source={{ html: html(markers) }}
        style={styles.web}
        scrollEnabled={false}
        onMessage={(e) => {
          const id = e.nativeEvent.data;
          if (id && onMarkerPress) onMarkerPress(id);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  web: { flex: 1, backgroundColor: 'transparent' },
});
