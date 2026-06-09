'use client'

import { useEffect, useRef, useCallback } from 'react'
import type { MemberLocation, MeetupPoint, TripMember, Profile } from '@/lib/types'
import { taiwanPlaces, type TaiwanPlace } from '@/lib/taiwanPlaces'
import { getCategoryIcon, getAddressString } from '@/lib/taiwanPlacesUtils'
import 'leaflet/dist/leaflet.css'

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface SavedPlace {
  id: string
  name: string
  latitude: number | null
  longitude: number | null
  category: string
  priority: string
  address?: string | null
}

/**
 * MRT line definition — static, built once at module load.
 * Coordinates are simplified key waypoints for each Taipei MRT line.
 *
 * NOTE on English map labels:
 * Carto Voyager tiles are used throughout — they provide the best English
 * label coverage for Taiwan of any free/no-key tile provider.
 * OpenStreetMap-derived tiles cannot guarantee 100% English for all CJK
 * place names where the OSM contributor did not add an `name:en` tag.
 * This is a data limitation of the upstream dataset, not a rendering bug.
 */
interface MrtLine {
  id: string
  name: string
  color: string
  coords: [number, number][]
}

const MRT_LINES: MrtLine[] = [
  {
    id: 'red',
    name: 'Red Line (Tamsui-Xinyi)',
    color: '#ef4444',
    coords: [
      [25.1678, 121.4455], // Tamsui
      [25.1541, 121.4602], // Hongshulin
      [25.1369, 121.4594], // Zhuwei
      [25.1256, 121.4712], // Guandu
      [25.1280, 121.4806], // Zhongyi
      [25.1374, 121.4930], // Fuxinggang
      [25.1317, 121.5015], // Beitou
      [25.1258, 121.5029], // Qiyan
      [25.1203, 121.5082], // Qilian
      [25.1150, 121.5154], // Shipai
      [25.1098, 121.5192], // Mingde
      [25.1028, 121.5224], // Zhishan
      [25.0931, 121.5262], // Shilin
      [25.0805, 121.5249], // Jiantan
      [25.0718, 121.5204], // Yuanshan
      [25.0624, 121.5186], // Minquan W. Rd
      [25.0578, 121.5202], // Shuanglian
      [25.0531, 121.5203], // Zhongshan
      [25.0468, 121.5169], // Taipei Main Station
      [25.0414, 121.5162], // NTU Hospital
      [25.0334, 121.5173], // Chiang Kai-shek Memorial Hall
      [25.0340, 121.5298], // Dongmen
      [25.0328, 121.5358], // Daan Park
      [25.0329, 121.5434], // Daan
      [25.0333, 121.5518], // Xinyi Anhe
      [25.0330, 121.5623], // Taipei 101/World Trade Center
      [25.0321, 121.5671], // Xiangshan
    ],
  },
  {
    id: 'green',
    name: 'Green Line (Songshan-Xindian)',
    color: '#10b981',
    coords: [
      [25.0501, 121.5784], // Songshan
      [25.0516, 121.5644], // Nanjing Sanmin
      [25.0517, 121.5440], // Nanjing Fuxing
      [25.0517, 121.5323], // Songjiang Nanjing
      [25.0531, 121.5203], // Zhongshan
      [25.0487, 121.5090], // Beimen
      [25.0423, 121.5085], // Ximen
      [25.0360, 121.5073], // Xiaonanmen
      [25.0334, 121.5173], // Chiang Kai-shek Memorial Hall
      [25.0260, 121.5152], // Guting
      [25.0207, 121.5283], // Taipower Building
      [25.0129, 121.5342], // Gongguan
      [25.0017, 121.5388], // Wanlong
      [24.9926, 121.5404], // Jingmei
      [24.9825, 121.5412], // Dapinglin
      [24.9753, 121.5422], // Qizhang
      [24.9681, 121.5407], // Xindian District Office
      [24.9578, 121.5376], // Xindian
    ],
  },
  {
    id: 'blue',
    name: 'Blue Line (Bannan)',
    color: '#0ea5e9',
    coords: [
      [24.9602, 121.4192], // Dingpu
      [24.9705, 121.4442], // Yongning
      [24.9733, 121.4523], // Tucheng
      [24.9853, 121.4608], // Haishan
      [24.9986, 121.4527], // Far Eastern Hospital
      [25.0086, 121.4594], // Fuzhong
      [25.0142, 121.4638], // Banqiao
      [25.0259, 121.4682], // Xinpu
      [25.0301, 121.4796], // Jiangzicui
      [25.0354, 121.4998], // Longshan Temple
      [25.0423, 121.5085], // Ximen
      [25.0468, 121.5169], // Taipei Main Station
      [25.0446, 121.5258], // Shandao Temple
      [25.0423, 121.5328], // Zhongxiao Xinsheng
      [25.0412, 121.5431], // Zhongxiao Fuxing
      [25.0413, 121.5516], // Zhongxiao Dunhua
      [25.0413, 121.5582], // Sun Yat-sen Memorial Hall
      [25.0412, 121.5652], // Taipei City Hall
      [25.0413, 121.5762], // Yongchun
      [25.0450, 121.5825], // Houshanpi
      [25.0503, 121.5933], // Kunyang
      [25.0528, 121.6067], // Nangang
      [25.0553, 121.6175], // Nangang Exhibition Center
    ],
  },
]

