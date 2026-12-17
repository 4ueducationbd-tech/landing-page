import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  geoDistance,
  geoGraticule10,
  geoInterpolate,
  geoMercator,
  geoOrthographic,
  geoPath,
} from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import countriesAtlas from 'world-atlas/countries-110m.json';
import {
  Compass,
  Globe,
  Map as MapIcon,
  MapPin,
  Plane,
  Plus,
  Minus,
  RotateCcw,
  Building2,
  MessageCircle,
  ArrowRight,
  Wallet,
} from 'lucide-react';
import { UNIVERSITIES } from '../data/universities';
import { useCurrency } from '../lib/currencyContext';
import { WHATSAPP_COUNSELOR_URL } from '../config/languages';
import type { Language } from '../types/admissions';

interface DepartureHub {
  id: string;
  label: string;
  shortName: string;
  countryIsoNumeric: string;
  coords: [number, number]; // [lon, lat]
}

interface MalaysiaDestination {
  id: string;
  name: string;
  stateLabel: string;
  coords: [number, number]; // [lon, lat]
  uniCityKey?: string;
  livingMinUsd: number;
  livingMaxUsd: number;
}

const DEPARTURE_HUBS: DepartureHub[] = [
  {
    id: 'dhaka',
    label: 'Dhaka, Bangladesh',
    shortName: 'Dhaka',
    countryIsoNumeric: '050',
    coords: [90.4125, 23.8103],
  },
  {
    id: 'khulna',
    label: 'Khulna, Bangladesh',
    shortName: 'Khulna',
    countryIsoNumeric: '050',
    coords: [89.5403, 22.8456],
  },
  {
    id: 'chattogram',
    label: 'Chattogram, Bangladesh',
    shortName: 'Chattogram',
    countryIsoNumeric: '050',
    coords: [91.8325, 22.3569],
  },
  {
    id: 'kolkata',
    label: 'Kolkata, India',
    shortName: 'Kolkata',
    countryIsoNumeric: '356',
    coords: [88.3639, 22.5726],
  },
  {
    id: 'delhi',
    label: 'New Delhi, India',
    shortName: 'New Delhi',
    countryIsoNumeric: '356',
    coords: [77.209, 28.6139],
  },
  {
    id: 'chennai',
    label: 'Chennai, India',
    shortName: 'Chennai',
    countryIsoNumeric: '356',
    coords: [80.2707, 13.0827],
  },
  {
    id: 'karachi',
    label: 'Karachi, Pakistan',
    shortName: 'Karachi',
    countryIsoNumeric: '586',
    coords: [67.0011, 24.8607],
  },
  {
    id: 'islamabad',
    label: 'Islamabad, Pakistan',
    shortName: 'Islamabad',
    countryIsoNumeric: '586',
    coords: [73.0479, 33.6844],
  },
  {
    id: 'kathmandu',
    label: 'Kathmandu, Nepal',
    shortName: 'Kathmandu',
    countryIsoNumeric: '524',
    coords: [85.324, 27.7172],
  },
  {
    id: 'jakarta',
    label: 'Jakarta, Indonesia',
    shortName: 'Jakarta',
    countryIsoNumeric: '360',
    coords: [106.8456, -6.2088],
  },
  {
    id: 'beijing',
    label: 'Beijing, China',
    shortName: 'Beijing',
    countryIsoNumeric: '156',
    coords: [116.4074, 39.9042],
  },
  {
    id: 'tokyo',
    label: 'Tokyo, Japan',
    shortName: 'Tokyo',
    countryIsoNumeric: '392',
    coords: [139.6503, 35.6762],
  },
];

