const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const express = require('express');
const { MongoClient } = require('mongodb');

function loadLocalEnvironment() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator < 1) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadLocalEnvironment();

const PORT = Number(process.env.PORT || 4001);
const HOST = process.env.HOST || '127.0.0.1';
const MONGODB_URI = process.env.MONGODB_URI;
const DATABASE_NAME = process.env.MONGODB_DB || 'world_flag_tracker';
const SESSION_COOKIE = 'wft_session';
const SESSION_DB_TTL_MS = 10 * 365 * 24 * 60 * 60 * 1000;
const SESSION_COOKIE_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;
const SESSION_RENEW_THRESHOLD_MS = 9 * 365 * 24 * 60 * 60 * 1000;
const scrypt = promisify(crypto.scrypt);
const app = express();
app.use(express.json({ limit: '20kb' }));

const CORS_ORIGIN = process.env.CORS_ORIGIN || 'https://world-flag-tracker.web.app';
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin === CORS_ORIGIN) {
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

function reportDatabaseError(res, error) {
  console.error('MongoDB operation failed:', error.message);
  res.status(500).json({ error: '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' });
}

function getCookie(req, key) {
  const cookies = (req.headers.cookie || '').split(';');
  for (const cookie of cookies) {
    const separator = cookie.indexOf('=');
    if (separator > -1 && cookie.slice(0, separator).trim() === key) return decodeURIComponent(cookie.slice(separator + 1).trim());
  }
  return '';
}

function getSessionTokens(req) {
  const tokens = [];
  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) tokens.push(bearer);
  }
  const cookieToken = getCookie(req, SESSION_COOKIE);
  if (cookieToken && !tokens.includes(cookieToken)) tokens.push(cookieToken);
  return tokens;
}

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function sessionCookie(token, maxAge) {
  const useHttps = process.env.USE_HTTPS === 'true';
  const secure = useHttps ? '; Secure' : '';
  const sameSite = useHttps ? '; SameSite=None' : '; SameSite=Lax';
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly${sameSite}; Max-Age=${maxAge}${secure}`;
}

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = await scrypt(password, salt, 64);
  return { salt, hash: derived.toString('hex') };
}

const GEOCODE_USER_AGENT = 'WorldFlagTracker/1.0 (reverse location lookup)';
const GEOCODE_TIMEOUT_MS = 7000;
const GEOCODE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const GEOCODE_CACHE_MAX_ENTRIES = 5000;

function hasDisallowedScript(text) {
  return /[^\P{Letter}\p{Script=Hangul}\p{Script=Latin}]/u.test(text);
}

function cleanPlaceCandidate(value) {
  if (typeof value !== 'string') return '';
  let text = value.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  // Strip parenthetical annotations containing non-Korean/non-Latin scripts (e.g. "후쿠오카 (福岡)").
  text = text.replace(/\s*[（(]([^()（）]+)[）)]/g, (full, inner) => (hasDisallowedScript(inner) ? '' : full)).trim();
  if (!text || text.length > 80) return '';
  return text;
}

function pickKoreanName(candidates) {
  for (const raw of candidates) {
    const cleaned = cleanPlaceCandidate(raw);
    if (!cleaned || hasDisallowedScript(cleaned)) continue;
    if (/\p{Script=Hangul}/u.test(cleaned)) return cleaned;
  }
  return '';
}

function pickEnglishName(candidates) {
  for (const raw of candidates) {
    const cleaned = cleanPlaceCandidate(raw);
    if (!cleaned || /[^\P{Letter}\p{Script=Latin}]/u.test(cleaned)) continue;
    if (/\p{Script=Latin}/u.test(cleaned)) return cleaned;
  }
  return '';
}

async function fetchJsonWithTimeout(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': GEOCODE_USER_AGENT },
    signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Geocoder returned ${response.status}`);
  return response.json();
}

