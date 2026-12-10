import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'

const COUNTRIES_URL = 'https://raw.githubusercontent.com/datasets/geo-countries/main/data/countries.geojson'

// 클라우드 서버에 배포된 백엔드 API 도메인 (Vite 프록시 사용 안 함, 직접 호출)
// 개발/로컬 환경에서는 이 값을 http://127.0.0.1:4001 등으로 변경하여 사용하세요.
const API_BASE_URL = 'https://sunsetserver.mooo.com:4001'
const SESSION_TOKEN_KEY = 'world-flag-tracker-session-token'

function getStoredSessionToken() {
  try { return localStorage.getItem(SESSION_TOKEN_KEY) ?? '' } catch { return '' }
}

function setStoredSessionToken(token: string | null) {
  try {
    if (token) localStorage.setItem(SESSION_TOKEN_KEY, token)
    else localStorage.removeItem(SESSION_TOKEN_KEY)
  } catch { /* Ignore storage unavailability */ }
}

function apiFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  const token = getStoredSessionToken()
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`)
  return fetch(`${API_BASE_URL}${path}`, { ...init, headers, credentials: 'include' })
}
const COUNTRY_SOURCE_ID = 'tracker-countries'
const COUNTRY_FILL_ID = 'tracker-countries-fill'
const COUNTRY_LINE_ID = 'tracker-countries-line'
const DOKDO_COORDINATES: [number, number] = [131.8697, 37.2411]

const MAP_STYLES = [
  { id: 'liberty', name: '거리', icon: '⌁', tone: 'liberty', style: 'https://tiles.openfreemap.org/styles/liberty' },
  { id: 'bright', name: '컬러', icon: '✳', tone: 'bright', style: 'https://tiles.openfreemap.org/styles/bright' },
  { id: 'positron', name: '미니멀', icon: '◌', tone: 'positron', style: 'https://tiles.openfreemap.org/styles/positron' },
  { id: 'dark', name: '나이트', icon: '☾', tone: 'dark', style: 'https://tiles.openfreemap.org/styles/dark' },
  { id: 'fiord', name: '피오르', icon: '❄', tone: 'fiord', style: 'https://tiles.openfreemap.org/styles/fiord' },
  {
    id: 'satellite', name: '위성', icon: '◉', tone: 'satellite',
    style: {
      version: 8,
      name: 'World imagery',
      sources: {
        imagery: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          attribution: 'Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community',
        },
      },
      layers: [{ id: 'imagery', type: 'raster', source: 'imagery' }],
    } satisfies StyleSpecification,
  },
] as const

const PROJECTIONS = [
  { id: 'globe', name: '지구본', icon: '🌐', detail: '축소 시 구체, 확대 시 평면으로 자연스럽게 전환' },
  { id: 'mercator', name: '평면', icon: '▱', detail: '익숙한 직사각형 세계 지도' },
  { id: 'vertical-perspective', name: '원근', icon: '◉', detail: '우주에서 바라보는 구면 원근 뷰' },
] as const

type MapStyleId = typeof MAP_STYLES[number]['id']
type ProjectionType = typeof PROJECTIONS[number]['id']
type Language = 'ko' | 'en'
type Theme = 'dark' | 'light' | 'ocean' | 'forest'

const TEXT = {
  ko: {
    tagline:'다녀온 나라를 지도에 기록하세요', map:'내 지도', ranking:'여행자 랭킹', guest:'게스트로 둘러보는 중', login:'로그인', signup:'가입', save:'저장', saving:'저장 중…', saveName:'별칭 변경', logout:'나가기', profileLoading:'프로필 불러오는 중',
    travelMap:'MY TRAVEL MAP', travelerMapEyebrow:'TRAVELER MAP', returnToMyMap:'내 지도 보기', returnToRanking:'랭킹으로', travelStats:'방문 현황', visitedCountries:'방문 국가', visitedRegions:'방문 지역', countries:'개국', countryList:'국가 목록', countryCount:'개 국가', loading:'불러오는 중', search:'국가명 또는 코드 검색', clearSearch:'검색 지우기', countryLoading:'세계 국가 정보를 불러오고 있어요…', countryError:'국가 정보를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.', noResults:'검색 결과가 없습니다.', visited:'방문 완료', unvisited:'미방문',
    guestFooter:'게스트 모드 · 기록하려면 로그인하세요', readyFooter:'방문 기록이 준비됐어요', loadingFooter:'방문 기록을 불러오는 중', errorFooter:'방문 기록을 불러오지 못했어요', retry:'다시 연결',
    surface:'지도 표면', surfaceAria:'지도 표면 방식', style:'지도 스타일', styleAria:'지도 스타일', mapLoading:'지도를 불러오는 중…', mapError:'지도를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.', deselect:'선택 해제', visitedCountry:'방문한 국가', notVisitedCountry:'아직 방문하지 않은 국가', loginToRecord:'로그인 후 기록', cancelVisit:'방문 기록 취소', recordVisit:'방문 기록하기',
    explorers:'WORLD EXPLORERS', rankingTitle:'세계를 가장 많이 여행한 사람', rankingSubtitle:'방문 국가와 방문 지역 수를 기준으로 한 여행자 순위', participants:'참여 여행자', firstTraveler:'첫 여행자 기록을 기다리고 있어요', rankingPrompt:'내 지도에 방문한 나라를 기록하면 랭킹에 참여할 수 있어요.', recordOnMap:'내 지도에서 기록하기', me:'나', rankingNote:'계정에 저장된 방문 기록을 기준으로 순위를 집계합니다.', openTravelerMap:'여행자 지도 보기', sortRankings:'정렬 기준', sortMostCountries:'방문 국가 순', sortMostPlaces:'방문 지역 순', sortName:'이름순', rankCountries:'방문 국가', rankPlaces:'방문 지역', openMenu:'메뉴 열기', closeMenu:'메뉴 닫기', previousPage:'이전', nextPage:'다음', pageOf:'{current} / {total} 페이지', pageSize:'페이지당', travelerMapLoading:'여행자 지도를 불러오는 중…', travelerMapError:'여행자 지도를 불러오지 못했어요.',
    authLoading:'지도와 기록을 준비하는 중…', serverUnavailable:'로그인 서버에 연결할 수 없습니다.', nickname:'여행자 별칭', profileSaveError:'별칭을 저장하지 못했습니다.', profileNameRequired:'별칭을 입력해 주세요.', visitLoadError:'방문 기록을 불러오지 못했어요. 다시 시도해 주세요.', visitSaveError:'방문 기록을 저장하지 못했어요.',
    authClose:'로그인 창 닫기', loginTitle:'로그인하고 여행을 기록해요', signupTitle:'여행 기록을 시작해요', loginIntro:'로그인해 여행 기록을 이어서 확인하세요.', signupIntro:'가입해 방문 기록과 랭킹을 시작하세요.', accountMenu:'계정 메뉴', travelerNickname:'여행자 별칭', leaderboardName:'랭킹에 표시할 이름', username:'아이디', usernamePlaceholder:'영문, 숫자, 밑줄 3~20자', password:'비밀번호', passwordPlaceholder:'비밀번호를 입력해 주세요', passwordRulePlaceholder:'대문자·숫자·특수문자 포함', passwordRules:'비밀번호 조건', passwordAgain:'비밀번호 확인', passwordAgainPlaceholder:'비밀번호를 다시 입력해 주세요', processing:'처리 중…', createAccount:'계정 만들기', passwordCriteria:'비밀번호 조건을 모두 충족해 주세요.', passwordMismatch:'비밀번호가 서로 다릅니다.', requestFailed:'요청을 처리하지 못했습니다.', loginUnavailable:'로그인할 수 없습니다. 잠시 후 다시 시도해 주세요.',
    mapLabel:'세계 지도', rankingLabel:'여행자 랭킹', language:'언어', themeLabel:'화면 색상', themeDark:'다크', themeLight:'밝은색', themeOcean:'바다색', themeForest:'숲색', doubleClickHelp:'지도 더블클릭으로 방문 위치를 선택하세요', longPressHelp:'지도를 꾹 누르면 방문 위치를 선택할 수 있어요',
    addPlace:'방문 위치 추가', pickPlace:'지도에서 위치를 선택하세요', pickPlaceHint:'방문한 도시나 장소를 찍어 주세요.', placeName:'도시·지역명', savePlace:'위치 저장', cancel:'취소', placeSaveError:'위치를 저장하지 못했어요.', noPlaces:'저장된 방문 위치가 없습니다.', removePlace:'위치 삭제', confirmRemovePlace:'“{name}” 위치를 삭제할까요? 해당 국가의 마지막 위치라면 방문 국가 기록도 함께 삭제됩니다.', confirmRemoveAction:'삭제하기', deletingPlace:'삭제 중…', coordinate:'좌표', placeLookupLoading:'도시·지역명을 확인하는 중…', placeLookupError:'이 위치의 이름을 확인하지 못했어요.', retryLookup:'다시 찾기', detectedFromMap:'지도에서 자동으로 찾음',
  },
  en: {
    tagline:'Mark the countries you have visited', map:'My Map', ranking:'Traveler Ranking', guest:'Browsing as a guest', login:'Log in', signup:'Sign up', save:'Save', saving:'Saving…', saveName:'Edit name', logout:'Log out', profileLoading:'Loading profile',
    travelMap:'MY TRAVEL MAP', travelerMapEyebrow:'TRAVELER MAP', returnToMyMap:'My map', returnToRanking:'Rankings', travelStats:'Travel stats', visitedCountries:'Countries', visitedRegions:'Places', countries:'countries', countryList:'Countries', countryCount:'countries', loading:'Loading', search:'Search by country or code', clearSearch:'Clear search', countryLoading:'Loading countries…', countryError:'Could not load countries. Check your connection and refresh.', noResults:'No results found.', visited:'Visited', unvisited:'Not visited',
    guestFooter:'Guest mode · Log in to save your travels', readyFooter:'Your travel records are ready', loadingFooter:'Loading travel records', errorFooter:'Could not load travel records', retry:'Retry',
    surface:'Projection', surfaceAria:'Map projection', style:'Map style', styleAria:'Map style', mapLoading:'Loading map…', mapError:'Could not load the map. Check your connection.', deselect:'Clear selection', visitedCountry:'Visited', notVisitedCountry:'Not visited yet', loginToRecord:'Log in to save', cancelVisit:'Remove visit', recordVisit:'Mark as visited',
    explorers:'WORLD EXPLORERS', rankingTitle:'Most traveled explorers', rankingSubtitle:'Ranked by visited countries and places', participants:'Travelers', firstTraveler:'Waiting for the first traveler', rankingPrompt:'Mark countries on your map to join the ranking.', recordOnMap:'Add visits on my map', me:'Me', rankingNote:'Rankings are based on visits saved to each account.', openTravelerMap:'View traveler map', sortRankings:'Sort by', sortMostCountries:'Countries visited', sortMostPlaces:'Places visited', sortName:'Name', rankCountries:'Visited countries', rankPlaces:'Visited places', openMenu:'Open menu', closeMenu:'Close menu', previousPage:'Previous', nextPage:'Next', pageOf:'Page {current} of {total}', pageSize:'Per page', travelerMapLoading:'Loading traveler map…', travelerMapError:'Could not load the traveler map.',
    authLoading:'Preparing your map and records…', serverUnavailable:'Could not connect to the login server.', nickname:'Display name', profileSaveError:'Could not save your display name.', profileNameRequired:'Enter a display name.', visitLoadError:'Could not load your travel records. Please try again.', visitSaveError:'Could not save your travel records.',
    authClose:'Close login dialog', loginTitle:'Log in to track your travels', signupTitle:'Start tracking your travels', loginIntro:'Log in to continue viewing your travel records.', signupIntro:'Create an account to save visits and join the ranking.', accountMenu:'Account menu', travelerNickname:'Display name', leaderboardName:'Name shown in rankings', username:'Username', usernamePlaceholder:'3–20 letters, numbers, or underscores', password:'Password', passwordPlaceholder:'Enter your password', passwordRulePlaceholder:'Uppercase, number, and symbol required', passwordRules:'Password requirements', passwordAgain:'Confirm password', passwordAgainPlaceholder:'Enter your password again', processing:'Processing…', createAccount:'Create account', passwordCriteria:'Please meet all password requirements.', passwordMismatch:'Passwords do not match.', requestFailed:'The request could not be completed.', loginUnavailable:'Could not log in. Please try again shortly.',
    mapLabel:'World map', rankingLabel:'Traveler ranking', language:'Language', themeLabel:'Theme', themeDark:'Dark', themeLight:'Light', themeOcean:'Ocean', themeForest:'Forest', doubleClickHelp:'Double-click the map to choose a visited place', longPressHelp:'Press and hold the map to choose a visited place',
    addPlace:'Add visited place', pickPlace:'Choose a location on the map', pickPlaceHint:'Click the city or place you visited.', placeName:'City or region', savePlace:'Save location', cancel:'Cancel', placeSaveError:'Could not save the location.', noPlaces:'No saved locations for this country.', removePlace:'Remove location', confirmRemovePlace:'Delete “{name}”? If it is the country’s last saved place, the country visit will also be removed.', confirmRemoveAction:'Delete place', deletingPlace:'Deleting…', coordinate:'Coordinates', placeLookupLoading:'Finding the city or region…', placeLookupError:'Could not identify this location.', retryLookup:'Try again', detectedFromMap:'Detected from map',
  },
} as const

function countryDisplayName(alpha2: string, fallback: string, language: Language) {
  if (!/^[A-Z]{2}$/.test(alpha2)) return fallback
  try { return new Intl.DisplayNames([language === 'ko' ? 'ko-KR' : 'en'], { type: 'region' }).of(alpha2) ?? fallback } catch { return fallback }
}

function expressionIsCountryClassFilter(expression: unknown): boolean {
  if (!Array.isArray(expression)) return false
  if (expression[0] === '==' && Array.isArray(expression[1]) && expression[1][0] === 'get' && expression[1][1] === 'class' && expression[2] === 'country') return true
  return expression.some(expressionIsCountryClassFilter)
}

function expressionUsesPlaceName(expression: unknown): boolean {
  if (typeof expression === 'string') return /\{name(?::|_|\})/.test(expression)
  if (!Array.isArray(expression)) return false
  if (expression[0] === 'get' && typeof expression[1] === 'string' && /^name(?::|_|$)/.test(expression[1])) return true
  return expression.some(expressionUsesPlaceName)
}

function localizedCountryMatch(collection: CountryCollection | null, language: Language): ExpressionSpecification {
  const localizedFields = language === 'ko'
    ? ['name:ko', 'name_ko', 'name:latin', 'name']
    : ['name:en', 'name_en', 'name:latin', 'name']
  const match: unknown[] = ['match', ['get', 'iso_a2']]
  for (const feature of collection?.features ?? []) {
    const alpha2 = feature.properties?.trackerAlpha2
    if (typeof alpha2 === 'string' && /^[A-Z]{2}$/.test(alpha2)) {
      match.push(alpha2, countryDisplayName(alpha2, String(feature.properties?.trackerName ?? alpha2), language))
    }
  }
  // The match default must remain a string expression. A null default can
  // invalidate the whole symbol layer during initial style loading.
  match.push(['coalesce', ...localizedFields.map(field => ['get', field])])
  return match as ExpressionSpecification
}

function applyMapLabelLanguage(mapInstance: maplibregl.Map, language: Language, collection: CountryCollection | null) {
  const layers = mapInstance.getStyle()?.layers
  // isStyleLoaded() is false while tiles are still loading, even though the
  // style layers are already editable. Avoid skipping startup label updates.
  if (!layers?.length) return
  // OpenFreeMap styles often use a bilingual expression. Replace those expressions
  // instead of layering another name on top of them.
  const localizedFields = language === 'ko'
    ? ['name:ko', 'name_ko', 'name:latin', 'name']
    : ['name:en', 'name_en', 'name:latin', 'name']
  const localizedCountryNames = localizedCountryMatch(collection, language)
  for (const layer of layers) {
    if (layer.type !== 'symbol') continue
    const isCountryName = /(?:^|[_-])country(?:[_-]|$)/i.test(layer.id)
      || (layer.type === 'symbol' && 'source-layer' in layer && layer['source-layer'] === 'place'
        && expressionIsCountryClassFilter(layer.filter))
    if (isCountryName) {
      mapInstance.setLayoutProperty(layer.id, 'text-field', localizedCountryNames)
      continue
    }
    if (!layer.layout?.['text-field'] || !expressionUsesPlaceName(layer.layout['text-field'])) continue
    const textField: ExpressionSpecification = [
      'coalesce',
      ...localizedFields.map(field => ['get', field] as ['get', string]),
    ]
    mapInstance.setLayoutProperty(layer.id, 'text-field', textField)
  }
}

function localizedApiError(message: string | undefined, language: Language) {
  if (!message || language === 'ko') return message
  const messages: Record<string, string> = {
    '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.': 'The request could not be completed. Please try again shortly.',
    '로그인이 필요합니다.': 'Please log in to continue.', '로그인 세션이 만료됐습니다.': 'Your login session has expired.',
    '계정을 확인할 수 없습니다.': 'Could not verify your account.',
    '아이디는 영문 소문자, 숫자, 밑줄로 3~20자 입력해 주세요.': 'Username must be 3–20 characters using lowercase letters, numbers, or underscores.',
    '별칭은 1~20자로 입력해 주세요.': 'Display name must be 1–20 characters.', '비밀번호는 8~128자로 입력해 주세요.': 'Password must be 8–128 characters.',
    '비밀번호에 영문 대문자, 숫자, 특수문자를 각각 1개 이상 포함해 주세요.': 'Password must include an uppercase letter, a number, and a symbol.',
    '이미 사용 중인 아이디입니다.': 'That username is already taken.', '아이디 또는 비밀번호를 확인해 주세요.': 'Check your username and password.',
    '국가 코드는 영문 대문자 3자리여야 합니다.': 'Country code must contain three uppercase letters.',
    '장소 이름은 1~80자로 입력해 주세요.': 'Place name must be 1–80 characters.',
    '장소 이름은 한국어와 영어 모두 1~80자로 입력해 주세요.': 'Place names in Korean and English must be 1–80 characters.',
    '지도 좌표를 확인해 주세요.': 'Check the map coordinates.',
    '해당 위치의 도시나 지역을 찾을 수 없습니다.': 'Could not find a city or region for this location.',
    '도시·지역 정보를 불러오지 못했습니다.': 'Could not load city or region details.',
  }
  return messages[message] ?? message
}

function hasDisallowedPlaceScript(text: string) {
  return /[^\P{Letter}\p{Script=Hangul}\p{Script=Latin}]/u.test(text)
}

function cleanPlaceText(value: unknown) {
  if (typeof value !== 'string') return ''
  let text = value.replace(/\s+/g, ' ').trim()
  if (!text) return ''
  text = text.replace(/\s*[（(]([^()（）]+)[）)]/g, (full, inner: string) => (hasDisallowedPlaceScript(inner) ? '' : full)).trim()
  return text.length <= 80 ? text : ''
}

function sanitizeKoreanPlaceName(value: unknown) {
  const cleaned = cleanPlaceText(value)
  if (!cleaned || hasDisallowedPlaceScript(cleaned)) return ''
  return /\p{Script=Hangul}/u.test(cleaned) ? cleaned : ''
}

function sanitizeEnglishPlaceName(value: unknown) {
  const cleaned = cleanPlaceText(value)
  if (!cleaned || /[^\P{Letter}\p{Script=Latin}]/u.test(cleaned)) return ''
  return /\p{Script=Latin}/u.test(cleaned) ? cleaned : ''
}

function nearbyMapPlaceNames(mapInstance: maplibregl.Map | null, longitude: number, latitude: number): PlaceNames {
  if (!mapInstance) return { ko: '', en: '' }
  try {
    const styleLayers = mapInstance.getStyle()?.layers ?? []
    const placeLayerIds = styleLayers
      .filter(layer => layer.type === 'symbol' && 'source-layer' in layer && layer['source-layer'] === 'place')
      .map(layer => layer.id)
    if (!placeLayerIds.length) return { ko: '', en: '' }
    const centerPoint = mapInstance.project([longitude, latitude])
    const features = mapInstance.queryRenderedFeatures(
      [[centerPoint.x - 45, centerPoint.y - 45], [centerPoint.x + 45, centerPoint.y + 45]],
      { layers: placeLayerIds },
    )
    const ranked = features
      .map(feature => {
        const properties = feature.properties ?? {}
        const placeClass = typeof properties.class === 'string' ? properties.class : ''
        if (placeClass === 'country' || placeClass === 'continent' || placeClass === 'ocean' || placeClass === 'sea') return null
        const ko = sanitizeKoreanPlaceName(properties['name:ko'] ?? properties.name_ko)
        const en = sanitizeEnglishPlaceName(properties['name:en'] ?? properties.name_en ?? properties['name:latin'] ?? properties.name)
        if (!ko && !en) return null
        let distance = 9999
        if (feature.geometry.type === 'Point') {
          const [lng, lat] = feature.geometry.coordinates
          const p = mapInstance.project([lng, lat])
          distance = Math.hypot(p.x - centerPoint.x, p.y - centerPoint.y)
        }
        return { ko, en, distance }
      })
      .filter((item): item is { ko: string; en: string; distance: number } => item !== null)
      .sort((a, b) => a.distance - b.distance)
    const bestKo = ranked.find(item => item.ko)?.ko ?? ''
    const bestEn = ranked.find(item => item.en)?.en ?? ''
    return { ko: bestKo, en: bestEn }
  } catch {
    return { ko: '', en: '' }
  }
}

type Country = {
  code: string
  alpha2: string
  name: string
}

type CountryCollection = GeoJSON.FeatureCollection<GeoJSON.Geometry, Record<string, unknown>>
type RankedTraveler = { userId: string; username: string; displayName: string; visitedCount: number; placeCount: number }
type Account = { id: string; username: string; displayName: string }
type PlaceNames = { ko: string; en: string }
type SavedPlace = { id: string; countryCode: string; name?: string; nameKo?: string; nameEn?: string; longitude: number; latitude: number; createdAt?: string }
type TravelerMap = { userId: string; username: string; displayName: string; visited: string[]; places: SavedPlace[] }

function placeDisplayName(place: SavedPlace, language: Language) {
  const localizedName = language === 'ko' ? place.nameKo : place.nameEn
  const alternateName = language === 'ko' ? place.nameEn : place.nameKo
  return localizedName?.trim() || alternateName?.trim() || place.name?.trim() || ''
}

function attachCountryLayers(
  mapInstance: maplibregl.Map,
  collection: CountryCollection,
  visitedCodes: Set<string>,
  selectedCode: string | null,
) {
  const displayCollection: CountryCollection = {
    ...collection,
    features: collection.features.map(feature => {
      const code = typeof feature.id === 'string' ? feature.id : ''
      return {
        ...feature,
        properties: {
          ...feature.properties,
          trackerVisited: visitedCodes.has(code),
          trackerSelected: selectedCode === code,
        },
      }
    }),
  }
  const source = mapInstance.getSource(COUNTRY_SOURCE_ID) as maplibregl.GeoJSONSource | undefined
  if (!source) mapInstance.addSource(COUNTRY_SOURCE_ID, { type: 'geojson', data: displayCollection })
  else source.setData(displayCollection)

  const firstLabelLayer = mapInstance.getStyle().layers?.find(layer => layer.type === 'symbol')?.id
  if (!mapInstance.getLayer(COUNTRY_FILL_ID)) {
    mapInstance.addLayer({
      id: COUNTRY_FILL_ID,
      type: 'fill',
      source: COUNTRY_SOURCE_ID,
      paint: {
        'fill-color': [
          'case',
          ['boolean', ['get', 'trackerSelected'], false], '#22d3ee',
          ['boolean', ['get', 'trackerVisited'], false], '#2f80ed',
          '#6f88a8',
        ],
        'fill-opacity': [
          'case',
          ['boolean', ['get', 'trackerSelected'], false], 0.78,
          ['boolean', ['get', 'trackerVisited'], false], 0.72,
          0.17,
        ],
      },
    }, firstLabelLayer)
  }

  if (!mapInstance.getLayer(COUNTRY_LINE_ID)) {
    mapInstance.addLayer({
      id: COUNTRY_LINE_ID,
      type: 'line',
      source: COUNTRY_SOURCE_ID,
      paint: {
        'line-color': [
          'case',
          ['boolean', ['get', 'trackerSelected'], false], '#cffafe',
          ['boolean', ['get', 'trackerVisited'], false], '#80c2ff',
          '#92a5bd',
        ],
        'line-opacity': 0.8,
        'line-width': [
          'case',
          ['boolean', ['get', 'trackerSelected'], false], 1.7,
          ['boolean', ['get', 'trackerVisited'], false], 1.45,
          0.5,
        ],
      },
    }, firstLabelLayer)
  }

}

function countryCenter(feature: GeoJSON.Feature<GeoJSON.Geometry, Record<string, unknown>>): [number, number] | null {
  const bounds = new maplibregl.LngLatBounds()
  const includeCoordinates = (value: unknown) => {
    if (!Array.isArray(value)) return
    if (typeof value[0] === 'number' && typeof value[1] === 'number') {
      bounds.extend([value[0], value[1]])
      return
    }
    value.forEach(includeCoordinates)
  }
  if ('coordinates' in feature.geometry) includeCoordinates(feature.geometry.coordinates)
  else feature.geometry.geometries.forEach(geometry => {
    if ('coordinates' in geometry) includeCoordinates(geometry.coordinates)
  })
  return bounds.isEmpty() ? null : [bounds.getCenter().lng, bounds.getCenter().lat]
}

function CountryFlag({ alpha2, className }: { alpha2: string; className: string }) {
  if (!/^[A-Z]{2}$/.test(alpha2)) return <span className={className} aria-hidden="true">🌐</span>
  return <span className={className} aria-hidden="true"><img src={`/flags/${alpha2.toLowerCase()}.svg`} alt="" loading="lazy" /></span>
}

function countryCode(properties: Record<string, unknown>) {
  const value = properties['ISO3166-1-Alpha-3'] ?? properties.ISO_A3
  return typeof value === 'string' && /^[A-Z]{3}$/.test(value) ? value : null
}

function browserCountryCode() {
  const languageTags = [...(navigator.languages ?? []), navigator.language]
  for (const languageTag of languageTags) {
    const parts = languageTag.split(/[-_]/)
    const region = parts[parts.length - 1]
    if (region && /^[A-Z]{2}$/i.test(region)) return region.toUpperCase()
  }
  return 'KR'
}

function focusMapOnCountry(mapInstance: maplibregl.Map, collection: CountryCollection, alpha2: string, zoom = 1.35) {
  const feature = collection.features.find(item => item.properties?.trackerAlpha2 === alpha2)
  if (!feature) return

  const bounds = new maplibregl.LngLatBounds()
  const includeCoordinates = (value: unknown) => {
    if (!Array.isArray(value)) return
    if (typeof value[0] === 'number' && typeof value[1] === 'number') {
      bounds.extend([value[0], value[1]])
      return
    }
    value.forEach(includeCoordinates)
  }
  if ('coordinates' in feature.geometry) includeCoordinates(feature.geometry.coordinates)
  else feature.geometry.geometries.forEach(geometry => {
    if ('coordinates' in geometry) includeCoordinates(geometry.coordinates)
  })
  if (bounds.isEmpty()) return
  mapInstance.easeTo({ center: bounds.getCenter(), zoom, duration: zoom === 1.35 ? 0 : 750 })
}

function TrackerApp({ account, onLogout, onLogin, language, setLanguage, theme, setTheme }: { account: Account | null; onLogout: () => void; onLogin: (mode?: 'login' | 'register') => void; language: Language; setLanguage: (value: Language) => void; theme: Theme; setTheme: (value: Theme) => void }) {
  const t = TEXT[language]
  const countryUnit = (count: number) => language === 'ko' ? '개국' : count === 1 ? 'country' : 'countries'
  const placeUnit = (count: number) => language === 'ko' ? '곳' : count === 1 ? 'place' : 'places'
  const userId = account?.id ?? null
  const mapPanelRef = useRef<HTMLElement>(null)
  const mapControlPanelRef = useRef<HTMLDivElement>(null)
  const mapContainer = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const dokdoMarker = useRef<maplibregl.Marker | null>(null)
  const visitMarkers = useRef(new Map<string, maplibregl.Marker>())
  const placeMarkers = useRef(new Map<string, maplibregl.Marker>())
  const placePickModeRef = useRef(false)
  const viewOnlyRef = useRef(false)
  const placeLookupRequest = useRef(0)
  const languageRef = useRef(language)
  const countryCollection = useRef<CountryCollection | null>(null)
  const visitedCodesRef = useRef(new Set<string>())
  const selectedCountryRef = useRef<string | null>(null)
  const projectionRef = useRef<ProjectionType>('globe')
  const travelerMapRequestRef = useRef(0)
  const [countries, setCountries] = useState<Country[]>([])
  const [visitedCountries, setVisitedCountries] = useState<string[]>([])
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>([])
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null)
  const [placePickMode, setPlacePickMode] = useState(false)
  const [pendingPlace, setPendingPlace] = useState<{ countryCode: string; longitude: number; latitude: number } | null>(null)
  const [placeNameDraft, setPlaceNameDraft] = useState<PlaceNames>({ ko: '', en: '' })
  const [placeLookupStatus, setPlaceLookupStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [placeLookupErrorMessage, setPlaceLookupErrorMessage] = useState('')
  const [savingPlace, setSavingPlace] = useState(false)
  const [activePlaceId, setActivePlaceId] = useState<string | null>(null)
  const [placePendingDelete, setPlacePendingDelete] = useState<SavedPlace | null>(null)
  const [deletingPlace, setDeletingPlace] = useState(false)
  const [mapStyleId, setMapStyleId] = useState<MapStyleId>('liberty')
  const [projection, setProjection] = useState<ProjectionType>('globe')
  const [search, setSearch] = useState('')
  const [mapStatus, setMapStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [countryStatus, setCountryStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [persistenceStatus, setPersistenceStatus] = useState<'loading' | 'ready' | 'error'>(account ? 'loading' : 'ready')
  const [recordError, setRecordError] = useState('')
  const [saving, setSaving] = useState(false)
  const [refreshToken, setRefreshToken] = useState(0)
  const [profileName, setProfileName] = useState(account?.displayName ?? '')
  const [nameDraft, setNameDraft] = useState(account?.displayName ?? '')
  const [editingName, setEditingName] = useState(false)
  const [profileNameError, setProfileNameError] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [activeView, setActiveView] = useState<'map' | 'ranking'>('map')
  const [leaderboard, setLeaderboard] = useState<RankedTraveler[]>([])
  const [leaderboardError, setLeaderboardError] = useState('')
  const [leaderboardSort, setLeaderboardSort] = useState<'countries' | 'places' | 'name'>('countries')
  const [leaderboardPage, setLeaderboardPage] = useState(1)
  const [leaderboardPageSize, setLeaderboardPageSize] = useState(10)
  const [viewingTraveler, setViewingTraveler] = useState<TravelerMap | null>(null)
  const [travelerMapLoading, setTravelerMapLoading] = useState(false)
  const [travelerMapError, setTravelerMapError] = useState('')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => window.matchMedia('(max-width: 650px)').matches)

  const countryByCode = useMemo(() => new Map(countries.map(country => [country.code, country])), [countries])
  const filteredCountries = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    const matched = query
      ? countries.filter(country => countryDisplayName(country.alpha2, country.name, language).toLocaleLowerCase().includes(query) || country.name.toLocaleLowerCase().includes(query) || country.code.toLowerCase().includes(query))
      : countries
    return [...matched].sort((a, b) => a.name.localeCompare(b.name))
  }, [countries, search, language])
  const selected = selectedCountry ? countryByCode.get(selectedCountry) : undefined
  const displayedVisitedCountries = viewingTraveler?.visited ?? visitedCountries
  const displayedSavedPlaces = viewingTraveler?.places ?? savedPlaces
  const displayedVisitedCount = displayedVisitedCountries.length
  visitedCodesRef.current = new Set(displayedVisitedCountries)
  selectedCountryRef.current = selectedCountry
  placePickModeRef.current = placePickMode
  viewOnlyRef.current = viewingTraveler !== null || travelerMapLoading
  languageRef.current = language
  const sortedLeaderboard = useMemo(() => {
    const rows = [...leaderboard]
    if (leaderboardSort === 'places') rows.sort((a, b) => b.placeCount - a.placeCount || b.visitedCount - a.visitedCount || a.displayName.localeCompare(b.displayName, language))
    else if (leaderboardSort === 'name') rows.sort((a, b) => a.displayName.localeCompare(b.displayName, language) || b.visitedCount - a.visitedCount || b.placeCount - a.placeCount)
    else rows.sort((a, b) => b.visitedCount - a.visitedCount || b.placeCount - a.placeCount || a.displayName.localeCompare(b.displayName, language))
    return rows
  }, [leaderboard, leaderboardSort, language])
  const leaderboardPageCount = Math.max(1, Math.ceil(sortedLeaderboard.length / leaderboardPageSize))
  const currentLeaderboardPage = Math.min(leaderboardPage, leaderboardPageCount)
  const visibleLeaderboard = sortedLeaderboard.slice((currentLeaderboardPage - 1) * leaderboardPageSize, currentLeaderboardPage * leaderboardPageSize)
  const maxLeaderboardScore = leaderboard.reduce((max, item) => Math.max(max, leaderboardSort === 'places' ? item.placeCount : item.visitedCount), 1)

  const lookupPlaceName = async (latitude: number, longitude: number) => {
    const requestId = ++placeLookupRequest.current
    setPlaceLookupStatus('loading')
    setPlaceLookupErrorMessage('')
    setPlaceNameDraft({ ko: '', en: '' })
    const mapFallback = nearbyMapPlaceNames(map.current, longitude, latitude)

    const fetchGeocode = async (lookupLanguage: Language) => {
      const query = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude), language: lookupLanguage })
      const response = await apiFetch(`/api/geocode/reverse?${query}`)
      const data = await response.json().catch(() => ({})) as { name?: string; nameKo?: string; nameEn?: string; error?: string }
      return { response, data }
    }

    try {
      const { response, data } = await fetchGeocode(language)
      if (requestId !== placeLookupRequest.current) return

      let ko = sanitizeKoreanPlaceName(data.nameKo ?? (language === 'ko' ? data.name : ''))
      let en = sanitizeEnglishPlaceName(data.nameEn ?? (language === 'en' ? data.name : ''))

      // Compatibility fallback if an older server only returned a single `name` field.
      if (response.ok && (!ko || !en) && !(typeof data.nameKo === 'string' && typeof data.nameEn === 'string')) {
        const otherLang: Language = language === 'ko' ? 'en' : 'ko'
        const otherResult = await fetchGeocode(otherLang).catch(() => null)
        if (requestId !== placeLookupRequest.current) return
        if (otherResult?.response.ok) {
          if (!ko) ko = sanitizeKoreanPlaceName(otherResult.data.nameKo ?? (otherLang === 'ko' ? otherResult.data.name : ''))
          if (!en) en = sanitizeEnglishPlaceName(otherResult.data.nameEn ?? (otherLang === 'en' ? otherResult.data.name : ''))
        }
      }

      // Apply map vector-tile fallback for any missing or disallowed-script (e.g. Kanji) name.
      if (!ko) ko = mapFallback.ko
      if (!en) en = mapFallback.en

      // Guarantee strictly Korean & English only: if no Korean name exists anywhere, use English.
      if (!ko && en) ko = en

      if (ko && en) {
        setPlaceNameDraft({ ko, en })
        setPlaceLookupStatus('ready')
        return
      }

      if (response.status === 401) {
        setPlaceLookupErrorMessage(localizedApiError(data.error, language) || t.placeLookupError)
        setPlaceLookupStatus('error')
        return
      }

      throw new Error(localizedApiError(data.error, language) || t.placeLookupError)
    } catch (error) {
      if (requestId !== placeLookupRequest.current) return
      const fallbackKo = mapFallback.ko || mapFallback.en
      const fallbackEn = mapFallback.en
      if (fallbackKo && fallbackEn) {
        setPlaceNameDraft({ ko: fallbackKo, en: fallbackEn })
        setPlaceLookupStatus('ready')
        return
      }
      setPlaceLookupErrorMessage(error instanceof Error && error.message ? error.message : t.placeLookupError)
      setPlaceLookupStatus('error')
    }
  }

  useEffect(() => {
    setProfileName(account?.displayName ?? '')
    setNameDraft(account?.displayName ?? '')
    setEditingName(false)
  }, [account?.id, account?.displayName])

  useEffect(() => {
    const controller = new AbortController()
    if (!account) {
      setVisitedCountries([])
      setSavedPlaces([])
      setPersistenceStatus('ready')
      setRecordError('')
      return () => controller.abort()
    }
    setPersistenceStatus('loading')
    setRecordError('')
    Promise.allSettled([
      apiFetch('/api/visits', { signal: controller.signal }),
      apiFetch('/api/places', { signal: controller.signal }),
    ])
      .then(async ([visitsResult, placesResult]) => {
        if (visitsResult.status === 'rejected') throw visitsResult.reason
        const visitsResponse = visitsResult.value
        if (!visitsResponse.ok) throw new Error(t.errorFooter)
        const visitData = await visitsResponse.json() as { visited?: unknown }
        if (!Array.isArray(visitData.visited)) throw new Error(t.visitLoadError)
        setVisitedCountries(visitData.visited.filter((code): code is string => typeof code === 'string' && /^[A-Z]{3}$/.test(code)))
        if (placesResult.status === 'fulfilled' && placesResult.value.ok) {
          const placeData = await placesResult.value.json() as { places?: unknown }
          setSavedPlaces(Array.isArray(placeData.places) ? placeData.places.filter((place): place is SavedPlace => Boolean(place && typeof place.id === 'string' && typeof place.countryCode === 'string' && (typeof place.nameKo === 'string' || typeof place.nameEn === 'string' || typeof place.name === 'string') && Number.isFinite(place.longitude) && Number.isFinite(place.latitude))) : [])
        } else {
          setSavedPlaces([])
        }
        return visitData.visited
      })
      .then(() => {
        setPersistenceStatus('ready')
      })
      .catch(error => {
        if (controller.signal.aborted) return
        setPersistenceStatus('error')
        setRecordError(t.visitLoadError)
      })
    return () => controller.abort()
  }, [refreshToken, userId, language])

  useEffect(() => {
    if (activeView !== 'ranking') return
    const controller = new AbortController()
    setLeaderboardError('')
    fetch(API_BASE_URL + '/api/leaderboard', { signal: controller.signal, credentials: 'include' })
      .then(async response => {
        if (!response.ok) throw new Error(language === 'ko' ? '순위 정보를 불러오지 못했습니다.' : 'Could not load rankings.')
        return response.json() as Promise<{ leaderboard?: RankedTraveler[] }>
      })
      .then(data => {
        const rows = Array.isArray(data.leaderboard)
          ? data.leaderboard.map(traveler => ({
            ...traveler,
            visitedCount: traveler.userId === userId ? visitedCountries.length : traveler.visitedCount,
            // Keep the signed-in user's rank in sync with the same saved place records shown on My Map.
            placeCount: traveler.userId === userId
              ? savedPlaces.length
              : Number.isFinite(traveler.placeCount) ? Math.max(0, traveler.placeCount) : 0,
          }))
          : []
        setLeaderboard(rows)
        setLeaderboardPage(1)
      })
      .catch(error => { if (!controller.signal.aborted) setLeaderboardError(error instanceof Error ? error.message : language === 'ko' ? '순위 정보를 불러오지 못했습니다.' : 'Could not load rankings.') })
    return () => controller.abort()
  }, [activeView, visitedCountries, savedPlaces, userId, language])

  const saveProfileName = async () => {
    const displayName = nameDraft.trim()
    if (!displayName || displayName.length > 20) {
      setProfileNameError(t.profileNameRequired)
      return
    }
    setProfileNameError('')
    setSavingName(true)
    try {
      const response = await apiFetch('/api/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName }) })
      const data = await response.json() as { displayName?: string; error?: string }
      if (!response.ok) throw new Error(localizedApiError(data.error, language) || t.profileSaveError)
      setProfileName(data.displayName ?? displayName)
      setEditingName(false)
    } catch (error) {
      setProfileNameError(error instanceof Error ? error.message : t.profileSaveError)
    } finally { setSavingName(false) }
  }

  useEffect(() => {
    if (!mapContainer.current || map.current) return

    const mapInstance = new maplibregl.Map({
      container: mapContainer.current,
      style: MAP_STYLES[0].style,
      center: [127.5, 36],
      zoom: 1.35,
      minZoom: 1,
      maxZoom: 8,
    })
    const controller = new AbortController()
    map.current = mapInstance
    mapInstance.addControl(new maplibregl.NavigationControl(), 'top-right')

    mapInstance.on('style.load', () => {
      setMapStatus('ready')
      mapInstance.setProjection({ type: projectionRef.current })
      if (countryCollection.current) {
        attachCountryLayers(mapInstance, countryCollection.current, visitedCodesRef.current, selectedCountryRef.current)
        setCountryStatus('ready')
      }
      applyMapLabelLanguage(mapInstance, languageRef.current, countryCollection.current)
    })

    mapInstance.on('load', async () => {
      setMapStatus('ready')
      try {
        const response = await fetch(COUNTRIES_URL, { signal: controller.signal })
        if (!response.ok) throw new Error(`Country data request failed (${response.status})`)
        const collection = await response.json() as CountryCollection
        const validCountries: Country[] = []
        const features = collection.features.flatMap(feature => {
          const properties = feature.properties ?? {}
          const code = countryCode(properties)
          if (!code) return []
          const alpha2Value = properties['ISO3166-1-Alpha-2'] ?? properties.ISO_A2 ?? properties.ISO_A2_EH
          const alpha2 = typeof alpha2Value === 'string' ? alpha2Value : ''
          const nameValue = properties.name ?? properties.ADMIN ?? properties.NAME
          const name = typeof nameValue === 'string' ? nameValue : code
          const mapFeature: GeoJSON.Feature<GeoJSON.Geometry, Record<string, unknown>> = {
            ...feature,
            id: code,
            properties: {
              ...properties,
              trackerCode: code,
              trackerAlpha2: alpha2,
              trackerName: name,
            },
          }
          validCountries.push({ code, alpha2, name })
          return [mapFeature]
        })

        if (controller.signal.aborted) return
        countryCollection.current = { type: 'FeatureCollection', features }
        attachCountryLayers(mapInstance, countryCollection.current, visitedCodesRef.current, selectedCountryRef.current)
        applyMapLabelLanguage(mapInstance, languageRef.current, countryCollection.current)
        setCountries(validCountries)
        focusMapOnCountry(mapInstance, countryCollection.current, browserCountryCode())
        setCountryStatus('ready')
      } catch (error) {
        if (controller.signal.aborted) return
        console.error('Unable to load country boundaries', error)
        setCountryStatus('error')
      }
    })

    mapInstance.on('error', event => {
      if (event.error) console.error('Map error', event.error)
      if (!mapInstance.isStyleLoaded()) {
        setMapStatus('error')
        if (!countryCollection.current) setCountryStatus('error')
      }
    })
    const selectMapLocation = (point: { x: number; y: number }, longitude: number, latitude: number) => {
      if (viewOnlyRef.current) return
      const feature = mapInstance.queryRenderedFeatures([point.x, point.y], { layers: [COUNTRY_FILL_ID] })[0]
      const code = feature?.properties?.trackerCode
      if (typeof code !== 'string') {
        setRecordError(languageRef.current === 'ko' ? '국가 안의 위치를 선택해 주세요.' : 'Choose a location within a country.')
        return
      }
      setPlacePickMode(false)
      placePickModeRef.current = false
      setSelectedCountry(code)
      setPendingPlace({ countryCode: code, longitude, latitude })
      setRecordError('')
      void lookupPlaceName(latitude, longitude)
    }

    let longPressTimer: number | null = null
    let longPressOrigin: { x: number; y: number } | null = null
    const cancelLongPress = () => {
      if (longPressTimer !== null) window.clearTimeout(longPressTimer)
      longPressTimer = null
      longPressOrigin = null
    }
    mapInstance.on('touchstart', event => {
      cancelLongPress()
      if (event.originalEvent.touches.length !== 1 || viewOnlyRef.current) return
      const point = { x: event.point.x, y: event.point.y }
      const longitude = event.lngLat.lng
      const latitude = event.lngLat.lat
      longPressOrigin = point
      longPressTimer = window.setTimeout(() => {
        longPressTimer = null
        longPressOrigin = null
        selectMapLocation(point, longitude, latitude)
      }, 600)
    })
    mapInstance.on('touchmove', event => {
      if (!longPressOrigin) return
      const distance = Math.hypot(event.point.x - longPressOrigin.x, event.point.y - longPressOrigin.y)
      if (distance > 12 || event.originalEvent.touches.length !== 1) cancelLongPress()
    })
    mapInstance.on('touchend', cancelLongPress)
    mapInstance.on('touchcancel', cancelLongPress)

    mapInstance.on('click', event => {
      const feature = mapInstance.queryRenderedFeatures(event.point, { layers: [COUNTRY_FILL_ID] })[0]
      const code = feature?.properties?.trackerCode
      if (placePickModeRef.current) {
        if (typeof code !== 'string') {
          setRecordError(languageRef.current === 'ko' ? '국가 안의 땅을 눌러 위치를 선택해 주세요.' : 'Choose a point on land within a country.')
          return
        }
        setSelectedCountry(code)
        setPendingPlace({ countryCode: code, longitude: event.lngLat.lng, latitude: event.lngLat.lat })
        void lookupPlaceName(event.lngLat.lat, event.lngLat.lng)
        setPlacePickMode(false)
        placePickModeRef.current = false
        setRecordError('')
        return
      }
      if (typeof code === 'string') setSelectedCountry(code)
    })
    mapInstance.on('dblclick', event => {
      event.preventDefault()
      if (viewOnlyRef.current) return
      setPlacePickMode(false)
      placePickModeRef.current = false
      setPendingPlace(null)
      placeLookupRequest.current += 1
      selectMapLocation(event.point, event.lngLat.lng, event.lngLat.lat)
    })
    mapInstance.on('mouseenter', COUNTRY_FILL_ID, () => { mapInstance.getCanvas().style.cursor = 'pointer' })
    mapInstance.on('mouseleave', COUNTRY_FILL_ID, () => { mapInstance.getCanvas().style.cursor = '' })

    return () => {
      cancelLongPress()
      controller.abort()
      mapInstance.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    const mapInstance = map.current
    if (!mapInstance) return
    const updateLabels = () => applyMapLabelLanguage(mapInstance, language, countryCollection.current)
    updateLabels()
    mapInstance.on('style.load', updateLabels)
    return () => { mapInstance.off('style.load', updateLabels) }
  }, [language, countries])

  useEffect(() => {
    const mapPanel = mapPanelRef.current
    const controlPanel = mapControlPanelRef.current
    if (!mapPanel || !controlPanel) return
    const syncControlHeight = () => {
      const height = controlPanel.getBoundingClientRect().height
      if (height > 0) mapPanel.style.setProperty('--map-control-height', `${Math.round(height)}px`)
    }
    syncControlHeight()
    const observer = new ResizeObserver(syncControlHeight)
    observer.observe(controlPanel)
    window.addEventListener('resize', syncControlHeight)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', syncControlHeight)
    }
  }, [activeView, language, sidebarCollapsed])

  useEffect(() => {
    if (activeView !== 'map' || !map.current) return
    const mapInstance = map.current
    const frame = window.requestAnimationFrame(() => mapInstance.resize())
    return () => window.cancelAnimationFrame(frame)
  }, [activeView])

  useEffect(() => {
    const mapInstance = map.current
    if (!mapInstance) return
    mapInstance.getCanvasContainer().style.cursor = placePickMode ? 'crosshair' : ''
  }, [placePickMode])

  useEffect(() => {
    const mapInstance = map.current
    const collection = countryCollection.current
    if (!mapInstance || !collection || !mapInstance.isStyleLoaded()) return
    attachCountryLayers(mapInstance, collection, new Set(displayedVisitedCountries), selectedCountry)
  }, [countries, selectedCountry, displayedVisitedCountries])

  useEffect(() => {
    const mapInstance = map.current
    const collection = countryCollection.current
    if (!mapInstance || !collection || countryStatus !== 'ready') return

    // Rebuild the complete marker set from the same server state used by the count.
    for (const marker of visitMarkers.current.values()) marker.remove()
    visitMarkers.current.clear()

    const countryMap = new Map(countries.map(country => [country.code, country]))
    for (const code of displayedVisitedCountries) {
      const feature = collection.features.find(item => item.id === code || item.properties?.trackerCode === code)
      if (!feature) continue
      const country = countryMap.get(code) ?? {
        code,
        alpha2: typeof feature.properties?.trackerAlpha2 === 'string' ? feature.properties.trackerAlpha2 : '',
        name: typeof feature.properties?.trackerName === 'string' ? feature.properties.trackerName : code,
      }
      const center = countryCenter(feature)
      if (!center) continue

      const markerElement = document.createElement('button')
      markerElement.type = 'button'
      markerElement.className = 'visited-country-marker'
      markerElement.dataset.countryCode = code
      markerElement.setAttribute('aria-label', `${countryDisplayName(country.alpha2, country.name, language)} · ${TEXT[language].visited}`)
      markerElement.title = countryDisplayName(country.alpha2, country.name, language)
      if (/^[A-Z]{2}$/.test(country.alpha2)) {
        const flag = document.createElement('img')
        flag.src = `/flags/${country.alpha2.toLowerCase()}.svg`
        flag.alt = ''
        flag.draggable = false
        markerElement.append(flag)
      } else {
        markerElement.textContent = '🌐'
      }
      markerElement.addEventListener('click', event => {
        event.stopPropagation()
        setSelectedCountry(code)
      })
      const marker = new maplibregl.Marker({ element: markerElement, anchor: 'bottom' }).setLngLat(center).addTo(mapInstance)
      visitMarkers.current.set(code, marker)
    }
  }, [countries, displayedVisitedCountries, countryStatus, language])

  useEffect(() => {
    const mapInstance = map.current
    if (!mapInstance || countryStatus !== 'ready') return
    const currentIds = new Set(displayedSavedPlaces.map(place => place.id))
    for (const [id, marker] of placeMarkers.current) {
      if (!currentIds.has(id)) {
        marker.remove()
        placeMarkers.current.delete(id)
      }
    }
    for (const place of displayedSavedPlaces) {
      const country = countryByCode.get(place.countryCode)
      const placeName = placeDisplayName(place, language)
      const currentMarker = placeMarkers.current.get(place.id)
      if (currentMarker) {
        const element = currentMarker.getElement()
        const placeDescription = `${placeName} · ${country ? countryDisplayName(country.alpha2, country.name, language) : place.countryCode}`
        element.title = placeDescription
        element.setAttribute('aria-label', placeDescription)
        const existingLabel = element.querySelector('.saved-place-label')
        if (existingLabel) existingLabel.textContent = placeName
        continue
      }
      const markerElement = document.createElement('button')
      markerElement.type = 'button'
      markerElement.className = 'saved-place-marker'
      markerElement.setAttribute('aria-label', `${placeName}, ${country ? countryDisplayName(country.alpha2, country.name, language) : place.countryCode}`)
      markerElement.title = `${placeName} · ${country ? countryDisplayName(country.alpha2, country.name, language) : place.countryCode}`
      const pin = document.createElement('span')
      pin.className = 'saved-place-pin'
      pin.setAttribute('aria-hidden', 'true')
      const label = document.createElement('span')
      label.className = 'saved-place-label'
      label.textContent = placeName
      markerElement.append(pin, label)
      markerElement.addEventListener('click', event => {
        event.stopPropagation()
        setSelectedCountry(place.countryCode)
        setActivePlaceId(place.id)
      })
      const marker = new maplibregl.Marker({ element: markerElement, anchor: 'bottom' })
        .setLngLat([place.longitude, place.latitude])
        .addTo(mapInstance)
      placeMarkers.current.set(place.id, marker)
    }
  }, [displayedSavedPlaces, countries, countryByCode, countryStatus, language])

  useEffect(() => {
    const mapInstance = map.current
    if (!mapInstance || mapStatus !== 'ready') return
    dokdoMarker.current?.remove()

    const markerElement = document.createElement('div')
    markerElement.className = 'dokdo-map-marker'
    markerElement.setAttribute('role', 'note')
    markerElement.setAttribute('aria-label', language === 'ko' ? '대한민국 땅 독도' : 'Dokdo, Republic of Korea')
    markerElement.innerHTML = `<span class="dokdo-map-marker-flag" aria-hidden="true"><img src="/flags/kr.svg" alt=""></span><span class="dokdo-map-marker-label">${language === 'ko' ? '대한민국 땅 독도' : 'Dokdo'}</span>`
    const marker = new maplibregl.Marker({ element: markerElement, anchor: 'bottom' })
      .setLngLat(DOKDO_COORDINATES)
      .addTo(mapInstance)
    dokdoMarker.current = marker
    return () => {
      marker.remove()
      if (dokdoMarker.current === marker) dokdoMarker.current = null
    }
  }, [mapStatus, language])

  const toggleVisit = async (code: string) => {
    if (!account) {
      onLogin('login')
      return
    }
    if (persistenceStatus !== 'ready' || saving) return
    const wasVisited = visitedCountries.includes(code)
    setSaving(true)
    setRecordError('')
    try {
      const response = await apiFetch(`/api/visits/${encodeURIComponent(code)}`, {
        method: wasVisited ? 'DELETE' : 'PUT',
      })
      const data = await response.json() as { visited?: unknown; error?: string }
      if (!response.ok) throw new Error(localizedApiError(data.error, language) || `${t.visitSaveError} (${response.status})`)
      if (!Array.isArray(data.visited)) throw new Error(t.visitSaveError)
      setVisitedCountries(data.visited.filter((country): country is string => typeof country === 'string' && /^[A-Z]{3}$/.test(country)))
    } catch (error) {
      setRecordError(error instanceof Error ? error.message : t.visitSaveError)
      setPersistenceStatus('error')
    } finally {
      setSaving(false)
    }
  }

  const savePlace = async () => {
    if (!account) return onLogin('login')
    const names = { ko: placeNameDraft.ko.trim(), en: placeNameDraft.en.trim() }
    if (!pendingPlace || !names.ko || !names.en || placeLookupStatus !== 'ready') return
    setSavingPlace(true)
    setRecordError('')
    try {
      const response = await apiFetch('/api/places', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...pendingPlace, nameKo: names.ko, nameEn: names.en }),
      })
      const data = await response.json() as { places?: SavedPlace[]; visited?: string[]; error?: string }
      if (!response.ok || !Array.isArray(data.places) || !Array.isArray(data.visited)) {
        throw new Error(localizedApiError(data.error, language) || t.placeSaveError)
      }
      setSavedPlaces(data.places)
      setVisitedCountries(data.visited)
      setActivePlaceId(data.places.length ? data.places[data.places.length - 1].id : null)
      const mapInstance = map.current
      if (mapInstance) mapInstance.easeTo({ center: [pendingPlace.longitude, pendingPlace.latitude], zoom: Math.max(mapInstance.getZoom(), 5), duration: 650 })
      setPendingPlace(null)
      setPlaceNameDraft({ ko: '', en: '' })
    } catch (error) {
      setRecordError(error instanceof Error ? error.message : t.placeSaveError)
    } finally {
      setSavingPlace(false)
    }
  }

  const deletePlace = async (placeId: string) => {
    if (deletingPlace) return
    setDeletingPlace(true)
    try {
      const response = await apiFetch(`/api/places/${encodeURIComponent(placeId)}`, { method: 'DELETE' })
      const data = await response.json() as { places?: SavedPlace[]; visited?: string[]; error?: string }
      if (!response.ok || !Array.isArray(data.places)) throw new Error(localizedApiError(data.error, language) || t.placeSaveError)
      const deletedPlace = savedPlaces.find(place => place.id === placeId)
      const removesLastCountryPlace = Boolean(deletedPlace && !data.places.some(place => place.countryCode === deletedPlace.countryCode))
      setSavedPlaces(data.places)
      if (removesLastCountryPlace && deletedPlace && selectedCountry === deletedPlace.countryCode) setSelectedCountry(null)
      let updatedVisited = Array.isArray(data.visited) ? data.visited : null
      if (removesLastCountryPlace && deletedPlace) {
        const visitResponse = await apiFetch(`/api/visits/${encodeURIComponent(deletedPlace.countryCode)}`, { method: 'DELETE' })
        const visitData = await visitResponse.json() as { visited?: unknown; error?: string }
        if (!visitResponse.ok || !Array.isArray(visitData.visited)) throw new Error(localizedApiError(visitData.error, language) || t.placeSaveError)
        updatedVisited = visitData.visited.filter((code): code is string => typeof code === 'string')
      } else if (!updatedVisited) {
        const visitsResponse = await apiFetch('/api/visits')
        const visitData = await visitsResponse.json() as { visited?: unknown; error?: string }
        if (!visitsResponse.ok || !Array.isArray(visitData.visited)) throw new Error(localizedApiError(visitData.error, language) || t.placeSaveError)
        updatedVisited = visitData.visited.filter((code): code is string => typeof code === 'string')
      }
      if (updatedVisited) setVisitedCountries(updatedVisited)
      if (activePlaceId === placeId) setActivePlaceId(null)
      if (removesLastCountryPlace) {
        setPlacePendingDelete(null)
      }
      if (placePendingDelete?.id === placeId) setPlacePendingDelete(null)
    } catch (error) {
      setRecordError(error instanceof Error ? error.message : t.placeSaveError)
    } finally {
      setDeletingPlace(false)
    }
  }

  const openTravelerMap = async (traveler: RankedTraveler) => {
    const requestId = ++travelerMapRequestRef.current
    setTravelerMapLoading(true)
    setTravelerMapError('')
    setViewingTraveler(null)
    setSelectedCountry(null)
    setActivePlaceId(null)
    setPendingPlace(null)
    setPlacePickMode(false)
    placeLookupRequest.current += 1
    setActiveView('map')
    try {
      const response = await fetch(`${API_BASE_URL}/api/travelers/${encodeURIComponent(traveler.userId)}/map`, { credentials: 'include' })
      const data = await response.json() as { traveler?: { userId?: string; username?: string; displayName?: string }; visited?: unknown; places?: unknown; error?: string }
      if (!response.ok || !data.traveler || !Array.isArray(data.visited) || !Array.isArray(data.places)) {
        throw new Error(localizedApiError(data.error, language) || t.travelerMapError)
      }
      if (requestId !== travelerMapRequestRef.current) return
      const places = data.places.filter((place): place is SavedPlace => Boolean(place && typeof place.id === 'string' && typeof place.countryCode === 'string' && Number.isFinite(place.longitude) && Number.isFinite(place.latitude)))
      const viewed: TravelerMap = {
        userId: data.traveler.userId ?? traveler.userId,
        username: data.traveler.username ?? traveler.username,
        displayName: data.traveler.displayName ?? traveler.displayName,
        visited: data.visited.filter((code): code is string => typeof code === 'string' && /^[A-Z]{3}$/.test(code)),
        places,
      }
      setViewingTraveler(viewed)
      if (places.length && map.current) map.current.easeTo({ center: [places[0].longitude, places[0].latitude], zoom: Math.max(4.5, Math.min(6.5, map.current.getZoom())), duration: 700 })
      else {
        const country = countryByCode.get(viewed.visited[0])
        if (country && countryCollection.current && map.current) focusMapOnCountry(map.current, countryCollection.current, country.alpha2, 2.5)
      }
    } catch (error) {
      if (requestId === travelerMapRequestRef.current) setTravelerMapError(error instanceof Error ? error.message : t.travelerMapError)
    } finally {
      if (requestId === travelerMapRequestRef.current) setTravelerMapLoading(false)
    }
  }

  const returnToMyMap = () => {
    travelerMapRequestRef.current += 1
    setTravelerMapLoading(false)
    setTravelerMapError('')
    setViewingTraveler(null)
    setSelectedCountry(null)
    setActivePlaceId(null)
    setPendingPlace(null)
    setPlacePickMode(false)
    placeLookupRequest.current += 1
    setActiveView('map')
  }

  const selectMapStyle = (styleId: MapStyleId) => {
    if (styleId === mapStyleId) return
    const selectedStyle = MAP_STYLES.find(style => style.id === styleId)
    if (!selectedStyle) return
    setMapStyleId(styleId)
    map.current?.setStyle(selectedStyle.style)
  }

  const selectProjection = (nextProjection: ProjectionType) => {
    projectionRef.current = nextProjection
    setProjection(nextProjection)
    map.current?.setProjection({ type: nextProjection })
  }

  return (
    <main className={`app-shell${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
      <aside className="sidebar">
        <header className="brand">
          <div className="brand-mark" aria-hidden="true">🌍</div>
          <div>
            <h1>World Flag Tracker</h1>
            <p>{t.tagline}</p>
          </div>
        </header>

        <nav className="view-nav" aria-label={language === 'ko' ? '화면 선택' : 'Choose a view'}>
          <button type="button" className={activeView === 'map' ? 'active' : ''} onClick={returnToMyMap}><span>◎</span> {t.map}</button>
          <button type="button" className={activeView === 'ranking' ? 'active' : ''} onClick={() => setActiveView('ranking')}><span>♛</span> {t.ranking}</button>
        </nav>

        <div className="profile-chip">
          <div className="profile-identity">
            <span className="profile-avatar">{account ? [...profileName][0] : '🌐'}</span>
            {!account ? <>
              <span className="profile-name">{t.guest}</span>
              <button type="button" onClick={() => onLogin('login')}>{t.login}</button>
              <button type="button" onClick={() => onLogin('register')}>{t.signup}</button>
            </> : <>
              <span className="profile-name">{profileName || t.profileLoading} <small>({account.username})</small></span>
              <button type="button" onClick={() => { setNameDraft(profileName); setProfileNameError(''); setEditingName(true) }}>{t.saveName}</button>
            </>}
          </div>
          <div className="profile-preferences">
            <label className="language-switch" aria-label={t.language}><span>{t.language}</span><select value={language} onChange={event => setLanguage(event.target.value as Language)}><option value="ko">한국어</option><option value="en">English</option></select></label>
            <label className="theme-switch" aria-label={t.themeLabel}><span aria-hidden="true">◐</span><select value={theme} onChange={event => setTheme(event.target.value as Theme)} aria-label={t.themeLabel}><option value="dark">{t.themeDark}</option><option value="light">{t.themeLight}</option><option value="ocean">{t.themeOcean}</option><option value="forest">{t.themeForest}</option></select></label>
            {account && <button type="button" className="logout-button" onClick={onLogout} aria-label={t.logout}>{t.logout}</button>}
          </div>
        </div>

        {activeView === 'map' && <section className="stats-card" aria-label={language === 'ko' ? '방문 국가와 지역 통계' : 'Visited countries and places'}>
          <div>
            <span className="eyebrow">{viewingTraveler ? t.travelerMapEyebrow : t.travelMap}</span>
            <h2>{viewingTraveler?.displayName ?? t.travelStats}</h2>
          </div>
          <div className="stats-counts">
            <div className="stats-count"><span>{t.visitedCountries}</span><strong className="stat-number">{displayedVisitedCount}<small>{countryUnit(displayedVisitedCount)}</small></strong></div>
            <div className="stats-divider" aria-hidden="true" />
            <div className="stats-count"><span>{t.visitedRegions}</span><strong className="stat-number">{displayedSavedPlaces.length}<small>{placeUnit(displayedSavedPlaces.length)}</small></strong></div>
          </div>
        </section>}
        {persistenceStatus === 'error' && (
          <div className="save-error" role="alert">
          <span>{recordError || t.visitLoadError}</span>
            <button type="button" onClick={() => setRefreshToken(token => token + 1)}>{t.retry}</button>
          </div>
        )}

        {activeView === 'map' && <>
        <div className="country-heading">
          <h2>{t.countryList}</h2>
          <span>{countryStatus === 'ready' ? `${countries.length} ${t.countryCount}` : t.loading}</span>
        </div>
        <label className="search-box">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            placeholder={t.search}
            value={search}
            onChange={event => setSearch(event.target.value)}
            aria-label={t.search}
          />
          {search && <button type="button" className="clear-search" onClick={() => setSearch('')} aria-label={t.clearSearch}>×</button>}
        </label>

        <div className="country-list" aria-label={t.countryList}>
          {countryStatus === 'loading' && <p className="list-message">{t.countryLoading}</p>}
          {countryStatus === 'error' && <p className="list-message error-message">{t.countryError}</p>}
          {countryStatus === 'ready' && filteredCountries.length === 0 && <p className="list-message">{t.noResults}</p>}
          {filteredCountries.map(country => {
            const isVisited = displayedVisitedCountries.includes(country.code)
            const isSelected = selectedCountry === country.code
            return (
              <div
                key={country.code}
                className={`country-row${isVisited ? ' is-visited' : ''}${isSelected ? ' is-selected' : ''}`}
              >
                <button type="button" className="country-select" onClick={() => {
                  setSelectedCountry(country.code)
                  if (countryCollection.current && map.current) focusMapOnCountry(map.current, countryCollection.current, country.alpha2, 3.5)
                }} aria-pressed={isSelected}>
                  <CountryFlag className="country-flag" alpha2={country.alpha2} />
                  <span className="country-name">{countryDisplayName(country.alpha2, country.name, language)}<small>{country.code}</small></span>
                </button>
                <button
                  type="button"
                  className={`visit-indicator${isVisited ? ' checked' : ''}`}
                  aria-label={isVisited ? `${t.visited} · ${t.cancelVisit}` : t.unvisited}
                  title={isVisited ? t.cancelVisit : t.recordVisit}
                  disabled={Boolean(viewingTraveler || travelerMapLoading) || Boolean(account) && (persistenceStatus !== 'ready' || saving)}
                  onClick={() => void toggleVisit(country.code)}
                >
                  {isVisited ? '✓' : ''}
                </button>
              </div>
            )
          })}
        </div>
        </>}

        <footer className="sidebar-footer">
          <span className={`status-dot${persistenceStatus === 'ready' ? '' : ' status-offline'}`} />
          {!account ? t.guestFooter : persistenceStatus === 'ready' ? t.readyFooter : persistenceStatus === 'loading' ? t.loadingFooter : t.errorFooter}
        </footer>
      </aside>

      {!sidebarCollapsed && <button type="button" className="sidebar-backdrop" onClick={() => setSidebarCollapsed(true)} aria-label={t.closeMenu} />}
      <button
        type="button"
        className="sidebar-toggle"
        onClick={() => setSidebarCollapsed(collapsed => !collapsed)}
        aria-label={sidebarCollapsed ? t.openMenu : t.closeMenu}
        aria-expanded={!sidebarCollapsed}
        title={sidebarCollapsed ? t.openMenu : t.closeMenu}
      >{sidebarCollapsed ? '›' : '‹'}</button>

      <section ref={mapPanelRef} hidden={activeView !== 'map'} className="map-panel" aria-label={t.mapLabel}>
        <div ref={mapContainer} className="map-canvas" />
        {viewingTraveler && <div className="traveler-map-banner"><span>{viewingTraveler.displayName}<small>({viewingTraveler.username})</small></span><button type="button" onClick={() => setActiveView('ranking')}>{t.returnToRanking}</button><button type="button" onClick={returnToMyMap}>{t.returnToMyMap}</button></div>}
        {travelerMapLoading && <div className="traveler-map-status" role="status">{t.travelerMapLoading}</div>}
        {travelerMapError && <div className="traveler-map-status error-message" role="alert">{travelerMapError}</div>}
        {!viewingTraveler && !travelerMapLoading && !placePickMode && <div className="map-action-hint"><span className="map-action-desktop">{t.doubleClickHelp}</span><span className="map-action-mobile">{t.longPressHelp}</span></div>}
        <div ref={mapControlPanelRef} className="map-control-panel" aria-label={language === 'ko' ? '지도 표시 설정' : 'Map display settings'}>
          <div className="map-control-group projection-control-group">
            <div className="control-title">
              <span>SURFACE</span>
              <strong>{t.surface}</strong>
            </div>
            <div className="projection-choices" role="group" aria-label={t.surfaceAria}>
              {PROJECTIONS.map(option => (
                <button
                  type="button"
                  key={option.id}
                  className={`projection-choice${projection === option.id ? ' active' : ''}`}
                  aria-label={`${language === 'ko' ? ({globe:'지구본',mercator:'평면', 'vertical-perspective':'원근'} as const)[option.id] : ({globe:'Globe','mercator':'Flat','vertical-perspective':'Perspective'} as const)[option.id]}: ${language === 'ko' ? option.detail : ({globe:'Globe at low zoom, smoothly shifting to a flat view as you zoom in.',mercator:'A familiar rectangular world map.','vertical-perspective':'A spherical view from space.'} as const)[option.id]}`}
                  aria-pressed={projection === option.id}
                  title={language === 'ko' ? option.detail : ({globe:'Globe at low zoom, smoothly shifting to a flat view as you zoom in.',mercator:'A familiar rectangular world map.','vertical-perspective':'A spherical view from space.'} as const)[option.id]}
                  onClick={() => selectProjection(option.id)}
                >
                  <span aria-hidden="true">{option.icon}</span>
                  {language === 'ko' ? option.name : ({globe:'Globe',mercator:'Flat','vertical-perspective':'Perspective'} as const)[option.id]}
                </button>
              ))}
            </div>
          </div>

          <div className="control-separator" />

          <div className="map-control-group style-control-group">
            <div className="control-title">
              <span>BASEMAP</span>
              <strong>{t.style}</strong>
            </div>
            <div className="style-choices" role="group" aria-label={t.styleAria}>
              {MAP_STYLES.map(style => (
                <button
                  type="button"
                  key={style.id}
                  className={`style-choice tone-${style.tone}${mapStyleId === style.id ? ' active' : ''}`}
                  aria-label={`${language === 'ko' ? style.name : ({liberty:'Streets',bright:'Color',positron:'Minimal',dark:'Night',fiord:'Fiord',satellite:'Satellite'} as const)[style.id]} ${t.style}`}
                  aria-pressed={mapStyleId === style.id}
                  title={language === 'ko' ? `${style.name} 스타일로 전환` : `Switch to ${({liberty:'Streets',bright:'Color',positron:'Minimal',dark:'Night',fiord:'Fiord',satellite:'Satellite'} as const)[style.id]} style`}
                  onClick={() => selectMapStyle(style.id)}
                >
                  <span className="style-choice-icon" aria-hidden="true">{style.icon}</span>
                  <span>{language === 'ko' ? style.name : ({liberty:'Streets',bright:'Color',positron:'Minimal',dark:'Night',fiord:'Fiord',satellite:'Satellite'} as const)[style.id]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {mapStatus === 'loading' && <div className="map-message">{t.mapLoading}</div>}
        {mapStatus === 'error' && <div className="map-message error-message">{t.mapError}</div>}
        {placePickMode && <div className="place-pick-banner" role="status">
          <span><strong>{t.pickPlace}</strong><small>{t.pickPlaceHint}</small></span>
          <button type="button" onClick={() => { setPlacePickMode(false); placeLookupRequest.current += 1 }}>{t.cancel}</button>
        </div>}
        {selected && pendingPlace && pendingPlace.countryCode === selected.code && (
          <article className="place-editor">
            <button type="button" className="detail-close" onClick={() => { setPendingPlace(null); placeLookupRequest.current += 1; setPlaceLookupStatus('idle') }} aria-label={t.cancel}>×</button>
            <h3>{t.addPlace} · {countryDisplayName(selected.alpha2, selected.name, language)}</h3>
            <p>{t.coordinate}: {pendingPlace.latitude.toFixed(5)}, {pendingPlace.longitude.toFixed(5)}</p>
            <div className={`place-detected-name${placeLookupStatus === 'error' ? ' lookup-error' : ''}`}>
              <span>{placeLookupStatus === 'loading' ? t.placeLookupLoading : placeLookupStatus === 'error' ? (placeLookupErrorMessage || t.placeLookupError) : placeNameDraft[language]}</span>
              {placeLookupStatus === 'ready' && <small>{language === 'ko' ? `English: ${placeNameDraft.en} · ${t.detectedFromMap}` : `한국어: ${placeNameDraft.ko} · ${t.detectedFromMap}`}</small>}
            </div>
            <div className="place-editor-actions">
              {placeLookupStatus === 'error' && <button type="button" className="place-cancel-button" onClick={() => void lookupPlaceName(pendingPlace.latitude, pendingPlace.longitude)}>{t.retryLookup}</button>}
              <button type="button" className="place-cancel-button" onClick={() => { setPendingPlace(null); placeLookupRequest.current += 1; setPlaceLookupStatus('idle') }}>{t.cancel}</button>
              <button type="button" className="place-save-button" disabled={savingPlace || placeLookupStatus !== 'ready'} onClick={() => void savePlace()}>{savingPlace ? t.saving : t.savePlace}</button>
            </div>
          </article>
        )}
        {selected && !pendingPlace && (
          <article className="country-detail">
            <button type="button" className="detail-close" onClick={() => { setSelectedCountry(null); setActivePlaceId(null) }} aria-label={t.deselect}>×</button>
            <CountryFlag className="detail-flag" alpha2={selected.alpha2} />
            <div className="detail-copy">
              <h2>{countryDisplayName(selected.alpha2, selected.name, language)}</h2>
              <p>{selected.code} · {displayedVisitedCountries.includes(selected.code) ? t.visitedCountry : t.notVisitedCountry}</p>
            </div>
            {displayedSavedPlaces.some(place => place.countryCode === selected.code) && <div className="country-place-list">
              <strong>{language === 'ko' ? '기록한 위치' : 'Saved places'}</strong>
              {displayedSavedPlaces.filter(place => place.countryCode === selected.code).map(place => {
                const name = placeDisplayName(place, language)
                return <div className={`country-place-row${activePlaceId === place.id ? ' active' : ''}`} key={place.id}>
                  <button type="button" className="country-place-name" onClick={() => { setActivePlaceId(place.id); map.current?.easeTo({ center: [place.longitude, place.latitude], zoom: Math.max(5, map.current.getZoom()), duration: 650 }) }}>{name}<small>{place.latitude.toFixed(3)}, {place.longitude.toFixed(3)}</small></button>
                  {!viewingTraveler && <button type="button" className="country-place-delete" aria-label={`${t.removePlace}: ${name}`} onClick={() => setPlacePendingDelete(place)}>×</button>}
                </div>
              })}
            </div>}
          </article>
        )}
      </section>
      {activeView === 'ranking' && <section className="ranking-panel" aria-label={t.rankingLabel}>
        <header className="ranking-header">
          <span className="ranking-kicker">WORLD EXPLORERS</span>
          <h2>{t.rankingTitle}</h2>
          <p>{t.rankingSubtitle}</p>
          <div className="ranking-total">{t.participants} <strong>{leaderboard.length}</strong></div>
        </header>
        {leaderboardError && <p className="ranking-error" role="alert">{leaderboardError}</p>}
        <div className="ranking-toolbar">
          <label><span>{t.sortRankings}</span><select value={leaderboardSort} onChange={event => { setLeaderboardSort(event.target.value as typeof leaderboardSort); setLeaderboardPage(1) }}><option value="countries">{t.sortMostCountries}</option><option value="places">{t.sortMostPlaces}</option><option value="name">{t.sortName}</option></select></label>
          <label><span>{t.pageSize}</span><select value={leaderboardPageSize} onChange={event => { setLeaderboardPageSize(Number(event.target.value)); setLeaderboardPage(1) }}><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option></select></label>
        </div>
        {!leaderboardError && leaderboard.length === 0 ? <div className="ranking-empty"><span>🧭</span><h3>{t.firstTraveler}</h3><p>{t.rankingPrompt}</p><button type="button" onClick={returnToMyMap}>{t.recordOnMap}</button></div> : (
          <ol className="ranking-list">
            {visibleLeaderboard.map((traveler, index) => {
              const rank = (currentLeaderboardPage - 1) * leaderboardPageSize + index + 1
              return <li key={traveler.userId} className={`ranking-row${traveler.userId === userId ? ' is-me' : ''}`} role="button" tabIndex={0} aria-label={`${t.openTravelerMap}: ${traveler.displayName} (${traveler.username})`} onClick={() => void openTravelerMap(traveler)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); void openTravelerMap(traveler) } }}>
              <span className={`rank-medal rank-${rank}`}>{rank <= 3 ? ['🥇', '🥈', '🥉'][rank - 1] : String(rank).padStart(2, '0')}</span>
              <span className="rank-avatar">{[...traveler.displayName][0]}</span>
              <span className="rank-name"><span className="rank-display-name">{traveler.displayName}</span><span className="rank-username">({traveler.username})</span>{traveler.userId === userId && <small className="rank-me">{t.me}</small>}<small className="rank-map-hint">{t.openTravelerMap} ↗</small></span>
              <span className="rank-counts">
                <strong className="rank-count">{traveler.visitedCount}<small>{t.rankCountries}</small></strong>
                <strong className="rank-count">{traveler.placeCount}<small>{t.rankPlaces}</small></strong>
              </span>
              <span className="rank-progress"><i style={{ width: `${Math.min(100, ((leaderboardSort === 'places' ? traveler.placeCount : traveler.visitedCount) / maxLeaderboardScore) * 100)}%` }} /></span>
            </li>
            })}
          </ol>
        )}
        {leaderboard.length > 0 && <nav className="ranking-pagination" aria-label={t.rankingLabel}>
          <button type="button" disabled={currentLeaderboardPage <= 1} onClick={() => setLeaderboardPage(page => Math.max(1, page - 1))}>{t.previousPage}</button>
          <span>{t.pageOf.replace('{current}', String(currentLeaderboardPage)).replace('{total}', String(leaderboardPageCount))}</span>
          <button type="button" disabled={currentLeaderboardPage >= leaderboardPageCount} onClick={() => setLeaderboardPage(page => Math.min(leaderboardPageCount, page + 1))}>{t.nextPage}</button>
        </nav>}
        <p className="ranking-note">{t.rankingNote}</p>
      </section>}
      {placePendingDelete && <div className="confirm-overlay">
        <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="place-delete-title" aria-describedby="place-delete-message">
          <span className="confirm-dialog-icon" aria-hidden="true">!</span>
          <div className="confirm-dialog-copy">
            <h2 id="place-delete-title">{t.removePlace}</h2>
            <p id="place-delete-message">{t.confirmRemovePlace.replace('{name}', placeDisplayName(placePendingDelete, language))}</p>
          </div>
          <div className="confirm-dialog-actions">
            <button type="button" className="confirm-cancel-button" disabled={deletingPlace} onClick={() => setPlacePendingDelete(null)}>{t.cancel}</button>
            <button type="button" className="confirm-delete-button" disabled={deletingPlace} onClick={() => void deletePlace(placePendingDelete.id)}>{deletingPlace ? t.deletingPlace : t.confirmRemoveAction}</button>
          </div>
        </section>
      </div>}
      {editingName && account && <div className="profile-edit-overlay" onMouseDown={event => { if (event.target === event.currentTarget && !savingName) setEditingName(false) }}>
        <section className="profile-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="profile-edit-title">
          <button type="button" className="profile-edit-close" onClick={() => setEditingName(false)} disabled={savingName} aria-label={t.cancel}>×</button>
          <span className="profile-edit-icon" aria-hidden="true">✎</span>
          <h2 id="profile-edit-title">{t.saveName}</h2>
          <p>{t.leaderboardName}</p>
          <label htmlFor="profile-display-name">{t.nickname}</label>
          <input id="profile-display-name" autoFocus maxLength={20} value={nameDraft} onChange={event => { setNameDraft(event.target.value); setProfileNameError('') }} onKeyDown={event => { if (event.key === 'Enter') void saveProfileName(); if (event.key === 'Escape' && !savingName) setEditingName(false) }} />
          <div className="profile-edit-meta"><span role="alert">{profileNameError}</span><small>{nameDraft.length}/20</small></div>
          <div className="profile-edit-actions">
            <button type="button" className="profile-edit-cancel" onClick={() => setEditingName(false)} disabled={savingName}>{t.cancel}</button>
            <button type="button" className="profile-edit-save" onClick={() => void saveProfileName()} disabled={savingName}>{savingName ? t.saving : t.save}</button>
          </div>
        </section>
      </div>}
    </main>
  )
}