interface GroupMapProps {
  memberLocations: MemberLocation[]
  meetupPoints: MeetupPoint[]
  members: (TripMember & { profile: Profile })[]
  onMapClick: (lat: number, lng: number) => void
  onDeleteMeetup: (id: string) => void
  userId: string
  /** Dark mode flag — switches tile layers */
  isDark?: boolean
  /** Whether the MRT overlay is currently visible */
  mrtVisible?: boolean
  onSelectMember?: (member: TripMember & { profile: Profile }, location: MemberLocation) => void
  centerCoords?: [number, number] | null
  zoom?: number
  /** User-saved DB places */
  savedPlaces?: SavedPlace[]
  /** ID of the focused saved-place → fly map to it */
  focusedPlaceId?: string | null
  /** ID of the focused dataset place → fly map to it */
  focusedDatasetPlaceId?: string | null
  /** Called when the user clicks a saved-place marker → highlight sidebar item */
  onSavedPlaceMarkerClick?: (id: string) => void
  /** Called when the user clicks a dataset marker → highlight sidebar item */
  onDatasetPlaceMarkerClick?: (id: string) => void
  /** Called when user clicks "Add to Trip" inside a dataset popup */
  onAddToTrip?: (place: TaiwanPlace) => void
  /** Map display language */
  mapLanguage?: 'en' | 'zh'
}

// ─────────────────────────────────────────────────────────────────────────────
// Static colour maps (module-level — no re-allocation per render)
// ─────────────────────────────────────────────────────────────────────────────

const CAT_COLOR: Record<string, string> = {
  attraction:        '#3b82f6',
  food:              '#f97316',
  cafe:              '#a16207',
  shopping:          '#8b5cf6',
  night_market:      '#ec4899',
  nature:            '#22c55e',
  museum:            '#0ea5e9',
  temple:            '#ef4444',
  photo_spot:        '#f59e0b',
  transit:           '#64748b',
  accommodation:     '#14b8a6',
  hotel:             '#14b8a6',
  convenience_store: '#6366f1',
  other:             '#94a3b8',
}

const CAT_EMOJI: Record<string, string> = {
  attraction:        '🏯',
  food:              '🍜',
  cafe:              '☕',
  shopping:          '🛍️',
  night_market:      '🏮',
  nature:            '🌿',
  museum:            '🏛️',
  temple:            '⛩️',
  photo_spot:        '📸',
  transit:           '🚆',
  accommodation:     '🏨',
  hotel:             '🏨',
  convenience_store: '🏪',
  other:             '📍',
}