async function fetchBigDataCloudCandidates(latitude, longitude, language) {
  const url = new URL('https://api.bigdatacloud.net/data/reverse-geocode-client');
  url.searchParams.set('latitude', String(latitude));
  url.searchParams.set('longitude', String(longitude));
  url.searchParams.set('localityLanguage', language);
  const data = await fetchJsonWithTimeout(url);
  const adminEntries = Array.isArray(data.localityInfo?.administrative)
    ? [...data.localityInfo.administrative]
      .filter(entry => entry && typeof entry.name === 'string' && (typeof entry.adminLevel !== 'number' || entry.adminLevel >= 3))
      .sort((a, b) => (b.adminLevel ?? 0) - (a.adminLevel ?? 0))
      .map(entry => entry.name)
    : [];
  return {
    candidates: [data.city, data.locality, data.principalSubdivision, ...adminEntries],
    fallbackCountry: typeof data.countryName === 'string' ? data.countryName : '',
  };
}

async function fetchNominatimCandidates(latitude, longitude, acceptLanguage, zoom = 12) {
  const url = new URL('https://nominatim.openstreetmap.org/reverse');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('lat', String(latitude));
  url.searchParams.set('lon', String(longitude));
  url.searchParams.set('zoom', String(zoom));
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('accept-language', acceptLanguage);
  const data = await fetchJsonWithTimeout(url);
  const address = data.address ?? {};
  const addressKeys = [
    'city', 'town', 'village', 'municipality', 'city_district',
    'district', 'borough', 'suburb', 'locality', 'county',
    'state_district', 'state', 'region', 'province',
  ];
  return {
    candidates: [...addressKeys.map(key => address[key]), data.name],
    fallbackCountry: typeof address.country === 'string' ? address.country : '',
  };
}

async function fetchPhotonEnglishCandidates(latitude, longitude) {
  const url = new URL('https://photon.komoot.io/reverse');
  url.searchParams.set('lon', String(longitude));
  url.searchParams.set('lat', String(latitude));
  url.searchParams.set('lang', 'en');
  const data = await fetchJsonWithTimeout(url);
  const properties = data.features?.[0]?.properties ?? {};
  return [
    properties.city, properties.town, properties.village, properties.municipality,
    properties.locality, properties.district, properties.suburb,
    properties.county, properties.state, properties.name,
  ];
}

async function resolveLocalizedPlaceNames(longitude, latitude) {
  const [bdcKoRes, bdcEnRes, nomKoRes] = await Promise.allSettled([
    fetchBigDataCloudCandidates(latitude, longitude, 'ko'),
    fetchBigDataCloudCandidates(latitude, longitude, 'en'),
    fetchNominatimCandidates(latitude, longitude, 'ko,en', 12),
  ]);

  const bdcKo = bdcKoRes.status === 'fulfilled' ? bdcKoRes.value : { candidates: [], fallbackCountry: '' };
  const bdcEn = bdcEnRes.status === 'fulfilled' ? bdcEnRes.value : { candidates: [], fallbackCountry: '' };
  const nomKo = nomKoRes.status === 'fulfilled' ? nomKoRes.value : { candidates: [], fallbackCountry: '' };

  if (bdcKoRes.status === 'rejected' && bdcEnRes.status === 'rejected' && nomKoRes.status === 'rejected') {
    throw new Error('All primary reverse geocoding providers failed');
  }

  let nameKo = pickKoreanName([...nomKo.candidates, ...bdcKo.candidates]);
  let nameEn = pickEnglishName([...bdcEn.candidates, ...nomKo.candidates]);

  // If no Korean name was found at zoom 12, check broader city/region level (zoom 10) in Nominatim.
  if (!nameKo) {
    try {
      const nomBroader = await fetchNominatimCandidates(latitude, longitude, 'ko,en', 10);
      nameKo = pickKoreanName(nomBroader.candidates);
      if (!nameEn) nameEn = pickEnglishName(nomBroader.candidates);
    } catch { /* Ignore fallback failure */ }
  }

  // Ensure English name is resolved if BigDataCloud did not supply a clean Latin name.
  if (!nameEn) {
    const [nomEnRes, photonEnRes] = await Promise.allSettled([
      fetchNominatimCandidates(latitude, longitude, 'en', 12),
      fetchPhotonEnglishCandidates(latitude, longitude),
    ]);
    const nomEnCandidates = nomEnRes.status === 'fulfilled' ? nomEnRes.value.candidates : [];
    const photonEnCandidates = photonEnRes.status === 'fulfilled' ? photonEnRes.value : [];
    nameEn = pickEnglishName([...nomEnCandidates, ...photonEnCandidates]);
  }

  // Last-resort country fallback (e.g. coastal border / tiny island) before returning not-found.
  if (!nameKo) nameKo = pickKoreanName([nomKo.fallbackCountry, bdcKo.fallbackCountry]);
  if (!nameEn) nameEn = pickEnglishName([bdcEn.fallbackCountry, nomKo.fallbackCountry]);

  // Never expose non-Korean/non-English scripts: fall back to English if no Hangul translation exists.
  if (!nameKo && nameEn) nameKo = nameEn;
  if (!nameEn && nameKo) return null;
  if (!nameKo || !nameEn) return null;

  return { nameKo, nameEn };
}