const MALAYSIA_DESTINATIONS: MalaysiaDestination[] = [
  {
    id: 'kl',
    name: 'Kuala Lumpur',
    stateLabel: 'Federal Territory',
    coords: [101.6869, 3.139],
    uniCityKey: 'Kuala Lumpur',
    livingMinUsd: 380,
    livingMaxUsd: 620,
  },
  {
    id: 'shah-alam',
    name: 'Shah Alam',
    stateLabel: 'Selangor',
    coords: [101.5183, 3.0738],
    uniCityKey: 'Shah Alam',
    livingMinUsd: 320,
    livingMaxUsd: 520,
  },
  {
    id: 'petaling-jaya',
    name: 'Petaling Jaya',
    stateLabel: 'Selangor',
    coords: [101.6067, 3.1073],
    uniCityKey: 'Petaling Jaya',
    livingMinUsd: 340,
    livingMaxUsd: 560,
  },
  {
    id: 'subang-jaya',
    name: 'Subang Jaya',
    stateLabel: 'Selangor',
    coords: [101.5851, 3.0567],
    uniCityKey: 'Subang Jaya',
    livingMinUsd: 350,
    livingMaxUsd: 580,
  },
  {
    id: 'cyberjaya',
    name: 'Cyberjaya',
    stateLabel: 'Selangor Tech Hub',
    coords: [101.6532, 2.9213],
    uniCityKey: 'Cyberjaya',
    livingMinUsd: 320,
    livingMaxUsd: 510,
  },
  {
    id: 'putrajaya',
    name: 'Putrajaya',
    stateLabel: 'Federal Administrative Hub',
    coords: [101.6964, 2.9264],
    uniCityKey: 'Putrajaya',
    livingMinUsd: 320,
    livingMaxUsd: 500,
  },
  {
    id: 'nilai',
    name: 'Nilai',
    stateLabel: 'Negeri Sembilan',
    coords: [101.7972, 2.8141],
    uniCityKey: 'Nilai',
    livingMinUsd: 270,
    livingMaxUsd: 430,
  },
  {
    id: 'johor-bahru',
    name: 'Johor Bahru',
    stateLabel: 'Johor',
    coords: [103.7414, 1.4927],
    uniCityKey: 'Johor Bahru',
    livingMinUsd: 290,
    livingMaxUsd: 470,
  },
  {
    id: 'penang',
    name: 'George Town (Penang)',
    stateLabel: 'Penang',
    coords: [100.3327, 5.4141],
    livingMinUsd: 300,
    livingMaxUsd: 490,
  },
  {
    id: 'melaka',
    name: 'Malacca',
    stateLabel: 'Melaka',
    coords: [102.2501, 2.1896],
    livingMinUsd: 260,
    livingMaxUsd: 420,
  },
  {
    id: 'ipoh',
    name: 'Ipoh',
    stateLabel: 'Perak',
    coords: [101.0901, 4.5975],
    livingMinUsd: 250,
    livingMaxUsd: 400,
  },
  {
    id: 'kuching',
    name: 'Kuching',
    stateLabel: 'Sarawak (East Malaysia)',
    coords: [110.3592, 1.5533],
    uniCityKey: 'Kuching',
    livingMinUsd: 260,
    livingMaxUsd: 430,
  },
  {
    id: 'kota-kinabalu',
    name: 'Kota Kinabalu',
    stateLabel: 'Sabah (East Malaysia)',
    coords: [116.0735, 5.9804],
    livingMinUsd: 280,
    livingMaxUsd: 450,
  },
];

function inferDefaultDepartureId(lang: Language): string {
  if (lang === 'bn') return 'dhaka';
  if (lang === 'hi') return 'delhi';
  if (lang === 'ta') return 'chennai';
  if (lang === 'ur') return 'karachi';
  if (lang === 'ja') return 'tokyo';
  if (lang === 'zh') return 'beijing';
  if (lang === 'ms') return 'jakarta';
  return 'dhaka';
}

function haversineKm(a: [number, number], b: [number, number]): number {
  const rad = geoDistance(a, b);
  return Math.round(rad * 6371);
}

interface ExploreMalaysiaMapProps {
  language: Language;
  onSelectCityUniversities: (city: string) => void;
}

const SVG_W = 640;
const SVG_H = 500;