const PRIORITY_LABEL: Record<string, string> = {
  must_visit:  '⭐ Must Visit',
  high:        '🔥 High Priority',
  recommended: '📌 Recommended',
  optional:    '📎 Optional',
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers: icons & popup HTML
// ─────────────────────────────────────────────────────────────────────────────

function buildPinIcon(L: typeof import('leaflet'), color: string, emoji: string, focused = false) {
  const size   = focused ? 42 : 36
  const border = focused ? '3px solid white' : '2.5px solid white'
  const shadow = focused
    ? `0 3px 14px rgba(0,0,0,.35), 0 0 0 3px ${color}55`
    : '0 2px 10px rgba(0,0,0,.25)'

  return L.divIcon({
    html: `
      <div style="position:relative;width:${size}px;height:${size}px">
        <div style="
          background:${color};
          width:${size}px;height:${size}px;
          border-radius:50% 50% 50% 0;
          transform:rotate(-45deg);
          border:${border};
          box-shadow:${shadow};
          transition:all .2s;
        "></div>
        <span style="
          position:absolute;top:50%;left:50%;
          transform:translate(-50%,-60%);
          font-size:${focused ? 16 : 14}px;
          line-height:1;pointer-events:none;
        ">${emoji}</span>
      </div>
    `,
    className: '',
    iconSize:   [size, size],
    iconAnchor: [size / 2, size],
  })
}

function savedPlacePopupHtml(place: SavedPlace): string {
  const color  = CAT_COLOR[place.category]  ?? '#94a3b8'
  const emoji  = CAT_EMOJI[place.category]  ?? '📍'
  const priLbl = PRIORITY_LABEL[place.priority] ?? '📎 Optional'

  return `
    <div style="font-family:Inter,system-ui,sans-serif;min-width:180px;max-width:240px">
      <div style="font-size:14px;font-weight:800;color:#0f172a;margin-bottom:4px">${place.name}</div>
      <div style="display:flex;align-items:center;gap:4px;margin-bottom:6px">
        <span style="
          display:inline-flex;align-items:center;gap:4px;
          background:${color}18;color:${color};
          font-size:10px;font-weight:700;
          padding:2px 8px;border-radius:999px;
          border:1px solid ${color}33;
        ">${emoji} ${place.category.replace(/_/g,' ')}</span>
        <span style="font-size:10px;color:#94a3b8;font-weight:600">${priLbl}</span>
      </div>
      ${place.address ? `<div style="font-size:10px;color:#94a3b8;margin-bottom:8px">${place.address}</div>` : ''}
      <button data-saved-id="${place.id}" style="
        width:100%;padding:7px 0;
        background:linear-gradient(to right,#3b82f6,#06b6d4);
        color:white;font-size:11px;font-weight:700;
        border:none;border-radius:10px;cursor:pointer;
      ">📍 Center Map</button>
    </div>
  `
}

function datasetPlacePopupHtml(place: TaiwanPlace): string {
  const color   = CAT_COLOR[place.category]  ?? '#94a3b8'
  const emoji   = CAT_EMOJI[place.category]  ?? '📍'
  const address = getAddressString(place)
  const priLbl  = PRIORITY_LABEL[
    place.priority === 'must_visit' ? 'must_visit'
    : place.priority === 'recommended' ? 'recommended' : 'optional'
  ] ?? ''

  return `
    <div style="font-family:Inter,system-ui,sans-serif;min-width:200px;max-width:280px">
      <div style="font-size:14px;font-weight:800;color:#0f172a;margin-bottom:4px;line-height:1.2">${place.name}</div>
      <div style="display:flex;flex-wrap:wrap;gap:3px;margin-bottom:6px">
        <span style="
          display:inline-flex;align-items:center;gap:4px;
          background:${color}18;color:${color};
          font-size:10px;font-weight:700;
          padding:2px 8px;border-radius:999px;
          border:1px solid ${color}33;
        ">${emoji} ${place.category.replace(/_/g,' ')}</span>
        <span style="font-size:10px;color:#64748b;font-weight:600;padding:2px 8px;background:#f1f5f9;border-radius:999px">${priLbl}</span>
      </div>
      ${place.district
        ? `<div style="font-size:10px;color:#64748b;font-weight:600;margin-bottom:2px">📍 ${place.district} · ${place.city}</div>`
        : `<div style="font-size:10px;color:#64748b;margin-bottom:2px">📍 ${place.city}</div>`
      }
      ${place.estimatedVisitMinutes ? `<div style="font-size:10px;color:#94a3b8;margin-bottom:4px">⏱ ~${place.estimatedVisitMinutes} min visit</div>` : ''}
      ${place.description ? `<div style="font-size:10px;color:#64748b;margin-bottom:8px;line-height:1.5;font-style:italic">"${place.description}"</div>` : ''}
      <div style="display:flex;gap:5px;margin-top:6px">
        <button data-dataset-add="${place.id}" style="
          flex:1;padding:7px 0;
          background:linear-gradient(to right,#3b82f6,#06b6d4);
          color:white;font-size:10px;font-weight:700;
          border:none;border-radius:8px;cursor:pointer;
        ">+ Add to Trip</button>
        <button data-dataset-center="${place.id}" style="
          flex:1;padding:7px 0;
          background:#f1f5f9;
          color:#374151;font-size:10px;font-weight:700;
          border:1px solid #e2e8f0;border-radius:8px;cursor:pointer;
        ">🔍 Details</button>
      </div>
    </div>
  `
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export default function GroupMap({
  memberLocations,
  meetupPoints,
  members,
  onMapClick,
  onDeleteMeetup,
  userId,
  isDark = false,
  mrtVisible = false,
  onSelectMember,
  centerCoords,
  zoom,
  savedPlaces = [],
  focusedPlaceId     = null,
  focusedDatasetPlaceId = null,
  onSavedPlaceMarkerClick,
  onDatasetPlaceMarkerClick,
  onAddToTrip,
  mapLanguage = 'en',
}: GroupMapProps) {
  const mapRef            = useRef<HTMLDivElement>(null)
  const mapInstanceRef    = useRef<ReturnType<typeof import('leaflet')['map']> | null>(null)
  const tileLayerRef      = useRef<any>(null)

  // Marker refs — one map per entity type, keyed by string ID
  const memberMarkersRef  = useRef<Map<string, any>>(new Map())
  const meetupMarkersRef  = useRef<Map<string, any>>(new Map())
  // User saved places (from DB)
  const placesClusterRef  = useRef<any>(null)
  const placesMarkersRef  = useRef<Map<string, any>>(new Map())
  // Static Taiwan dataset places
  const datasetClusterRef = useRef<any>(null)
  const datasetMarkersRef = useRef<Map<string, any>>(new Map())
  // MRT transit overlay
  const mrtLayerRef       = useRef<any>(null)

  // Stable callback refs — prevents effects re-running when callbacks change
  const onAddToTripRef            = useRef(onAddToTrip)
  const onSavedClickRef           = useRef(onSavedPlaceMarkerClick)
  const onDatasetClickRef         = useRef(onDatasetPlaceMarkerClick)
  const onMapClickRef             = useRef(onMapClick)

  useEffect(() => { onAddToTripRef.current    = onAddToTrip              }, [onAddToTrip])
  useEffect(() => { onSavedClickRef.current   = onSavedPlaceMarkerClick  }, [onSavedPlaceMarkerClick])
  useEffect(() => { onDatasetClickRef.current = onDatasetPlaceMarkerClick }, [onDatasetPlaceMarkerClick])
  useEffect(() => { onMapClickRef.current     = onMapClick               }, [onMapClick])

  // ── Popup button delegation (handles dynamic HTML inside Leaflet popups) ────
  useEffect(() => {
    const handle = (e: MouseEvent) => {
      const target = e.target as HTMLElement

      const savedId = target.getAttribute('data-saved-id')
      if (savedId) {
        onSavedClickRef.current?.(savedId)
        const marker = placesMarkersRef.current.get(savedId)
        if (marker && mapInstanceRef.current) {
          mapInstanceRef.current.flyTo(marker.getLatLng(), 17, { duration: 0.6 })
        }
        return
      }

      const addId = target.getAttribute('data-dataset-add')
      if (addId) {
        const place = taiwanPlaces.find(p => p.id === addId)
        if (place) onAddToTripRef.current?.(place)
        return
      }

      const centerId = target.getAttribute('data-dataset-center')
      if (centerId) {
        onDatasetClickRef.current?.(centerId)
        const marker = datasetMarkersRef.current.get(centerId)
        if (marker && mapInstanceRef.current) {
          mapInstanceRef.current.flyTo(marker.getLatLng(), 17, { duration: 0.6 })
        }
        return
      }
    }
    document.addEventListener('click', handle)
    return () => document.removeEventListener('click', handle)
  }, [])

  // ── Map initialisation (runs once) ───────────────────────────────────────
  useEffect(() => {
    if (typeof window === 'undefined') return
    let cancelled = false

    const init = async () => {
      const L = (await import('leaflet')).default
      if (cancelled || !mapRef.current || mapInstanceRef.current) return

      // Fix default Leaflet icon CDN references
      delete (L.Icon.Default.prototype as any)._getIconUrl
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
        iconUrl:       'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
        shadowUrl:     'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
      })

      const map = L.map(mapRef.current, {
        center:      [25.0329, 121.5654],
        zoom:        13,
        zoomControl: true,
      })

      // ── Tile layer: EN = ESRI Gray Canvas (English only for main cities/districts),
      //               ZH = Carto Voyager (Chinese + pinyin labels)
      if (mapLanguage === 'zh') {
        const ZH_URL  = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'
        const ZH_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
        tileLayerRef.current = L.tileLayer(ZH_URL, {
          attribution: ZH_ATTR,
          maxZoom:     20,
          subdomains:  'abcd',
        }).addTo(map)
      } else {
        const baseName = isDark ? 'World_Dark_Gray_Base' : 'World_Light_Gray_Base'
        const refName  = isDark ? 'World_Dark_Gray_Reference' : 'World_Light_Gray_Reference'
        const baseLayer = L.tileLayer(
          `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${baseName}/MapServer/tile/{z}/{y}/{x}`,
          { maxZoom: 19, maxNativeZoom: 16, attribution: 'Tiles &copy; Esri' }
        )
        const refLayer = L.tileLayer(
          `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${refName}/MapServer/tile/{z}/{y}/{x}`,
          { maxZoom: 19, maxNativeZoom: 16, attribution: 'Tiles &copy; Esri' }
        )
        tileLayerRef.current = L.layerGroup([baseLayer, refLayer]).addTo(map)
      }

      // Map click listener — registered once
      map.on('click', (e: any) => onMapClickRef.current(e.latlng.lat, e.latlng.lng))

      mapInstanceRef.current = map

      // ── Import markercluster ──────────────────────────────────────────────
      await import('leaflet.markercluster')
      if (!document.getElementById('mc-css')) {
        const l1 = document.createElement('link'); l1.id = 'mc-css'; l1.rel = 'stylesheet'
        l1.href = 'https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css'
        document.head.appendChild(l1)
        const l2 = document.createElement('link'); l2.id = 'mc-css-def'; l2.rel = 'stylesheet'
        l2.href = 'https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.Default.css'
        document.head.appendChild(l2)
      }

      // ── Dataset cluster ───────────────────────────────────────────────────
      const datasetCluster = (L as any).markerClusterGroup({
        showCoverageOnHover:     false,
        maxClusterRadius:        60,
        spiderfyOnMaxZoom:       true,
        disableClusteringAtZoom: 16,
        iconCreateFunction: (cluster: any) => {
          const count = cluster.getChildCount()
          const size  = count >= 20 ? 48 : count >= 10 ? 42 : 36
          return L.divIcon({
            html: `<div style="
              width:${size}px;height:${size}px;border-radius:50%;
              background:linear-gradient(135deg,#3b82f6,#06b6d4);
              display:flex;align-items:center;justify-content:center;
              color:white;font-weight:800;font-size:${size > 40 ? 13 : 11}px;
              border:2.5px solid white;
              box-shadow:0 2px 10px rgba(59,130,246,.4);
              font-family:Inter,sans-serif;
            ">${count}</div>`,
            className: '',
            iconSize:  [size, size],
          })
        },
      })

      taiwanPlaces.forEach(place => {
        const color  = CAT_COLOR[place.category] ?? '#94a3b8'
        const emoji  = CAT_EMOJI[place.category] ?? '📍'
        const marker = L.marker([place.coordinates.lat, place.coordinates.lng], {
          icon: buildPinIcon(L, color, emoji, false),
        })
        marker.bindPopup(datasetPlacePopupHtml(place), { maxWidth: 300, className: 'taisync-popup' })
        marker.on('click', () => {
          onDatasetClickRef.current?.(place.id)
        })
        datasetCluster.addLayer(marker)
        datasetMarkersRef.current.set(place.id, marker)
      })

      map.addLayer(datasetCluster)
      datasetClusterRef.current = datasetCluster

      // ── Saved places cluster ──────────────────────────────────────────────
      const placesCluster = (L as any).markerClusterGroup({
        showCoverageOnHover:     false,
        maxClusterRadius:        50,
        disableClusteringAtZoom: 15,
        iconCreateFunction: (cluster: any) => {
          const count = cluster.getChildCount()
          return L.divIcon({
            html: `<div style="
              width:40px;height:40px;border-radius:50%;
              background:linear-gradient(135deg,#8b5cf6,#ec4899);
              display:flex;align-items:center;justify-content:center;
              color:white;font-weight:800;font-size:12px;
              border:2.5px solid white;
              box-shadow:0 2px 10px rgba(139,92,246,.4);
              font-family:Inter,sans-serif;
            ">${count}</div>`,
            className: '',
            iconSize:  [40, 40],
          })
        },
      })
      map.addLayer(placesCluster)
      placesClusterRef.current = placesCluster

      // ── MRT Transit overlay (built once, never recreated) ─────────────────
      const mrtLayer = L.layerGroup()
      MRT_LINES.forEach(line => {
        L.polyline(line.coords, {
          color:       line.color,
          weight:      5,
          opacity:     0.85,
          dashArray:   undefined,
          lineCap:     'round',
          lineJoin:    'round',
        })
          .bindTooltip(line.name, { sticky: true, className: 'mrt-tooltip' })
          .addTo(mrtLayer)
      })
      mrtLayerRef.current = mrtLayer
      // MRT starts hidden — page component controls visibility
    }

    init()

    return () => {
      cancelled = true
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current    = null
        placesClusterRef.current  = null
        datasetClusterRef.current = null
        mrtLayerRef.current       = null
        placesMarkersRef.current.clear()
        datasetMarkersRef.current.clear()
        memberMarkersRef.current.clear()
        meetupMarkersRef.current.clear()
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ── Map language switcher effect ─────────────────────────────────────────
  useEffect(() => {
    if (!mapInstanceRef.current || !tileLayerRef.current) return

    // Remove existing layer
    mapInstanceRef.current.removeLayer(tileLayerRef.current)

    import('leaflet').then((LModule) => {
      const L = LModule.default
      if (!mapInstanceRef.current) return

      if (mapLanguage === 'zh') {
        const ZH_URL  = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'
        const ZH_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
        tileLayerRef.current = L.tileLayer(ZH_URL, {
          attribution: ZH_ATTR,
          maxZoom:     20,
          subdomains:  'abcd',
        }).addTo(mapInstanceRef.current!)
      } else {
        const baseName = isDark ? 'World_Dark_Gray_Base' : 'World_Light_Gray_Base'
        const refName  = isDark ? 'World_Dark_Gray_Reference' : 'World_Light_Gray_Reference'
        const baseLayer = L.tileLayer(
          `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${baseName}/MapServer/tile/{z}/{y}/{x}`,
          { maxZoom: 19, maxNativeZoom: 16, attribution: 'Tiles &copy; Esri' }
        )
        const refLayer = L.tileLayer(
          `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${refName}/MapServer/tile/{z}/{y}/{x}`,
          { maxZoom: 19, maxNativeZoom: 16, attribution: 'Tiles &copy; Esri' }
        )
        tileLayerRef.current = L.layerGroup([baseLayer, refLayer]).addTo(mapInstanceRef.current!)
      }
    })
  }, [mapLanguage, isDark])

  // ── Member location markers (incremental) ────────────────────────────────
  useEffect(() => {
    if (!mapInstanceRef.current) return
    let cancelled = false

    const update = async () => {
      const L = (await import('leaflet')).default
      if (cancelled || !mapInstanceRef.current) return

      const currentIds = new Set(memberLocations.map(l => l.user_id))

      // Remove stale markers
      memberMarkersRef.current.forEach((marker, id) => {
        if (!currentIds.has(id)) {
          marker.remove()
          memberMarkersRef.current.delete(id)
        }
      })

      memberLocations.forEach(loc => {
        const member = members.find(m => m.user_id === loc.user_id)
        if (!member) return

        const isMe    = loc.user_id === userId
        const name    = member.profile?.full_name?.split(' ')[0] ?? 'Member'
        const online  = member.profile?.is_online
        const updated = new Date(loc.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

        const icon = L.divIcon({
          html: `
            <div style="
              background:${isMe ? '#0ea5e9' : '#6366f1'};
              width:40px;height:40px;border-radius:50%;
              border:3px solid white;
              box-shadow:0 2px 10px rgba(0,0,0,.3)${isMe ? ',0 0 0 4px rgba(14,165,233,.3)' : ''};
              display:flex;align-items:center;justify-content:center;
              font-weight:800;font-size:15px;color:white;
              font-family:Inter,sans-serif;
              position:relative;
            ">
              ${name[0].toUpperCase()}
              ${online ? `<div style="position:absolute;bottom:1px;right:1px;width:8px;height:8px;border-radius:50%;background:#22c55e;border:1.5px solid white"></div>` : ''}
            </div>
          `,
          className:  '',
          iconSize:   [40, 40],
          iconAnchor: [20, 20],
        })

        const popupHtml = `
          <div style="font-family:Inter,system-ui,sans-serif;min-width:170px">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
              <div style="
                width:36px;height:36px;border-radius:50%;
                background:${isMe ? '#0ea5e9' : '#6366f1'};
                display:flex;align-items:center;justify-content:center;
                color:white;font-weight:800;font-size:14px;flex-shrink:0;
              ">${name[0].toUpperCase()}</div>
              <div>
                <div style="font-weight:800;font-size:13px;color:#0f172a">${member.profile?.full_name ?? name}</div>
                <div style="font-size:10px;color:${online ? '#22c55e' : '#94a3b8'};font-weight:700">${online ? '🟢 Online' : '⚫ Offline'}</div>
              </div>
            </div>
            <div style="background:#f8fafc;border-radius:8px;padding:6px 8px;font-size:10px;color:#64748b">
              <div style="margin-bottom:2px"><b>Updated:</b> ${updated}</div>
              <div><b>Position:</b> ${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}</div>
            </div>
          </div>
        `

        const existing = memberMarkersRef.current.get(loc.user_id)
        if (existing) {
          // Update position and popup in place
          existing.setLatLng([loc.latitude, loc.longitude])
          existing.setIcon(icon)
          existing.setPopupContent(popupHtml)
        } else {
          const marker = L.marker([loc.latitude, loc.longitude], { icon })
            .addTo(mapInstanceRef.current!)
            .bindPopup(popupHtml, { maxWidth: 240 })
          marker.on('click', () => {
            if (onSelectMember) onSelectMember(member, loc)
          })
          memberMarkersRef.current.set(loc.user_id, marker)
        }
      })
    }

    update()
    return () => { cancelled = true }
  }, [memberLocations, members, userId, onSelectMember])

  // ── Meetup markers (incremental) ─────────────────────────────────────────
  useEffect(() => {
    if (!mapInstanceRef.current) return
    let cancelled = false

    const update = async () => {
      const L = (await import('leaflet')).default
      if (cancelled || !mapInstanceRef.current) return

      const currentIds = new Set(meetupPoints.map(p => p.id))

      // Remove stale
      meetupMarkersRef.current.forEach((marker, id) => {
        if (!currentIds.has(id)) {
          marker.remove()
          meetupMarkersRef.current.delete(id)
        }
      })

      meetupPoints.forEach(point => {
        if (meetupMarkersRef.current.has(point.id)) return // already exists

        const icon = L.divIcon({
          html: `
            <div style="position:relative;width:36px;height:36px">
              <div style="
                background:#ef4444;width:36px;height:36px;
                border-radius:50% 50% 50% 0;
                transform:rotate(-45deg);
                border:3px solid white;
                box-shadow:0 3px 12px rgba(239,68,68,.4);
              "></div>
              <span style="position:absolute;top:50%;left:50%;transform:translate(-50%,-60%);font-size:14px">📍</span>
            </div>
          `,
          className:  '',
          iconSize:   [36, 36],
          iconAnchor: [18, 36],
        })

        const marker = L.marker([point.latitude, point.longitude], { icon })
          .addTo(mapInstanceRef.current!)
          .bindPopup(`
            <div style="font-family:Inter,system-ui,sans-serif">
              <strong style="font-size:13px">${point.title}</strong>
              ${point.description ? `<div style="font-size:11px;color:#64748b;margin-top:4px">${point.description}</div>` : ''}
              <div style="font-size:10px;color:#94a3b8;margin-top:4px">Meetup Point</div>
            </div>
          `)

        meetupMarkersRef.current.set(point.id, marker)
      })
    }

    update()
    return () => { cancelled = true }
  }, [meetupPoints])

  // ── Saved places markers (incremental — user DB places) ──────────────────
  useEffect(() => {
    if (!mapInstanceRef.current || !placesClusterRef.current) return
    let cancelled = false

    const update = async () => {
      const L = (await import('leaflet')).default
      if (cancelled || !placesClusterRef.current) return

      const currentIds = new Set(
        savedPlaces.filter(p => p.latitude != null && p.longitude != null).map(p => p.id)
      )

      // Remove deleted
      placesMarkersRef.current.forEach((marker, id) => {
        if (!currentIds.has(id)) {
          placesClusterRef.current.removeLayer(marker)
          placesMarkersRef.current.delete(id)
        }
      })

      // Add new / update existing
      savedPlaces.forEach(place => {
        if (place.latitude == null || place.longitude == null) return

        const color  = CAT_COLOR[place.category]  ?? '#94a3b8'
        const emoji  = CAT_EMOJI[place.category]  ?? '📍'
        const isFoc  = focusedPlaceId === place.id

        if (placesMarkersRef.current.has(place.id)) {
          // Update icon only if focus state changed — avoid needless DOM work
          const existing = placesMarkersRef.current.get(place.id)
          existing.setIcon(buildPinIcon(L, color, emoji, isFoc))
          existing.setPopupContent(savedPlacePopupHtml(place))
          return
        }

        const marker = L.marker([place.latitude!, place.longitude!], {
          icon: buildPinIcon(L, color, emoji, isFoc),
        }).bindPopup(savedPlacePopupHtml(place), { maxWidth: 260 })

        marker.on('click', () => {
          onSavedClickRef.current?.(place.id)
        })

        placesClusterRef.current.addLayer(marker)
        placesMarkersRef.current.set(place.id, marker)
      })
    }

    update()
    return () => { cancelled = true }
  }, [savedPlaces, focusedPlaceId])

  // ── Fly to focused saved place ───────────────────────────────────────────
  useEffect(() => {
    if (!focusedPlaceId || !mapInstanceRef.current) return
    const marker = placesMarkersRef.current.get(focusedPlaceId)
    if (!marker) return
    mapInstanceRef.current.flyTo(marker.getLatLng(), 17, { duration: 0.8 })
    setTimeout(() => {
      placesClusterRef.current?.zoomToShowLayer(marker, () => marker.openPopup())
    }, 800)
  }, [focusedPlaceId])

  // ── Fly to focused dataset place ─────────────────────────────────────────
  useEffect(() => {
    if (!focusedDatasetPlaceId || !mapInstanceRef.current) return
    const marker = datasetMarkersRef.current.get(focusedDatasetPlaceId)
    if (!marker) return
    mapInstanceRef.current.flyTo(marker.getLatLng(), 17, { duration: 0.8 })
    setTimeout(() => {
      datasetClusterRef.current?.zoomToShowLayer(marker, () => marker.openPopup())
    }, 800)
  }, [focusedDatasetPlaceId])

  // ── Manual center / zoom ─────────────────────────────────────────────────
  useEffect(() => {
    if (mapInstanceRef.current && centerCoords) {
      mapInstanceRef.current.setView(centerCoords, zoom ?? 15, { animate: true })
    }
  }, [centerCoords, zoom])

  return <div ref={mapRef} className="w-full h-full" />
}