async function startServer() {
  if (!MONGODB_URI) throw new Error('MONGODB_URI가 설정되지 않았습니다. server/.env.sample을 server/.env로 복사한 뒤 연결 문자열을 입력하세요.');

  const mongoClient = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 7000 });
  await mongoClient.connect();
  const database = mongoClient.db(DATABASE_NAME);
  await database.command({ ping: 1 });

  const accounts = database.collection('accounts');
  const sessions = database.collection('sessions');
  const visits = database.collection('visits');
  const places = database.collection('places');
  const reverseGeocodeCache = new Map();
  const legacyClaims = database.collection('migrationClaims');
  await accounts.createIndex({ username: 1 }, { unique: true });
  await sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await places.createIndex({ userId: 1, createdAt: 1 });

  async function findValidSession(req) {
    const tokens = getSessionTokens(req);
    if (!tokens.length) return { tokens, session: null, matchedToken: '' };
    for (const token of tokens) {
      const session = await sessions.findOne({
        tokenHash: hashSessionToken(token),
        $or: [{ persistent: true }, { expiresAt: { $gt: new Date() } }],
      });
      if (session) return { tokens, session, matchedToken: token };
    }
    return { tokens, session: null, matchedToken: '' };
  }

  async function requireUser(req, res, next) {
    try {
      const { tokens, session, matchedToken } = await findValidSession(req);
      if (!tokens.length) return res.status(401).json({ error: '로그인이 필요합니다.' });
      if (!session) return res.status(401).json({ error: '로그인 세션이 만료됐습니다.' });
      const account = await accounts.findOne({ _id: session.accountId }, { projection: { username: 1, displayName: 1, createdAt: 1 } });
      if (!account) return res.status(401).json({ error: '계정을 확인할 수 없습니다.' });

      const nextExpiresAt = new Date(Date.now() + SESSION_DB_TTL_MS);
      if (!session.persistent || !session.expiresAt || session.expiresAt.getTime() < Date.now() + SESSION_RENEW_THRESHOLD_MS) {
        await sessions.updateOne({ _id: session._id }, { $set: { persistent: true, expiresAt: nextExpiresAt } });
      }
      if (req.path === '/api/me' && matchedToken) {
        res.setHeader('Set-Cookie', sessionCookie(matchedToken, SESSION_COOKIE_MAX_AGE_SECONDS));
      }

      req.account = account;
      req.sessionId = session._id;
      next();
    } catch (error) { reportDatabaseError(res, error); }
  }

  async function createSession(account, res) {
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_DB_TTL_MS);
    await sessions.insertOne({ tokenHash: hashSessionToken(token), accountId: account._id, persistent: true, expiresAt, createdAt: new Date() });
    res.setHeader('Set-Cookie', sessionCookie(token, SESSION_COOKIE_MAX_AGE_SECONDS));
    return token;
  }

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

  app.post('/api/auth/register', async (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return res.status(400).json({ error: '아이디는 영문 소문자, 숫자, 밑줄로 3~20자 입력해 주세요.' });
    if (!displayName || displayName.length > 20) return res.status(400).json({ error: '별칭은 1~20자로 입력해 주세요.' });
    if (password.length < 8 || password.length > 128) return res.status(400).json({ error: '비밀번호는 8~128자로 입력해 주세요.' });
    if (!/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      return res.status(400).json({ error: '비밀번호에 영문 대문자, 숫자, 특수문자를 각각 1개 이상 포함해 주세요.' });
    }
    try {
      const passwordRecord = await hashPassword(password);
      const account = { _id: crypto.randomUUID(), username, displayName, ...passwordRecord, createdAt: new Date() };
      await accounts.insertOne(account);

      // Assign the original single-user list to the first real account once.
      if (await accounts.countDocuments() === 1) {
        try {
          await legacyClaims.insertOne({ _id: 'default-visits-claimed', accountId: account._id, claimedAt: new Date() });
          const legacyRecord = await visits.findOne({ _id: 'default' });
          if (legacyRecord?.visited?.length) await visits.updateOne({ _id: account._id }, { $set: { visited: legacyRecord.visited, updatedAt: new Date() } }, { upsert: true });
        } catch (error) { if (error.code !== 11000) throw error; }
      }
      const sessionToken = await createSession(account, res);
      res.status(201).json({ account: { id: account._id, username, displayName }, sessionToken });
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ error: '이미 사용 중인 아이디입니다.' });
      reportDatabaseError(res, error);
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    try {
      const account = await accounts.findOne({ username });
      if (!account) return res.status(401).json({ error: '아이디 또는 비밀번호를 확인해 주세요.' });
      const candidate = await hashPassword(password, account.salt);
      const expected = Buffer.from(account.hash, 'hex');
      const actual = Buffer.from(candidate.hash, 'hex');
      if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return res.status(401).json({ error: '아이디 또는 비밀번호를 확인해 주세요.' });
      const sessionToken = await createSession(account, res);
      res.json({ account: { id: account._id, username: account.username, displayName: account.displayName }, sessionToken });
    } catch (error) { reportDatabaseError(res, error); }
  });

  app.post('/api/auth/logout', async (req, res) => {
    try {
      const tokens = getSessionTokens(req);
      if (tokens.length) {
        await sessions.deleteMany({ tokenHash: { $in: tokens.map(hashSessionToken) } });
      }
      res.setHeader('Set-Cookie', sessionCookie('', 0));
      res.json({ ok: true });
    } catch (error) { reportDatabaseError(res, error); }
  });

  app.get('/api/me', requireUser, (req, res) => res.json({ account: { id: req.account._id, username: req.account.username, displayName: req.account.displayName } }));

  app.put('/api/profile', requireUser, async (req, res) => {
    const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    if (!displayName || displayName.length > 20) return res.status(400).json({ error: '별칭은 1~20자로 입력해 주세요.' });
    try {
      await accounts.updateOne({ _id: req.account._id }, { $set: { displayName, updatedAt: new Date() } });
      res.json({ displayName });
    } catch (error) { reportDatabaseError(res, error); }
  });

  app.get('/api/leaderboard', async (_req, res) => {
    try {
      const [allAccounts, allVisits, allPlaceCounts] = await Promise.all([
        accounts.find({}, { projection: { username: 1, displayName: 1 } }).toArray(),
        visits.find({ _id: { $ne: 'default' } }).toArray(),
        places.aggregate([{ $group: { _id: '$userId', count: { $sum: 1 } } }]).toArray(),
      ]);
      const visitCount = new Map(allVisits.map(record => [record._id, Array.isArray(record.visited) ? record.visited.length : 0]));
      const placeCount = new Map(allPlaceCounts.map(record => [record._id, record.count]));
      const leaderboard = allAccounts
        .map(account => ({ userId: account._id, username: account.username, displayName: account.displayName, visitedCount: visitCount.get(account._id) ?? 0, placeCount: placeCount.get(account._id) ?? 0 }))
        .sort((a, b) => b.visitedCount - a.visitedCount || b.placeCount - a.placeCount || a.displayName.localeCompare(b.displayName));
      res.json({ leaderboard });
    } catch (error) { reportDatabaseError(res, error); }
  });

  app.get('/api/travelers/:userId/map', async (req, res) => {
    try {
      const [traveler, visitRecord, placeRecords] = await Promise.all([
        accounts.findOne({ _id: req.params.userId }, { projection: { username: 1, displayName: 1 } }),
        visits.findOne({ _id: req.params.userId }),
        places.find({ userId: req.params.userId }).sort({ createdAt: 1 }).toArray(),
      ]);
      if (!traveler) return res.status(404).json({ error: '여행자 정보를 찾을 수 없습니다.' });
      res.json({
        traveler: { userId: traveler._id, username: traveler.username, displayName: traveler.displayName },
        visited: visitRecord?.visited ?? [],
        places: placeRecords.map(({ _id, userId, ...place }) => ({ id: _id, ...place })),
      });
    } catch (error) { reportDatabaseError(res, error); }
  });

  app.get('/api/visits', requireUser, async (req, res) => {
    try {
      const record = await visits.findOne({ _id: req.account._id });
      res.json({ visited: record?.visited ?? [] });
    } catch (error) { reportDatabaseError(res, error); }
  });

  app.put('/api/visits/:countryCode', requireUser, async (req, res) => {
    const countryCode = req.params.countryCode.toUpperCase();
    if (!/^[A-Z]{3}$/.test(countryCode)) return res.status(400).json({ error: '국가 코드는 영문 대문자 3자리여야 합니다.' });
    try {
      await visits.updateOne({ _id: req.account._id }, { $addToSet: { visited: countryCode }, $set: { updatedAt: new Date() } }, { upsert: true });
      const record = await visits.findOne({ _id: req.account._id });
      res.json({ visited: record?.visited ?? [] });
    } catch (error) { reportDatabaseError(res, error); }
  });

  app.delete('/api/visits/:countryCode', requireUser, async (req, res) => {
    const countryCode = req.params.countryCode.toUpperCase();
    if (!/^[A-Z]{3}$/.test(countryCode)) return res.status(400).json({ error: '국가 코드는 영문 대문자 3자리여야 합니다.' });
    try {
      await visits.updateOne({ _id: req.account._id }, { $pull: { visited: countryCode }, $set: { updatedAt: new Date() } });
      const record = await visits.findOne({ _id: req.account._id });
      res.json({ visited: record?.visited ?? [] });
    } catch (error) { reportDatabaseError(res, error); }
  });

  app.get('/api/places', requireUser, async (req, res) => {
    try {
      const records = await places.find({ userId: req.account._id }).sort({ createdAt: 1 }).toArray();
      res.json({ places: records.map(({ _id, userId, ...place }) => ({ id: _id, ...place })) });
    } catch (error) { reportDatabaseError(res, error); }
  });

  app.get('/api/geocode/reverse', async (req, res) => {
    const longitude = Number(req.query.longitude);
    const latitude = Number(req.query.latitude);
    const language = req.query.language === 'ko' ? 'ko' : 'en';
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180 || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      return res.status(400).json({ error: '지도 좌표를 확인해 주세요.' });
    }
    const cacheKey = `${longitude.toFixed(4)}:${latitude.toFixed(4)}`;
    const cached = reverseGeocodeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json({ name: language === 'ko' ? cached.nameKo : cached.nameEn, nameKo: cached.nameKo, nameEn: cached.nameEn });
    }

    try {
      const resolved = await resolveLocalizedPlaceNames(longitude, latitude);
      if (!resolved) return res.status(404).json({ error: '해당 위치의 도시나 지역을 찾을 수 없습니다.' });
      if (reverseGeocodeCache.size >= GEOCODE_CACHE_MAX_ENTRIES) {
        const oldestKey = reverseGeocodeCache.keys().next().value;
        if (oldestKey !== undefined) reverseGeocodeCache.delete(oldestKey);
      }
      reverseGeocodeCache.set(cacheKey, { ...resolved, expiresAt: Date.now() + GEOCODE_CACHE_TTL_MS });
      res.json({ name: language === 'ko' ? resolved.nameKo : resolved.nameEn, nameKo: resolved.nameKo, nameEn: resolved.nameEn });
    } catch (error) {
      console.error('Reverse geocoding failed:', error instanceof Error ? error.message : 'unknown error');
      res.status(502).json({ error: '도시·지역 정보를 불러오지 못했습니다.' });
    }
  });

  app.post('/api/places', requireUser, async (req, res) => {
    const countryCode = typeof req.body?.countryCode === 'string' ? req.body.countryCode.toUpperCase() : '';
    const legacyName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const nameKo = typeof req.body?.nameKo === 'string' ? req.body.nameKo.trim() : legacyName;
    const nameEn = typeof req.body?.nameEn === 'string' ? req.body.nameEn.trim() : legacyName;
    const longitude = Number(req.body?.longitude);
    const latitude = Number(req.body?.latitude);
    if (!/^[A-Z]{3}$/.test(countryCode)) return res.status(400).json({ error: '국가 코드는 영문 대문자 3자리여야 합니다.' });
    if (!nameKo || nameKo.length > 80 || !nameEn || nameEn.length > 80) return res.status(400).json({ error: '장소 이름은 한국어와 영어 모두 1~80자로 입력해 주세요.' });
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180 || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      return res.status(400).json({ error: '지도 좌표를 확인해 주세요.' });
    }
    try {
      const record = { _id: crypto.randomUUID(), userId: req.account._id, countryCode, name: nameKo, nameKo, nameEn, longitude, latitude, createdAt: new Date() };
      await places.insertOne(record);
      await visits.updateOne({ _id: req.account._id }, { $addToSet: { visited: countryCode }, $set: { updatedAt: new Date() } }, { upsert: true });
      const [records, visitRecord] = await Promise.all([
        places.find({ userId: req.account._id }).sort({ createdAt: 1 }).toArray(),
        visits.findOne({ _id: req.account._id }),
      ]);
      res.status(201).json({
        places: records.map(({ _id, userId, ...place }) => ({ id: _id, ...place })),
        visited: visitRecord?.visited ?? [],
      });
    } catch (error) { reportDatabaseError(res, error); }
  });

  app.delete('/api/places/:placeId', requireUser, async (req, res) => {
    try {
      const place = await places.findOne({ _id: req.params.placeId, userId: req.account._id });
      if (place) {
        await places.deleteOne({ _id: place._id, userId: req.account._id });
        const remainingCountryPlaces = await places.countDocuments({ userId: req.account._id, countryCode: place.countryCode });
        if (remainingCountryPlaces === 0) {
          await visits.updateOne({ _id: req.account._id }, { $pull: { visited: place.countryCode }, $set: { updatedAt: new Date() } });
        }
      }
      const [records, visitRecord] = await Promise.all([
        places.find({ userId: req.account._id }).sort({ createdAt: 1 }).toArray(),
        visits.findOne({ _id: req.account._id }),
      ]);
      res.json({
        places: records.map(({ _id, userId, ...place }) => ({ id: _id, ...place })),
        visited: visitRecord?.visited ?? [],
      });
    } catch (error) { reportDatabaseError(res, error); }
  });

  const useHttps = process.env.USE_HTTPS === 'true';
  let server;

  if (useHttps) {
    const keyPath = path.resolve(__dirname, process.env.SSL_KEY_PATH || 'private.key');
    const certPath = path.resolve(__dirname, process.env.SSL_CERT_PATH || 'certificate.crt');
    const credentials = {
      key: fs.readFileSync(keyPath, 'utf8'),
      cert: fs.readFileSync(certPath, 'utf8'),
    };
    server = https.createServer(credentials, app);
  } else {
    server = http.createServer(app);
  }

  server.listen(PORT, HOST, () => {
    const protocol = useHttps ? 'https' : 'http';
    console.log(`World Flag Tracker API ready at ${protocol}://${HOST}:${PORT}`);
    console.log(`MongoDB connected; database: ${DATABASE_NAME}`);
  });

  const shutdown = async () => { server.close(); await mongoClient.close(); process.exit(0); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch(error => {
  console.error(`Server startup failed: ${error.message}`);
  process.exit(1);
});
