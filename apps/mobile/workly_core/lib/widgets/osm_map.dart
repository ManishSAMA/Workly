import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';

import '../theme/tokens.dart';
import 'buttons.dart';

/// OpenStreetMap tiles (no API key). OSM's tile policy wants a real user agent and attribution.
TileLayer osmTiles() => TileLayer(
  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  userAgentPackageName: 'in.workly.app',
  maxZoom: 19,
);

Widget osmAttribution(BuildContext context) => SimpleAttributionLayer(
  backgroundColor: context.wc.surface,
  builder: (_) => const Text('© OpenStreetMap contributors', style: TextStyle(fontSize: 11)),
);

/// The ink pin. Its tip sits on the point.
class MapPin extends StatelessWidget {
  const MapPin({super.key, this.size = 44, this.color});
  final double size;
  final Color? color;
  @override
  Widget build(BuildContext context) => Icon(
    Icons.location_on,
    size: size,
    color: color ?? context.wc.ink,
    shadows: [Shadow(color: context.wc.surface, blurRadius: 2)],
  );
}

/// Device location, asking for permission when needed. Null when refused or off.
Future<LatLng?> currentLocation() async {
  try {
    if (!await Geolocator.isLocationServiceEnabled()) return null;
    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
    if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) return null;
    final p = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 15)),
    );
    return LatLng(p.latitude, p.longitude);
  } catch (_) {
    return null;
  }
}

/// Pick a point: the pin stays in the centre and the map moves under it (drag or tap to move).
/// Reports the centre when a gesture ends. "Use current location" jumps to the GPS fix.
class OsmMapPicker extends StatefulWidget {
  const OsmMapPicker({super.key, required this.initial, required this.onChanged, this.height = 320});

  final LatLng initial;
  final ValueChanged<LatLng> onChanged;
  final double height;

  @override
  State<OsmMapPicker> createState() => _OsmMapPickerState();
}

class _OsmMapPickerState extends State<OsmMapPicker> {
  final _map = MapController();
  bool _locating = false;
  String? _note;

  Future<void> _useCurrent() async {
    setState(() {
      _locating = true;
      _note = null;
    });
    final here = await currentLocation();
    if (!mounted) return;
    setState(() {
      _locating = false;
      _note = here == null ? 'Location is off or not allowed. Move the map to your address instead.' : null;
    });
    if (here != null) {
      _map.move(here, 17);
      widget.onChanged(here);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          height: widget.height,
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(WorklyShape.card),
            border: Border.all(color: c.ink, width: WorklyShape.border),
          ),
          child: Stack(
            children: [
              FlutterMap(
                mapController: _map,
                options: MapOptions(
                  initialCenter: widget.initial,
                  initialZoom: 16,
                  interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
                  onTap: (_, point) {
                    _map.move(point, _map.camera.zoom);
                    widget.onChanged(point);
                  },
                  onMapEvent: (e) {
                    if (e is MapEventMoveEnd || e is MapEventFlingAnimationEnd || e is MapEventDoubleTapZoomEnd) {
                      widget.onChanged(e.camera.center);
                    }
                  },
                ),
                children: [osmTiles(), osmAttribution(context)],
              ),
              // The pin's tip marks the centre.
              const IgnorePointer(
                child: Center(
                  child: Padding(padding: EdgeInsets.only(bottom: 44), child: MapPin()),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        SecondaryButton('Use current location', icon: Icons.my_location, busy: _locating, onPressed: _useCurrent),
        if (_note != null) ...[
          const SizedBox(height: 8),
          Text(_note!, style: Theme.of(context).textTheme.bodySmall?.copyWith(color: c.danger)),
        ],
      ],
    );
  }
}

/// A small read-only map with one pin (job tracker).
class OsmPinMap extends StatelessWidget {
  const OsmPinMap({super.key, required this.point, this.height = 200});
  final LatLng point;
  final double height;

  @override
  Widget build(BuildContext context) {
    final c = context.wc;
    return Container(
      height: height,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(WorklyShape.card),
        border: Border.all(color: c.ink, width: WorklyShape.border),
      ),
      child: FlutterMap(
        options: MapOptions(
          initialCenter: point,
          initialZoom: 15,
          interactionOptions: const InteractionOptions(flags: InteractiveFlag.none),
        ),
        children: [
          osmTiles(),
          MarkerLayer(
            markers: [
              Marker(point: point, width: 44, height: 44, alignment: Alignment.topCenter, child: const MapPin()),
            ],
          ),
          osmAttribution(context),
        ],
      ),
    );
  }
}
