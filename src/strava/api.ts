import { clearSession, getAccessToken } from './auth';

export type Activity = {
  id: number;
  name: string;
  sport_type: string;
  workout_type?: number | null; // bieg: 0/null zwykły, 1 zawody, 2 długi, 3 trening jakościowy
  distance: number;
  moving_time: number;
  elapsed_time?: number;
  total_elevation_gain?: number; // m
  average_heartrate?: number;
  max_heartrate?: number;
  average_speed?: number; // m/s
  max_speed?: number; // m/s
  average_cadence?: number; // kroki na minutę jednej nogi
  start_date_local: string;
  map: { summary_polyline: string }; // puste dla biegów bez GPS (np. bieżnia)
  trainer?: boolean; // true = bieg na urządzeniu stacjonarnym (bieżnia)
  group?: { count: number; longest: number; end: string }; // suma wielu biegów (Together, groupActivity): liczba, najdłuższy (m), koniec zakresu dat
};

// Okrążenie (lap) z /activities/{id}/laps: każdy odcinek nagrany osobno (rozgrzewka, praca, odpoczynek, wyciszenie).
export type Lap = { moving_time: number; elapsed_time: number; distance: number; average_speed: number };

// Strumienie jednego biegu; wszystkie tablice mają tę samą długość co latlng.
export type RunStreams = {
  latlng: [number, number][]; // [lat, lng], jak decodePolyline
  distance: number[]; // m od startu
  time?: number[]; // s od startu
  altitude?: number[]; // m
  heartrate?: number[]; // bpm
  velocity?: number[]; // m/s (velocity_smooth)
  cadence?: number[]; // kroki na minutę jednej nogi (jak average_cadence)
  laps?: Lap[]; // z osobnego zapytania; brak, gdy Strava nie ma okrążeń
};

export class SessionExpiredError extends Error {}

const RUN_TYPES = new Set(['Run', 'TrailRun', 'VirtualRun']);

async function stravaGet<T>(path: string): Promise<T> {
  let token: string | null;
  try {
    token = await getAccessToken();
  } catch {
    clearSession();
    throw new SessionExpiredError();
  }
  if (!token) throw new SessionExpiredError();

  const res = await fetch(`https://www.strava.com/api/v3${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    clearSession();
    throw new SessionExpiredError();
  }
  if (res.status === 429) {
    throw new Error('Strava rate limit reached. Try again in a few minutes.');
  }
  if (!res.ok) throw new Error(`Strava request failed (${res.status}).`);

  return (await res.json()) as T;
}

const getActivities = (perPage: number, page = 1) =>
  stravaGet<unknown[]>(`/athlete/activities?per_page=${perPage}${page > 1 ? `&page=${page}` : ''}`);

// Odpowiedź key_by_type: { latlng: { data: [...] }, ... }. Brak opcjonalnego klucza jest normalny
// (np. bez pulsometru); tablica o innej długości niż latlng jest odrzucana, żeby indeksy się zgadzały.
export function normalizeStreams(raw: unknown): RunStreams | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, { data?: unknown } | undefined>;
  const data = (key: string) => {
    const d = obj[key]?.data;
    return Array.isArray(d) ? d : undefined;
  };
  const latlng = data('latlng') as [number, number][] | undefined;
  const distance = data('distance') as number[] | undefined;
  if (!latlng || !distance || latlng.length < 2 || distance.length !== latlng.length) return null;
  const optional = (key: string) => {
    const d = data(key) as number[] | undefined;
    return d && d.length === latlng.length ? d : undefined;
  };
  const streams: RunStreams = { latlng, distance };
  const time = optional('time');
  const altitude = optional('altitude');
  const heartrate = optional('heartrate');
  const velocity = optional('velocity_smooth');
  const cadence = optional('cadence');
  if (time) streams.time = time;
  if (altitude) streams.altitude = altitude;
  if (heartrate) streams.heartrate = heartrate;
  if (velocity) streams.velocity = velocity;
  if (cadence) streams.cadence = cadence;
  return streams;
}

export async function fetchStreams(id: number): Promise<RunStreams | null> {
  const streams = normalizeStreams(
    await stravaGet<unknown>(
      `/activities/${id}/streams?keys=latlng,altitude,heartrate,velocity_smooth,cadence,distance,time&key_by_type=true`,
    ),
  );
  if (streams) streams.laps = await fetchLaps(id);
  return streams;
}

// Okrążenia są dodatkiem: błąd albo brak nie psuje reszty biegu (wtedy wykrywanie z prędkości).
async function fetchLaps(id: number): Promise<Lap[] | undefined> {
  try {
    const laps = await stravaGet<unknown>(`/activities/${id}/laps`);
    if (!Array.isArray(laps)) return undefined;
    return laps.filter(
      (l): l is Lap => typeof l?.moving_time === 'number' && typeof l?.average_speed === 'number' && typeof l?.distance === 'number',
    );
  } catch (e) {
    if (e instanceof SessionExpiredError) throw e;
    return undefined;
  }
}

// Jedna strona aktywności; done = Strava zwróciła mniej niż perPage (dalej nic nie ma); oldest = start_date_local najstarszej.
// Oba liczą się przed filtrem biegów.
export type RunsPage = { runs: Activity[]; done: boolean; oldest?: string };

export async function fetchRuns(page = 1, perPage = 50): Promise<RunsPage> {
  const activities = (await getActivities(perPage, page)) as Activity[];
  return {
    runs: activities.filter((a) => RUN_TYPES.has(a.sport_type)),
    done: activities.length < perPage,
    oldest: activities.map((a) => a.start_date_local).sort()[0],
  };
}

// Tylko dev (?debug=1): surowa odpowiedź bez filtra, do podglądu struktury danych.
export function fetchActivitiesRaw(): Promise<unknown[]> {
  return getActivities(10);
}
