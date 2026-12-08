import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'

const COUNTRIES_URL = 'https://raw.githubusercontent.com/datasets/geo-countries/main/data/countries.geojson'
const COUNTRY_SOURCE_ID = 'tracker-countries'
const COUNTRY_FILL_ID = 'tracker-countries-fill'
const COUNTRY_LINE_ID = 'tracker-countries-line'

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

type Country = {
  code: string
  alpha2: string
  name: string
}

type CountryCollection = GeoJSON.FeatureCollection<GeoJSON.Geometry, Record<string, unknown>>
type RankedTraveler = { userId: string; username: string; displayName: string; visitedCount: number }
type Account = { id: string; username: string; displayName: string }

function attachCountryLayers(
  mapInstance: maplibregl.Map,
  collection: CountryCollection,
  visitedCodes: Set<string>,
  selectedCode: string | null,
) {
  if (!mapInstance.getSource(COUNTRY_SOURCE_ID)) {
    mapInstance.addSource(COUNTRY_SOURCE_ID, { type: 'geojson', data: collection })
  }

  const firstLabelLayer = mapInstance.getStyle().layers?.find(layer => layer.type === 'symbol')?.id
  if (!mapInstance.getLayer(COUNTRY_FILL_ID)) {
    mapInstance.addLayer({
      id: COUNTRY_FILL_ID,
      type: 'fill',
      source: COUNTRY_SOURCE_ID,
      paint: {
        'fill-color': [
          'case',
          ['boolean', ['feature-state', 'selected'], false], '#22d3ee',
          ['boolean', ['feature-state', 'visited'], false], '#2f80ed',
          '#6f88a8',
        ],
        'fill-opacity': [
          'case',
          ['boolean', ['feature-state', 'selected'], false], 0.78,
          ['boolean', ['feature-state', 'visited'], false], 0.72,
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
          ['boolean', ['feature-state', 'selected'], false], '#cffafe',
          ['boolean', ['feature-state', 'visited'], false], '#80c2ff',
          '#92a5bd',
        ],
        'line-opacity': 0.8,
        'line-width': [
          'case',
          ['boolean', ['feature-state', 'selected'], false], 1.7,
          ['boolean', ['feature-state', 'visited'], false], 1.45,
          0.5,
        ],
      },
    }, firstLabelLayer)
  }

  for (const feature of collection.features) {
    const code = typeof feature.id === 'string' ? feature.id : null
    if (!code) continue
    mapInstance.setFeatureState(
      { source: COUNTRY_SOURCE_ID, id: code },
      { visited: visitedCodes.has(code), selected: selectedCode === code },
    )
  }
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

function focusMapOnCountry(mapInstance: maplibregl.Map, collection: CountryCollection, alpha2: string) {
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
  mapInstance.easeTo({ center: bounds.getCenter(), zoom: 1.35, duration: 0 })
}

function TrackerApp({ account, onLogout, onLogin }: { account: Account | null; onLogout: () => void; onLogin: (mode?: 'login' | 'register') => void }) {
  const userId = account?.id ?? null
  const mapContainer = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const countryCollection = useRef<CountryCollection | null>(null)
  const visitedCodesRef = useRef(new Set<string>())
  const selectedCountryRef = useRef<string | null>(null)
  const projectionRef = useRef<ProjectionType>('globe')
  const [countries, setCountries] = useState<Country[]>([])
  const [visitedCountries, setVisitedCountries] = useState<string[]>([])
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null)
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
  const [savingName, setSavingName] = useState(false)
  const [activeView, setActiveView] = useState<'map' | 'ranking'>('map')
  const [leaderboard, setLeaderboard] = useState<RankedTraveler[]>([])
  const [leaderboardError, setLeaderboardError] = useState('')

  const countryByCode = useMemo(() => new Map(countries.map(country => [country.code, country])), [countries])
  const filteredCountries = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    const matched = query
      ? countries.filter(country => country.name.toLocaleLowerCase().includes(query) || country.code.toLowerCase().includes(query))
      : countries
    return [...matched].sort((a, b) => a.name.localeCompare(b.name))
  }, [countries, search])
  const selected = selectedCountry ? countryByCode.get(selectedCountry) : undefined
  const visitedCount = visitedCountries.length
  visitedCodesRef.current = new Set(visitedCountries)
  selectedCountryRef.current = selectedCountry

  useEffect(() => {
    setProfileName(account?.displayName ?? '')
    setNameDraft(account?.displayName ?? '')
    setEditingName(false)
  }, [account?.id, account?.displayName])

  useEffect(() => {
    const controller = new AbortController()
    if (!account) {
      setVisitedCountries([])
      setPersistenceStatus('ready')
      setRecordError('')
      return () => controller.abort()
    }
    setPersistenceStatus('loading')
    setRecordError('')
    fetch('/api/visits', { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error(`방문 기록을 불러오지 못했습니다 (${response.status})`)
        return response.json() as Promise<{ visited?: unknown }>
      })
      .then(data => {
        if (!Array.isArray(data.visited)) throw new Error('방문 기록을 불러오지 못했어요.')
        setVisitedCountries(data.visited.filter((code): code is string => typeof code === 'string' && /^[A-Z]{3}$/.test(code)))
        setPersistenceStatus('ready')
      })
      .catch(error => {
        if (controller.signal.aborted) return
        setPersistenceStatus('error')
        setRecordError('방문 기록을 불러오지 못했어요. 다시 시도해 주세요.')
      })
    return () => controller.abort()
  }, [refreshToken, userId])

  useEffect(() => {
    if (activeView !== 'ranking') return
    const controller = new AbortController()
    setLeaderboardError('')
    fetch('/api/leaderboard', { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('순위 정보를 불러오지 못했습니다.')
        return response.json() as Promise<{ leaderboard?: RankedTraveler[] }>
      })
      .then(data => setLeaderboard(Array.isArray(data.leaderboard) ? data.leaderboard : []))
      .catch(error => { if (!controller.signal.aborted) setLeaderboardError(error instanceof Error ? error.message : '순위 정보를 불러오지 못했습니다.') })
    return () => controller.abort()
  }, [activeView, visitedCountries])

  const saveProfileName = async () => {
    const displayName = nameDraft.trim()
    if (!displayName || displayName.length > 20) return
    setSavingName(true)
    try {
      const response = await fetch('/api/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName }) })
      const data = await response.json() as { displayName?: string; error?: string }
      if (!response.ok) throw new Error(data.error || '별칭을 저장하지 못했습니다.')
      setProfileName(data.displayName ?? displayName)
      setEditingName(false)
    } catch (error) {
      setLeaderboardError(error instanceof Error ? error.message : '별칭을 저장하지 못했습니다.')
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
          const alpha2Value = properties['ISO3166-1-Alpha-2']
          const alpha2 = typeof alpha2Value === 'string' ? alpha2Value : ''
          const nameValue = properties.name ?? properties.ADMIN ?? properties.NAME
          const name = typeof nameValue === 'string' ? nameValue : code
          const mapFeature: GeoJSON.Feature<GeoJSON.Geometry, Record<string, unknown>> = {
            ...feature,
            id: code,
            properties: { ...properties, trackerCode: code, trackerAlpha2: alpha2, trackerName: name },
          }
          validCountries.push({ code, alpha2, name })
          return [mapFeature]
        })

        if (controller.signal.aborted) return
        countryCollection.current = { type: 'FeatureCollection', features }
        attachCountryLayers(mapInstance, countryCollection.current, visitedCodesRef.current, selectedCountryRef.current)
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
    mapInstance.on('click', COUNTRY_FILL_ID, event => {
      const code = event.features?.[0]?.properties?.trackerCode
      if (typeof code === 'string') setSelectedCountry(code)
    })
    mapInstance.on('mouseenter', COUNTRY_FILL_ID, () => { mapInstance.getCanvas().style.cursor = 'pointer' })
    mapInstance.on('mouseleave', COUNTRY_FILL_ID, () => { mapInstance.getCanvas().style.cursor = '' })

    return () => {
      controller.abort()
      mapInstance.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    const mapInstance = map.current
    if (!mapInstance?.getSource(COUNTRY_SOURCE_ID)) return
    for (const country of countries) {
      mapInstance.setFeatureState(
        { source: COUNTRY_SOURCE_ID, id: country.code },
        { visited: visitedCountries.includes(country.code), selected: selectedCountry === country.code },
      )
    }
  }, [countries, selectedCountry, visitedCountries])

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
      const response = await fetch(`/api/visits/${encodeURIComponent(code)}`, {
        method: wasVisited ? 'DELETE' : 'PUT',
      })
      const data = await response.json() as { visited?: unknown; error?: string }
      if (!response.ok) throw new Error(data.error || `방문 기록 저장에 실패했습니다 (${response.status})`)
      if (!Array.isArray(data.visited)) throw new Error('방문 기록을 저장하지 못했어요.')
      setVisitedCountries(data.visited.filter((country): country is string => typeof country === 'string' && /^[A-Z]{3}$/.test(country)))
    } catch (error) {
      setRecordError(error instanceof Error ? error.message : '방문 기록을 저장하지 못했습니다.')
      setPersistenceStatus('error')
    } finally {
      setSaving(false)
    }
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
    <main className="app-shell">
      <aside className="sidebar">
        <header className="brand">
          <div className="brand-mark" aria-hidden="true">🌍</div>
          <div>
            <h1>World Flag Tracker</h1>
            <p>다녀온 나라를 지도에 기록하세요</p>
          </div>
        </header>

        <nav className="view-nav" aria-label="화면 선택">
          <button type="button" className={activeView === 'map' ? 'active' : ''} onClick={() => setActiveView('map')}><span>◎</span> 내 지도</button>
          <button type="button" className={activeView === 'ranking' ? 'active' : ''} onClick={() => setActiveView('ranking')}><span>♛</span> 여행자 랭킹</button>
        </nav>

        <div className="profile-chip">
          <span className="profile-avatar">{account ? [...profileName][0] : '🌐'}</span>
          {!account ? (
            <>
              <span className="profile-name">게스트로 둘러보는 중</span>
              <button type="button" onClick={() => onLogin('login')}>로그인</button>
              <button type="button" onClick={() => onLogin('register')}>가입</button>
            </>
          ) : editingName ? (
            <>
              <input aria-label="여행자 별칭" maxLength={20} value={nameDraft} onChange={event => setNameDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') void saveProfileName() }} />
              <button type="button" onClick={() => void saveProfileName()} disabled={savingName}>{savingName ? '저장…' : '저장'}</button>
            </>
          ) : (
            <>
              <span className="profile-name">{profileName || '프로필 불러오는 중'} <small>({account.username})</small></span>
              <button type="button" onClick={() => { setNameDraft(profileName); setEditingName(true) }}>별칭 변경</button>
            </>
          )}
          {account && <button type="button" className="logout-button" onClick={onLogout} aria-label="로그아웃">나가기</button>}
        </div>

        {activeView === 'map' && <section className="stats-card" aria-label="방문 국가 통계">
          <div>
            <span className="eyebrow">MY TRAVEL MAP</span>
            <h2>방문한 나라</h2>
          </div>
          <div className="stat-number">{visitedCount}<span>개국</span></div>
        </section>}
        {persistenceStatus === 'error' && (
          <div className="save-error" role="alert">
          <span>{recordError || '방문 기록을 불러오지 못했어요.'}</span>
            <button type="button" onClick={() => setRefreshToken(token => token + 1)}>다시 연결</button>
          </div>
        )}

        {activeView === 'map' && <>
        <div className="country-heading">
          <h2>국가 목록</h2>
          <span>{countryStatus === 'ready' ? `${countries.length}개 국가` : '불러오는 중'}</span>
        </div>
        <label className="search-box">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            placeholder="국가명 또는 코드 검색"
            value={search}
            onChange={event => setSearch(event.target.value)}
            aria-label="국가명 또는 코드 검색"
          />
          {search && <button type="button" className="clear-search" onClick={() => setSearch('')} aria-label="검색 지우기">×</button>}
        </label>

        <div className="country-list" aria-label="국가 목록">
          {countryStatus === 'loading' && <p className="list-message">세계 국가 정보를 불러오고 있어요…</p>}
          {countryStatus === 'error' && <p className="list-message error-message">국가 정보를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.</p>}
          {countryStatus === 'ready' && filteredCountries.length === 0 && <p className="list-message">검색 결과가 없습니다.</p>}
          {filteredCountries.map(country => {
            const isVisited = visitedCountries.includes(country.code)
            const isSelected = selectedCountry === country.code
            return (
              <button
                type="button"
                key={country.code}
                className={`country-row${isVisited ? ' is-visited' : ''}${isSelected ? ' is-selected' : ''}`}
                onClick={() => setSelectedCountry(country.code)}
                aria-pressed={isSelected}
              >
                <CountryFlag className="country-flag" alpha2={country.alpha2} />
                <span className="country-name">{country.name}<small>{country.code}</small></span>
                <span className={`visit-indicator${isVisited ? ' checked' : ''}`} aria-label={isVisited ? '방문 완료' : '미방문'}>
                  {isVisited ? '✓' : ''}
                </span>
              </button>
            )
          })}
        </div>
        </>}

        <footer className="sidebar-footer">
          <span className={`status-dot${persistenceStatus === 'ready' ? '' : ' status-offline'}`} />
          {!account ? '게스트 모드 · 기록하려면 로그인하세요' : persistenceStatus === 'ready' ? '방문 기록이 준비됐어요' : persistenceStatus === 'loading' ? '방문 기록을 불러오는 중' : '방문 기록을 불러오지 못했어요'}
        </footer>
      </aside>

      {activeView === 'map' ? <section className="map-panel" aria-label="세계 지도">
        <div ref={mapContainer} className="map-canvas" />
        <div className="map-control-panel" aria-label="지도 표시 설정">
          <div className="map-control-group projection-control-group">
            <div className="control-title">
              <span>SURFACE</span>
              <strong>지도 표면</strong>
            </div>
            <div className="projection-choices" role="group" aria-label="지도 표면 방식">
              {PROJECTIONS.map(option => (
                <button
                  type="button"
                  key={option.id}
                  className={`projection-choice${projection === option.id ? ' active' : ''}`}
                  aria-label={`${option.name}: ${option.detail}`}
                  aria-pressed={projection === option.id}
                  title={option.detail}
                  onClick={() => selectProjection(option.id)}
                >
                  <span aria-hidden="true">{option.icon}</span>
                  {option.name}
                </button>
              ))}
            </div>
          </div>

          <div className="control-separator" />

          <div className="map-control-group style-control-group">
            <div className="control-title">
              <span>BASEMAP</span>
              <strong>지도 스타일</strong>
            </div>
            <div className="style-choices" role="group" aria-label="지도 스타일">
              {MAP_STYLES.map(style => (
                <button
                  type="button"
                  key={style.id}
                  className={`style-choice tone-${style.tone}${mapStyleId === style.id ? ' active' : ''}`}
                  aria-label={`${style.name} 지도 스타일`}
                  aria-pressed={mapStyleId === style.id}
                  title={`${style.name} 스타일로 전환`}
                  onClick={() => selectMapStyle(style.id)}
                >
                  <span className="style-choice-icon" aria-hidden="true">{style.icon}</span>
                  <span>{style.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="map-legend">
          <span><i className="legend-swatch visited-swatch" />방문 완료</span>
          <span><i className="legend-swatch selected-swatch" />선택한 국가</span>
        </div>
        {mapStatus === 'loading' && <div className="map-message">지도를 불러오는 중…</div>}
        {mapStatus === 'error' && <div className="map-message error-message">지도를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</div>}
        {selected && (
          <article className="country-detail">
            <button type="button" className="detail-close" onClick={() => setSelectedCountry(null)} aria-label="선택 해제">×</button>
            <CountryFlag className="detail-flag" alpha2={selected.alpha2} />
            <div className="detail-copy">
              <h2>{selected.name}</h2>
              <p>{selected.code} · {visitedCountries.includes(selected.code) ? '방문한 국가' : '아직 방문하지 않은 국가'}</p>
            </div>
            <button
              type="button"
              className={`visit-button${visitedCountries.includes(selected.code) ? ' remove-visit' : ''}`}
              disabled={persistenceStatus !== 'ready' || saving}
              onClick={() => toggleVisit(selected.code)}
            >
              {!account ? '로그인 후 기록' : saving ? '저장 중…' : visitedCountries.includes(selected.code) ? '방문 기록 취소' : '방문 기록하기'}
            </button>
          </article>
        )}
      </section> : <section className="ranking-panel" aria-label="여행자 랭킹">
        <header className="ranking-header">
          <span className="ranking-kicker">WORLD EXPLORERS</span>
          <h2>세계를 가장 많이 여행한 사람</h2>
          <p>기록된 방문 국가 수로 보는 여행자 순위</p>
          <div className="ranking-total">참여 여행자 <strong>{leaderboard.length}</strong></div>
        </header>
        {leaderboardError && <p className="ranking-error" role="alert">{leaderboardError}</p>}
        {!leaderboardError && leaderboard.length === 0 ? <div className="ranking-empty"><span>🧭</span><h3>첫 여행자 기록을 기다리고 있어요</h3><p>내 지도에 방문한 나라를 기록하면 랭킹에 참여할 수 있어요.</p><button type="button" onClick={() => setActiveView('map')}>내 지도에서 기록하기</button></div> : (
          <ol className="ranking-list">
            {leaderboard.map((traveler, index) => <li key={traveler.userId} className={`ranking-row${traveler.userId === userId ? ' is-me' : ''}`}>
              <span className={`rank-medal rank-${index + 1}`}>{index < 3 ? ['🥇', '🥈', '🥉'][index] : String(index + 1).padStart(2, '0')}</span>
              <span className="rank-avatar">{[...traveler.displayName][0]}</span>
              <span className="rank-name"><span className="rank-display-name">{traveler.displayName}</span><span className="rank-username">({traveler.username})</span>{traveler.userId === userId && <small>나</small>}</span>
              <strong className="rank-count">{traveler.visitedCount}<small>개국</small></strong>
              <span className="rank-progress"><i style={{ width: `${Math.min(100, (traveler.visitedCount / Math.max(1, leaderboard[0]?.visitedCount ?? 1)) * 100)}%` }} /></span>
            </li>)}
          </ol>
        )}
        <p className="ranking-note">계정에 저장된 방문 기록을 기준으로 순위를 집계합니다.</p>
      </section>}
    </main>
  )
}

export default function App() {
  const [account, setAccount] = useState<Account | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authUnavailable, setAuthUnavailable] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/me', { signal: controller.signal })
      .then(async response => {
        if (response.status === 401) return null
        if (!response.ok) throw new Error('로그인 서버에 연결할 수 없습니다.')
        const data = await response.json() as { account?: Account }
        return data.account ?? null
      })
      .then(currentAccount => { if (!controller.signal.aborted) setAccount(currentAccount) })
      .catch(() => { if (!controller.signal.aborted) setAuthUnavailable(true) })
      .finally(() => { if (!controller.signal.aborted) setAuthLoading(false) })
    return () => controller.abort()
  }, [])

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined)
    setAccount(null)
  }

  if (authLoading) return <div className="auth-loading">지도와 기록을 준비하는 중…</div>
  return <>
    <TrackerApp
      account={account}
      onLogout={() => void logout()}
      onLogin={mode => { setAuthMode(mode ?? 'login'); setAuthOpen(true) }}
    />
    {authOpen && !account && <AuthScreen
      key={authMode}
      initialMode={authMode}
      onAuthenticated={currentAccount => { setAccount(currentAccount); setAuthOpen(false) }}
      onClose={() => setAuthOpen(false)}
      serverError={authUnavailable ? '로그인할 수 없습니다. 잠시 후 다시 시도해 주세요.' : ''}
    />}
  </>
}