export const ExploreMalaysiaMap: React.FC<ExploreMalaysiaMapProps> = ({
  language,
  onSelectCityUniversities,
}) => {
  const { t } = useTranslation();
  const { formatBand } = useCurrency();

  const [departureId, setDepartureId] = useState<string>(() =>
    inferDefaultDepartureId(language)
  );
  const userPickedDepartureRef = useRef(false);

  useEffect(() => {
    if (!userPickedDepartureRef.current) {
      setDepartureId(inferDefaultDepartureId(language));
    }
  }, [language]);
  const [destinationId, setDestinationId] = useState<string>('shah-alam');
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [zoomFactor, setZoomFactor] = useState<number>(1);
  // Center globe facing South/Southeast Asia corridor [lon, lat] -> rotate [-lon, -lat]
  const [rotation, setRotation] = useState<[number, number, number]>([-96, -12, 0]);
  const [hoveredCityId, setHoveredCityId] = useState<string | null>(null);

  const dragRef = useRef<{
    active: boolean;
    x: number;
    y: number;
    rot: [number, number, number];
  } | null>(null);

  const departure =
    DEPARTURE_HUBS.find((d) => d.id === departureId) || DEPARTURE_HUBS[0];
  const destination =
    MALAYSIA_DESTINATIONS.find((m) => m.id === destinationId) ||
    MALAYSIA_DESTINATIONS[0];

  // Parse TopoJSON countries once
  const countriesGeo = useMemo(() => {
    const topo = countriesAtlas as unknown as Topology<{
      countries: GeometryCollection;
    }>;
    return feature(topo, topo.objects.countries);
  }, []);

  // Build great-circle arc points between departure and selected Malaysia destination
  const arcCoords = useMemo(() => {
    const interp = geoInterpolate(departure.coords, destination.coords);
    const steps = 42;
    const pts: [number, number][] = [];
    for (let i = 0; i <= steps; i += 1) {
      pts.push(interp(i / steps));
    }
    return pts;
  }, [departure.coords, destination.coords]);

  const distanceKm = useMemo(
    () => haversineKm(departure.coords, destination.coords),
    [departure.coords, destination.coords]
  );

  const flightDuration = useMemo(() => {
    // Realistic jet cruising estimate (~810 km/h + 35 mins climb/approach)
    const totalMins = Math.max(55, Math.round((distanceKm / 810) * 60 + 35));
    return {
      hours: Math.floor(totalMins / 60),
      mins: totalMins % 60,
    };
  }, [distanceKm]);

  const cityUniversities = useMemo(() => {
    if (!destination.uniCityKey) return [];
    return UNIVERSITIES.filter(
      (u) =>
        u.country === 'Malaysia' &&
        !u.isTodo &&
        u.city === destination.uniCityKey
    );
  }, [destination.uniCityKey]);

  const activeProjection = useMemo(() => {
    if (viewMode === '3d') {
      return geoOrthographic()
        .scale(225 * zoomFactor)
        .translate([SVG_W / 2, SVG_H / 2])
        .rotate(rotation)
        .clipAngle(90);
    }
    // 2D Flight corridor zoomed nicely between departure and Malaysia, or focused closer as user zooms in
    const midLon = (departure.coords[0] + destination.coords[0]) / 2;
    const midLat = (departure.coords[1] + destination.coords[1]) / 2;
    const centerLon = zoomFactor > 1.35 ? 105.5 : midLon;
    const centerLat = zoomFactor > 1.35 ? 3.5 : midLat;
    return geoMercator()
      .center([centerLon, centerLat])
      .scale(520 * zoomFactor)
      .translate([SVG_W / 2, SVG_H / 2]);
  }, [viewMode, zoomFactor, rotation, departure.coords, destination.coords]);

  const pathGenerator = useMemo(
    () => geoPath().projection(activeProjection),
    [activeProjection]
  );

  const graticulePath = useMemo(
    () => pathGenerator(geoGraticule10()) || '',
    [pathGenerator]
  );

  const arcPath = useMemo(() => {
    return (
      pathGenerator({
        type: 'LineString',
        coordinates: arcCoords,
      }) || ''
    );
  }, [pathGenerator, arcCoords]);

  const isPointVisible = (coords: [number, number]): boolean => {
    if (viewMode === '2d') return true;
    const centerCoords: [number, number] = [-rotation[0], -rotation[1]];
    return geoDistance(coords, centerCoords) < Math.PI / 2 - 0.04;
  };

  const handleSelectDestination = (dest: MalaysiaDestination) => {
    setDestinationId(dest.id);
  };

  const handleResetView = () => {
    setZoomFactor(1);
    setRotation([-96, -12, 0]);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (viewMode !== '3d') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      x: e.clientX,
      y: e.clientY,
      rot: [...rotation] as [number, number, number],
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current?.active || viewMode !== '3d') return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    const sensitivity = 0.28 / zoomFactor;
    const nextLon = dragRef.current.rot[0] + dx * sensitivity;
    const nextLat = Math.max(-65, Math.min(65, dragRef.current.rot[1] - dy * sensitivity));
    setRotation([nextLon, nextLat, 0]);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragRef.current?.active) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released
      }
      dragRef.current = null;
    }
  };

  const depProjected = activeProjection(departure.coords);
  const destProjected = activeProjection(destination.coords);
  const depVisible = isPointVisible(departure.coords);
  const destVisible = isPointVisible(destination.coords);

  return (
    <section
      id="explore-map"
      className="relative scroll-mt-20 py-14 sm:py-16 overflow-hidden bg-gradient-to-b from-[#040D21] via-[#071636] to-[#08204D] text-white border-b border-blue-950"
    >
      {/* Atmospheric subtle glows */}
      <div
        className="absolute inset-0 pointer-events-none opacity-45"
        style={{
          background:
            'radial-gradient(640px circle at 22% 30%, rgba(16, 185, 129, 0.16), transparent 65%), radial-gradient(680px circle at 78% 55%, rgba(249, 115, 22, 0.16), transparent 65%)',
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 space-y-7">
        {/* Section Heading */}
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-emerald-300">
            <Compass className="w-3.5 h-3.5 text-[#F97316]" />
            <span>{t('exploreMap.eyebrow')}</span>
          </div>
          <h2 className="font-display font-extrabold text-2xl sm:text-4xl text-white tracking-tight">
            {t('exploreMap.title')}
          </h2>
          <p className="text-sm sm:text-base text-blue-100/85 leading-relaxed">
            {t('exploreMap.subtitle')}
          </p>
        </div>

        {/* Two-Panel Interactive Explorer */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Panel: Plan Your Route + City Living & Partner Universities */}
          <div className="lg:col-span-5 neon-hover-dark rounded-2xl bg-[#0A193B]/85 backdrop-blur-md border border-blue-800/70 p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-2xl">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-bold text-base sm:text-lg text-white flex items-center gap-2">
                  <Plane className="w-4 h-4 text-[#F97316]" />
                  <span>{t('exploreMap.planRoute')}</span>
                </h3>
                <span className="px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-bold text-emerald-300 whitespace-nowrap">
                  {t('exploreMap.routeBadge', {
                    from: departure.shortName,
                    to: destination.name,
                  })}
                </span>
              </div>

              {/* Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-200/80">
                    {t('exploreMap.departureLabel')}
                  </span>
                  <select
                    value={departureId}
                    onChange={(e) => {
                      userPickedDepartureRef.current = true;
                      setDepartureId(e.target.value);
                    }}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#051029] border border-blue-700/70 focus:border-[#F97316] focus:outline-none text-xs sm:text-sm font-semibold text-white"
                  >
                    {DEPARTURE_HUBS.map((hub) => (
                      <option key={hub.id} value={hub.id}>
                        {hub.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-200/80">
                    {t('exploreMap.destinationLabel')}
                  </span>
                  <select
                    value={destinationId}
                    onChange={(e) => setDestinationId(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#051029] border border-blue-700/70 focus:border-[#F97316] focus:outline-none text-xs sm:text-sm font-semibold text-white"
                  >
                    {MALAYSIA_DESTINATIONS.map((city) => (
                      <option key={city.id} value={city.id}>
                        {city.name} · {city.stateLabel}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Distance + Flight Duration + Monthly Living Card */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#06122D] border border-emerald-500/35 p-3.5 space-y-1">
                  <div className="text-[11px] text-emerald-200/80">
                    {t('exploreMap.distanceLabel', { city: departure.shortName })}
                  </div>
                  <div className="font-mono-nums text-2xl font-extrabold text-emerald-300">
                    {distanceKm.toLocaleString()} km
                  </div>
                  <div className="text-[11px] text-blue-200/80 font-medium">
                    {t('exploreMap.flightTime', {
                      hours: flightDuration.hours,
                      mins: flightDuration.mins,
                    })}
                  </div>
                </div>

                <div className="rounded-xl bg-[#06122D] border border-blue-700/60 p-3.5 space-y-1">
                  <div className="text-[11px] text-blue-200/80 flex items-center gap-1">
                    <Wallet className="w-3 h-3 text-[#F97316] shrink-0" />
                    <span>{t('exploreMap.livingLabel')}</span>
                  </div>
                  <div className="font-mono-nums text-base sm:text-lg font-extrabold text-[#FDBA74]">
                    {formatBand(
                      destination.livingMinUsd,
                      destination.livingMaxUsd,
                      'monthly'
                    )}
                  </div>
                  <div className="text-[11px] text-blue-200/75">
                    {t('currency.perMonth')} · {t('currency.estimatedNote')}
                  </div>
                </div>
              </div>

              {/* Partner Campuses in Selected City */}
              <div className="rounded-xl bg-[#06122D]/90 border border-blue-800/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-[#F97316] shrink-0" />
                    <span>
                      {t('exploreMap.universitiesHere', {
                        city: destination.name,
                      })}
                    </span>
                  </div>
                  <span className="text-[11px] text-blue-200/80 font-medium">
                    {destination.stateLabel}
                  </span>
                </div>

                {cityUniversities.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {cityUniversities.map((uni) => (
                      <button
                        key={uni.id}
                        type="button"
                        onClick={() =>
                          onSelectCityUniversities(destination.uniCityKey!)
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[#0E2457] hover:bg-[#F97316] border border-blue-700/70 hover:border-[#FDBA74] text-[11px] font-semibold text-blue-50 hover:text-white transition-colors text-start"
                      >
                        {uni.name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-blue-100/75 leading-relaxed">
                    {t('exploreMap.noDirectUniNote')}
                  </p>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {destination.uniCityKey && cityUniversities.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onSelectCityUniversities(destination.uniCityKey!)
                  }
                  className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-md transition-colors whitespace-nowrap"
                >
                  <span>
                    {t('exploreMap.viewCityUniversities', {
                      city: destination.name,
                    })}
                  </span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180 shrink-0" />
                </button>
              )}

              <a
                href={`${WHATSAPP_COUNSELOR_URL}?text=${encodeURIComponent(
                  `Hello 4U Education! I am flying from ${departure.label} and want to explore study options in ${destination.name}, Malaysia.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#112A63] hover:bg-[#1D4ED8] border border-blue-600/60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 text-[#FDBA74] shrink-0" />
                <span>
                  {t('exploreMap.askCounselor', { city: destination.name })}
                </span>
              </a>
            </div>
          </div>

          {/* Right Panel: Interactive 3D Globe & 2D Malaysia Flight Map */}
          <div className="lg:col-span-7 neon-hover-dark rounded-2xl bg-[#071533]/90 backdrop-blur-md border border-blue-800/70 p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-2xl">
            {/* Map Top Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-emerald-400" />
                  <span>{t('exploreMap.interactiveGlobe')}</span>
                </span>
                <span className="hidden sm:inline text-[11px] text-blue-200/70">
                  · {t('exploreMap.distanceNote')}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {/* Mode Toggle: 3D Globe vs 2D Flight Map */}
                <div className="p-0.5 rounded-lg bg-[#040D21] border border-blue-800/80 inline-flex">
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('3d');
                      setZoomFactor(1);
                    }}
                    className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-bold inline-flex items-center gap-1 transition-colors ${
                      viewMode === '3d'
                        ? 'bg-[#F97316] text-white'
                        : 'text-blue-200 hover:text-white'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{t('exploreMap.mode3d')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('2d');
                      setZoomFactor(1);
                    }}
                    className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-bold inline-flex items-center gap-1 transition-colors ${
                      viewMode === '2d'
                        ? 'bg-[#F97316] text-white'
                        : 'text-blue-200 hover:text-white'
                    }`}
                  >
                    <MapIcon className="w-3.5 h-3.5" />
                    <span>{t('exploreMap.mode2d')}</span>
                  </button>
                </div>

                {/* Zoom Controls */}
                <button
                  type="button"
                  onClick={() => setZoomFactor((z) => Math.min(2.6, z + 0.3))}
                  aria-label={t('exploreMap.zoomIn')}
                  title={t('exploreMap.zoomIn')}
                  className="w-8 h-8 rounded-lg bg-[#040D21] border border-blue-800/80 hover:border-[#F97316] text-blue-100 flex items-center justify-center transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomFactor((z) => Math.max(0.8, z - 0.3))}
                  aria-label={t('exploreMap.zoomOut')}
                  title={t('exploreMap.zoomOut')}
                  className="w-8 h-8 rounded-lg bg-[#040D21] border border-blue-800/80 hover:border-[#F97316] text-blue-100 flex items-center justify-center transition-colors"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  aria-label={t('exploreMap.resetView')}
                  title={t('exploreMap.resetView')}
                  className="w-8 h-8 rounded-lg bg-[#040D21] border border-blue-800/80 hover:border-[#F97316] text-blue-100 flex items-center justify-center transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Interactive SVG Map / Globe Canvas */}
            <div className="relative rounded-xl bg-[#040C1E] border border-blue-900/70 overflow-hidden">
              <svg
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                className={`w-full h-[300px] sm:h-[360px] md:h-[400px] select-none touch-none ${
                  viewMode === '3d' ? 'cursor-grab active:cursor-grabbing' : ''
                }`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                role="img"
                aria-label={t('exploreMap.title')}
              >
                <defs>
                  <radialGradient id="globe-ocean" cx="42%" cy="38%" r="65%">
                    <stop offset="0%" stopColor="#123066" />
                    <stop offset="55%" stopColor="#08193D" />
                    <stop offset="100%" stopColor="#030A1A" />
                  </radialGradient>
                  <pattern
                    id="globe-dots"
                    width="10"
                    height="10"
                    patternUnits="userSpaceOnUse"
                  >
                    <circle cx="2" cy="2" r="0.85" fill="#10b981" opacity="0.22" />
                  </pattern>
                  <filter id="neon-glow" x="-40%" y="-40%" width="180%" height="180%">
                    <feGaussianBlur stdDeviation="3.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Globe Sphere or 2D Ocean Backdrop */}
                {viewMode === '3d' ? (
                  <>
                    <circle
                      cx={SVG_W / 2}
                      cy={SVG_H / 2}
                      r={225 * zoomFactor}
                      fill="url(#globe-ocean)"
                      stroke="rgba(56, 189, 248, 0.35)"
                      strokeWidth={1.5}
                    />
                    <circle
                      cx={SVG_W / 2}
                      cy={SVG_H / 2}
                      r={225 * zoomFactor}
                      fill="url(#globe-dots)"
                    />
                  </>
                ) : (
                  <rect
                    x={0}
                    y={0}
                    width={SVG_W}
                    height={SVG_H}
                    fill="url(#globe-ocean)"
                  />
                )}

                {/* Graticule Lat/Long Lines */}
                <path
                  d={graticulePath}
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.14)"
                  strokeWidth={0.7}
                />

                {/* World Landmasses (Malaysia highlighted in neon emerald!) */}
                <g>
                  {countriesGeo.features.map((feat, idx) => {
                    const idStr = String(feat.id ?? idx);
                    const isMalaysia = idStr === '458';
                    const isDepartureCountry =
                      idStr === departure.countryIsoNumeric;
                    const d = pathGenerator(feat);
                    if (!d) return null;
                    return (
                      <path
                        key={idStr + '-' + idx}
                        d={d}
                        fill={
                          isMalaysia
                            ? 'rgba(16, 185, 129, 0.48)'
                            : isDepartureCountry
                            ? 'rgba(249, 115, 22, 0.25)'
                            : 'rgba(30, 58, 138, 0.45)'
                        }
                        stroke={
                          isMalaysia
                            ? '#34d399'
                            : isDepartureCountry
                            ? 'rgba(251, 146, 60, 0.7)'
                            : 'rgba(59, 130, 246, 0.45)'
                        }
                        strokeWidth={isMalaysia ? 1.4 : 0.65}
                      />
                    );
                  })}
                </g>

                {/* Geodesic Flight Route Arc */}
                {arcPath && (
                  <>
                    <path
                      d={arcPath}
                      fill="none"
                      stroke="#F97316"
                      strokeWidth={3.5}
                      strokeOpacity={0.28}
                      filter="url(#neon-glow)"
                    />
                    <path
                      d={arcPath}
                      fill="none"
                      stroke="#FDBA74"
                      strokeWidth={1.8}
                      strokeDasharray="6 5"
                    />
                  </>
                )}

                {/* Departure City Pin */}
                {depVisible && depProjected && (
                  <g
                    transform={`translate(${depProjected[0]}, ${depProjected[1]})`}
                    pointerEvents="none"
                  >
                    <circle
                      r={7}
                      fill="rgba(56, 189, 248, 0.28)"
                      stroke="#38bdf8"
                      strokeWidth={1.5}
                    />
                    <circle r={3.2} fill="#e0f2fe" />
                    <text
                      y={-11}
                      textAnchor="middle"
                      className="fill-sky-200 text-[10px] font-bold"
                    >
                      {departure.shortName}
                    </text>
                  </g>
                )}

                {/* Interactive Malaysian Destination City Pins */}
                {MALAYSIA_DESTINATIONS.map((city) => {
                  if (!isPointVisible(city.coords)) return null;
                  const pt = activeProjection(city.coords);
                  if (!pt) return null;
                  const isActive = city.id === destination.id;
                  const isHovered = city.id === hoveredCityId;
                  return (
                    <g
                      key={city.id}
                      transform={`translate(${pt[0]}, ${pt[1]})`}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectDestination(city);
                      }}
                      onMouseEnter={() => setHoveredCityId(city.id)}
                      onMouseLeave={() => setHoveredCityId(null)}
                    >
                      {/* Accessible hit area */}
                      <circle r={11} fill="transparent" />
                      {isActive && (
                        <circle
                          r={10}
                          fill="rgba(249, 115, 22, 0.35)"
                          stroke="#F97316"
                          strokeWidth={1.4}
                          filter="url(#neon-glow)"
                        />
                      )}
                      <circle
                        r={isActive ? 5 : isHovered ? 4.5 : 3}
                        fill={isActive ? '#F97316' : '#34d399'}
                        stroke="#ffffff"
                        strokeWidth={isActive ? 1.5 : 0.9}
                      />
                      {(isActive || isHovered || viewMode === '2d') && (
                        <text
                          y={isActive ? -13 : 13}
                          textAnchor="middle"
                          className={`text-[10px] font-bold ${
                            isActive ? 'fill-[#FFEDD5]' : 'fill-emerald-200'
                          }`}
                          style={{
                            textShadow: '0 1px 4px rgba(0,0,0,0.9)',
                          }}
                        >
                          {city.name}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Active Destination Halo Ring */}
                {destVisible && destProjected && (
                  <circle
                    cx={destProjected[0]}
                    cy={destProjected[1]}
                    r={14}
                    fill="none"
                    stroke="#FDBA74"
                    strokeOpacity={0.55}
                    strokeWidth={1}
                    pointerEvents="none"
                  />
                )}
              </svg>

              {/* Floating Legend / Drag Hint */}
              <div className="px-3 py-2 bg-[#040C1E]/90 border-t border-blue-900/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-blue-200/80">
                <span>{t('exploreMap.dragHint')}</span>
                <span className="font-mono-nums text-emerald-300 font-semibold">
                  {destination.name} ({destination.coords[1].toFixed(2)}°N,{' '}
                  {destination.coords[0].toFixed(2)}°E)
                </span>
              </div>
            </div>

            {/* Quick Clickable Malaysian Destination Chips */}
            <div className="flex flex-wrap gap-1.5">
              {MALAYSIA_DESTINATIONS.map((city) => {
                const active = city.id === destination.id;
                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => handleSelectDestination(city)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                      active
                        ? 'bg-[#F97316] text-white shadow-[0_0_14px_rgba(249,115,22,0.45)]'
                        : 'bg-[#0B1E47] hover:bg-[#14306B] text-blue-100 border border-blue-800/70'
                    }`}
                  >
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>{city.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
