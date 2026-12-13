import { mkdir, writeFile } from 'node:fs/promises';

const base = process.env.FPL_API_URL;
if (!base) throw new Error('FPL_API_URL is not set');
const headers = process.env.FPL_API_KEY
  ? { 'x-api-key': process.env.FPL_API_KEY }
  : {};

const get = async (path) => {
  const route = path.split('?')[0];
  let res;
  try {
    res = await fetch(`${base}${path}`, {
      headers,
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    // Rethrow without the cause so the request host stays out of CI output.
    throw new Error(`${route}: ${e.name}`);
  }
  if (!res.ok) throw new Error(`${route}: ${res.status}`);
  return res.json();
};

const { gameweek } = await get('/gameweek/latest');
if (!Number.isInteger(gameweek) || gameweek < 1) throw new Error('bad gameweek');

const files = { 'latest.json': { gameweek } };
for (const pos of ['ALL', 'GKP', 'DEF', 'MID', 'FWD']) {
  const query = new URLSearchParams({
    gameweek,
    limit: 15,
    sort_by: 'haul',
    available_only: true,
  });
  if (pos !== 'ALL') query.set('position', pos);

  const { predictions } = await get(`/top?${query}`);
  const valid =
    Array.isArray(predictions) &&
    predictions.length > 0 &&
    predictions.every(
      (p) =>
        typeof p.player_name === 'string' &&
        typeof p.position === 'string' &&
        [p.predicted_points, p.haul_probability, p.chance_of_playing].every(
          Number.isFinite
        )
    );
  if (!valid) throw new Error(`bad predictions for ${pos}`);
  files[`top-${pos}.json`] = { gameweek, predictions };
}

// Write only after every response is valid, so a failed run leaves no partial data.
await mkdir('public/data/fpl', { recursive: true });
for (const [name, data] of Object.entries(files)) {
  await writeFile(`public/data/fpl/${name}`, JSON.stringify(data));
}