function AuthScreen({ onAuthenticated, serverError, onClose, initialMode }: { onAuthenticated: (account: Account) => void; serverError: string; onClose: () => void; initialMode: 'login' | 'register' }) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [passwordAgain, setPasswordAgain] = useState('')
  const [error, setError] = useState(serverError)
  const [busy, setBusy] = useState(false)
  const passwordCriteria = [
    { label: '8~128자', valid: password.length >= 8 && password.length <= 128 },
    { label: '영문 대문자 포함', valid: /[A-Z]/.test(password) },
    { label: '숫자 포함', valid: /[0-9]/.test(password) },
    { label: '특수문자 포함', valid: /[^A-Za-z0-9]/.test(password) },
  ]

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    if (mode === 'register' && passwordCriteria.some(criteria => !criteria.valid)) return setError('비밀번호 조건을 모두 충족해 주세요.')
    if (mode === 'register' && password !== passwordAgain) return setError('비밀번호가 서로 다릅니다.')
    setBusy(true)
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, ...(mode === 'register' ? { displayName } : {}) }),
      })
      const data = await response.json() as { account?: Account; error?: string }
      if (!response.ok || !data.account) throw new Error(data.error || '요청을 처리하지 못했습니다.')
      onAuthenticated(data.account)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : '로그인 서버에 연결할 수 없습니다.')
    } finally { setBusy(false) }
  }

  return <main className="auth-screen auth-modal">
    <section className="auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <button type="button" className="auth-close" onClick={onClose} aria-label="로그인 창 닫기">×</button>
      <div className="auth-brand-mark">🌍</div>
      <span className="auth-kicker">WORLD FLAG TRACKER</span>
      <h1 id="auth-title">{mode === 'login' ? '로그인하고 여행을 기록해요' : '여행 기록을 시작해요'}</h1>
      <p className="auth-intro">{mode === 'login' ? '로그인해 여행 기록을 이어서 확인하세요.' : '가입해 방문 기록과 랭킹을 시작하세요.'}</p>
      <div className="auth-tabs" role="tablist" aria-label="계정 메뉴">
        <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError('') }}>로그인</button>
        <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setError('') }}>회원가입</button>
      </div>
      <form className="auth-form" onSubmit={event => void submit(event)}>
        {mode === 'register' && <label>여행자 별칭<input required maxLength={20} autoComplete="nickname" placeholder="랭킹에 표시할 이름" value={displayName} onChange={event => setDisplayName(event.target.value)} /></label>}
        <label>아이디<input required minLength={3} maxLength={20} autoComplete="username" placeholder="영문, 숫자, 밑줄 3~20자" value={username} onChange={event => setUsername(event.target.value)} /></label>
        <label>비밀번호<input required minLength={8} maxLength={128} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'login' ? '비밀번호를 입력해 주세요' : '대문자·숫자·특수문자 포함'} value={password} onChange={event => setPassword(event.target.value)} /></label>
        {mode === 'register' && <ul className="password-rules" aria-label="비밀번호 조건">
          {passwordCriteria.map(criteria => <li className={criteria.valid ? 'met' : ''} key={criteria.label}><span>{criteria.valid ? '✓' : '○'}</span>{criteria.label}</li>)}
        </ul>}
        {mode === 'register' && <label>비밀번호 확인<input required minLength={8} maxLength={128} type="password" autoComplete="new-password" placeholder="비밀번호를 다시 입력해 주세요" value={passwordAgain} onChange={event => setPasswordAgain(event.target.value)} /></label>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="auth-submit" type="submit" disabled={busy}>{busy ? '처리 중…' : mode === 'login' ? '로그인' : '계정 만들기'}</button>
      </form>
    </section>
  </main>
}