export default function App() {
  const [theme, setThemeState] = useState<Theme>(() => {
    const saved = localStorage.getItem('world-flag-tracker-theme')
    return saved === 'light' || saved === 'ocean' || saved === 'forest' || saved === 'dark' ? saved : 'dark'
  })
  const setTheme = (next: Theme) => {
    localStorage.setItem('world-flag-tracker-theme', next)
    document.documentElement.dataset.theme = next
    setThemeState(next)
  }
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('world-flag-tracker-language')
    return saved === 'ko' || saved === 'en' ? saved : navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en'
  })
  const setLanguage = (next: Language) => {
    localStorage.setItem('world-flag-tracker-language', next)
    document.documentElement.lang = next
    setLanguageState(next)
  }
  const t = TEXT[language]
  const [account, setAccount] = useState<Account | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authUnavailable, setAuthUnavailable] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    const controller = new AbortController()
    apiFetch('/api/me', { signal: controller.signal })
      .then(async response => {
        if (response.status === 401) {
          setStoredSessionToken(null)
          return null
        }
        if (!response.ok) throw new Error(t.serverUnavailable)
        const data = await response.json() as { account?: Account }
        return data.account ?? null
      })
      .then(currentAccount => { if (!controller.signal.aborted) setAccount(currentAccount) })
      .catch(() => { if (!controller.signal.aborted) setAuthUnavailable(true) })
      .finally(() => { if (!controller.signal.aborted) setAuthLoading(false) })
    return () => controller.abort()
  }, [])

  const logout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined)
    setStoredSessionToken(null)
    setAccount(null)
  }

  if (authLoading) return <div className="auth-loading">{t.authLoading}</div>
  return <>
    <TrackerApp
      account={account}
      language={language}
      setLanguage={setLanguage}
      theme={theme}
      setTheme={setTheme}
      onLogout={() => void logout()}
      onLogin={mode => { setAuthMode(mode ?? 'login'); setAuthOpen(true) }}
    />
    {authOpen && !account && <AuthScreen
      key={authMode}
      initialMode={authMode}
      language={language}
      onAuthenticated={currentAccount => { setAccount(currentAccount); setAuthOpen(false) }}
      onClose={() => setAuthOpen(false)}
      serverError={authUnavailable ? t.loginUnavailable : ''}
    />}
  </>
}

function AuthScreen({ onAuthenticated, serverError, onClose, initialMode, language }: { onAuthenticated: (account: Account) => void; serverError: string; onClose: () => void; initialMode: 'login' | 'register'; language: Language }) {
  const t = TEXT[language]
  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [passwordAgain, setPasswordAgain] = useState('')
  const [error, setError] = useState(serverError)
  const [busy, setBusy] = useState(false)
  const passwordCriteria = [
    { label: language === 'ko' ? '8~128자' : '8–128 characters', valid: password.length >= 8 && password.length <= 128 },
    { label: language === 'ko' ? '영문 대문자 포함' : 'An uppercase letter', valid: /[A-Z]/.test(password) },
    { label: language === 'ko' ? '숫자 포함' : 'A number', valid: /[0-9]/.test(password) },
    { label: language === 'ko' ? '특수문자 포함' : 'A symbol', valid: /[^A-Za-z0-9]/.test(password) },
  ]

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    if (mode === 'register' && passwordCriteria.some(criteria => !criteria.valid)) return setError(t.passwordCriteria)
    if (mode === 'register' && password !== passwordAgain) return setError(t.passwordMismatch)
    setBusy(true)
    try {
      const response = await apiFetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, ...(mode === 'register' ? { displayName } : {}) }),
      })
      const data = await response.json() as { account?: Account; sessionToken?: string; error?: string }
      if (!response.ok || !data.account) throw new Error(localizedApiError(data.error, language) || t.requestFailed)
      if (typeof data.sessionToken === 'string' && data.sessionToken) setStoredSessionToken(data.sessionToken)
      onAuthenticated(data.account)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t.serverUnavailable)
    } finally { setBusy(false) }
  }

  return <main className="auth-screen auth-modal">
    <section className="auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <button type="button" className="auth-close" onClick={onClose} aria-label={t.authClose}>×</button>
      <div className="auth-brand-mark">🌍</div>
      <span className="auth-kicker">WORLD FLAG TRACKER</span>
      <h1 id="auth-title">{mode === 'login' ? t.loginTitle : t.signupTitle}</h1>
      <p className="auth-intro">{mode === 'login' ? t.loginIntro : t.signupIntro}</p>
      <div className="auth-tabs" role="tablist" aria-label={t.accountMenu}>
        <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError('') }}>{t.login}</button>
        <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setError('') }}>{language === 'ko' ? '회원가입' : 'Create account'}</button>
      </div>
      <form className="auth-form" onSubmit={event => void submit(event)}>
        {mode === 'register' && <label>{t.travelerNickname}<input required maxLength={20} autoComplete="nickname" placeholder={t.leaderboardName} value={displayName} onChange={event => setDisplayName(event.target.value)} /></label>}
        <label>{t.username}<input required minLength={3} maxLength={20} autoComplete="username" placeholder={t.usernamePlaceholder} value={username} onChange={event => setUsername(event.target.value)} /></label>
        <label>{t.password}<input required minLength={8} maxLength={128} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'login' ? t.passwordPlaceholder : t.passwordRulePlaceholder} value={password} onChange={event => setPassword(event.target.value)} /></label>
        {mode === 'register' && <ul className="password-rules" aria-label={t.passwordRules}>
          {passwordCriteria.map(criteria => <li className={criteria.valid ? 'met' : ''} key={criteria.label}><span>{criteria.valid ? '✓' : '○'}</span>{criteria.label}</li>)}
        </ul>}
        {mode === 'register' && <label>{t.passwordAgain}<input required minLength={8} maxLength={128} type="password" autoComplete="new-password" placeholder={t.passwordAgainPlaceholder} value={passwordAgain} onChange={event => setPasswordAgain(event.target.value)} /></label>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="auth-submit" type="submit" disabled={busy}>{busy ? t.processing : mode === 'login' ? t.login : t.createAccount}</button>
      </form>
    </section>
  </main>
}
