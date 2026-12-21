<div align="center">
  <img src="[https://raw.githubusercontent.com/jeffreymooiweer/Top-2000-Alltime/refs/heads/main/public/Image/NPO_Radio_2_Top_2000_logo.png]"(https://github.com/jeffreymooiweer/Top-2000-Alltime/blob/main/public/Image/NPO_Radio_2_Top_2000_logo.png?raw=true)" alt="NPO Radio 2 Top 2000 Logo" width="400"/>
</div>

# Top 2000 Allertijden

Een interactieve webapplicatie die de NPO Radio 2 Top 2000 Allertijden berekent en visualiseert op basis van historische noteringen. De applicatie haalt data op van Wikipedia en berekent automatisch de allertijden-lijst op basis van een puntensysteem.

## 🎵 Over het Project

De Top 2000 Allertijden is een berekening van de beste nummers aller tijden op basis van alle historische Top 2000 noteringen. Het project scrapet automatisch de meest actuele data van Wikipedia en berekent scores waarbij:
- **Plek 1** = 2000 punten
- **Plek 2000** = 1 punt
- **Niet in de lijst** = 0 punten

De totale score van een nummer is de som van alle punten die het heeft behaald over alle jaren heen.

## ✨ Features

- 📊 **Allertijden Lijst**: Automatische berekening van de Top 2000 Allertijden op basis van historische data
- 📅 **Jaaroverzicht**: Bekijk de Top 2000 per jaar (vanaf 1999)
- 🔍 **Zoekfunctie**: Zoek op artiest of titel
- 📈 **Ranking Grafieken**: Visualiseer de historische noteringen van elk nummer
- 🎵 **Audio Previews**: Luister naar 30-seconden previews via de iTunes API
- 🖼️ **Album Covers**: Automatisch opgehaalde album artwork
- 📰 **Nieuwsfeed**: Laatste nieuws over de Top 2000 met loading indicator
- 💾 **Caching**: Lokale opslag voor snellere laadtijden (24 uur cache)
- ♾️ **Infinite Scroll**: Laad automatisch meer nummers tijdens het scrollen
- 📱 **Responsive Design**: Werkt perfect op desktop, tablet en mobiel
- 📥 **Export Functionaliteit**: Download de lijst in verschillende formaten:
  - **Excel**: Exporteer naar .xlsx bestand met volledige data
  - **PDF**: Genereer een professionele PDF met de Top 2000 lijst
- 🎵 **Streaming Dienst Integratie**: Koppel je accounts en maak automatisch playlists aan:
  - **Spotify**: Koppel je Spotify account en maak direct een playlist aan in je account
  - **Deezer, Tidal en Apple Music**: Open de gepubliceerde afspeellijst
  - **YouTube Music**: Koppel je Google account en maak een YouTube Music playlist aan

## 🚀 Technologie Stack

- **React 19.2.1** - UI framework
- **TypeScript** - Type-safe JavaScript
- **Vite** - Build tool en development server
- **Tailwind CSS** - Utility-first CSS framework
- **Recharts** - React chart library voor visualisaties
- **xlsx** - Excel bestandsgeneratie
- **jspdf** - PDF generatie
- **OAuth 2.0** - Authenticatie voor streamingdiensten
- **Vercel Functions en Runtime Cache** - API, dagelijkse verversing en gedeelde metadata
- **Spotify Web API** - Spotify integratie
- **YouTube Data API v3** - YouTube Music integratie

## 📁 Project Structuur

```
top-2000-allertijden/
├── components/          # React componenten
│   ├── AudioPlayer.tsx
│   ├── Modal.tsx
│   ├── NewsFeed.tsx
│   ├── SongCard.tsx
│   ├── SongChart.tsx
│   └── StreamingSetupModal.tsx
├── api/                 # Vercel Function
├── server/              # Ranglijst, media, OAuth en reservekopie
├── services/            # API services en data logica
│   ├── exportService.ts
│   ├── geminiService.ts
│   ├── itunesService.ts
│   ├── lyricsService.ts
│   ├── mockData.ts
│   ├── rssService.ts
│   ├── streamingService.ts
│   └── wikipediaService.ts
├── App.tsx              # Hoofdcomponent
├── index.tsx            # Entry point
├── types.ts             # TypeScript type definities
├── vite.config.ts       # Vite configuratie
└── package.json         # Dependencies en scripts
```

## Lokaal ontwikkelen en publiceren

Met Node.js 22 of 24 draaien de website en de API op dezelfde oorsprong.

```bash
npm ci
npm run dev
```

`npm run build` bouwt de website. `npm run preview` start de gebouwde frontend met dezelfde lokale API. `npm test` test de routes en `npm run typecheck` controleert de frontendtypen.

Importeer deze repository als een Vite-project in Vercel met de repositoryroot als projectmap. Vercel bouwt `dist` en publiceert `api/index.js` als Node.js Function. Koppel `top2000allertijden.nl` en `api.top2000allertijden.nl` aan dit project. De frontend gebruikt relatieve `/api`-routes. Oude rechtstreekse adressen voor de ranglijst, playlistimports en OAuth blijven beschikbaar via de rewrites in `vercel.json`.

### Omgevingsvariabelen

Vul de sleutels in bij **Settings → Environment Variables** van het project. Na het wijzigen van de productievariabelen is een nieuwe deployment nodig. Lokaal kan dit in `.env.local`.

| Variabele | Functie |
|---|---|
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Persoonlijke Spotify-playlists |
| `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` | Persoonlijke YouTube-playlists |
| `YOUTUBE_API_KEY` | Video zoeken in het Top 2000 a gogo-archief |
| `GROQ_API_KEY` | Nederlandstalige muziektrivia |
| `CRON_SECRET` | Beveiligt de dagelijkse ranglijstverversing. Gebruik een willekeurige geheime waarde. |

De geregistreerde productiecallbacks zijn `https://api.top2000allertijden.nl/auth/spotify/callback` en `https://api.top2000allertijden.nl/auth/youtube/callback`. Voor een andere installatie kan `REDIRECT_URI` het basisadres van de API bepalen en `FRONTEND_URL` het terugkeeradres van de website. Gebruik voor tests eigen providerregistraties en de bijbehorende callbackadressen.

### Gegevens en cache

Vercel Cron roept dagelijks omstreeks 04.00 UTC `/api/cron/refresh` aan. De API verzamelt de Wikipedia-tabel, berekent de ranglijst en bewaart de gecomprimeerde momentopname in de regionale Vercel Runtime Cache. Bij een storing gebruikt de API de nog beschikbare vorige berekening of de meegeleverde ranglijst in `server/data/all-time.json.gz`. De meegeleverde, gecontroleerde versie bevat 5.003 nummers uit 28 edities (1999–2026). Het bestand `server/data/release.json` beschrijft de bijbehorende Wikipedia-revisie en aantallen. De bron is de [historische Wikipedia-lijst](https://nl.wikipedia.org/wiki/Lijst_van_Radio_2-Top_2000%27s).

De homepage en de archiefpagina’s halen hun HTML uit dezelfde gevalideerde catalogus. De productiebuild (`npm run build:vercel`) voert eerst de tests en typecontrole uit, verpakt de Vite-opmaak en scripts voor de server en controleert het resultaat vóór publicatie. Een nieuwe bronrevisie markeert de bijbehorende CDN-pagina’s voor verversing. Een editie met ontbrekende, dubbele of ongeldige posities, een ontbrekend historisch jaar of een oudere revisie vervangt de geldige versie niet.

[`/api/data/status`](https://top2000allertijden.nl/api/data/status) toont de actieve bronrevisie, validatie, de laatste succesvolle automatische verversing en maximaal 35 recente pogingen. De regionale cache bewaart deze informatie tot 30 dagen na de laatste registratie en kan eerder worden leeggemaakt. Handmatige runs tellen apart. [`?missing=1`](https://top2000allertijden.nl/api/data/status?missing=1) toont welke nummers een hoes of luisterfragment missen. De dekking telt opgeslagen verwijzingen naar externe media. De nieuwsfeed bewaart de laatste bruikbare artikelen als reserve bij een storing of onvolledige feed.

De website krijgt de links naar de hoezen en luisterfragmenten van de eerste twintig nummers met de ranglijst mee. Voor de overige nummers levert Vercel vooraf opgebouwde bestanden per honderd nummers. Ook als een fragment ontbreekt, staat dat al in de cache. Bezoekers kunnen daardoor meteen door de lijst springen. De browser laadt alleen de zichtbare hoezen en streamt een fragment zodra iemand op afspelen drukt.

De dagelijkse Vercel-taak verwerkt nieuwe noteringen, vult ontbrekende media aan en vernieuwt bestaande links op de achtergrond. De bij de release meegeleverde cache blijft beschikbaar bij een storing. Met `node scripts/prime-itunes.mjs` bouw je de volledige mediacache opnieuw op. `--from 500 --to 550` beperkt dit tot de opgegeven posities. De npm-build publiceert de bijbehorende mediabestanden. [Top 2000-archief van NPO Radio 2](https://www.nporadio2.nl/top2000/statistieken)

## 📊 Data Bronnen

- **Wikipedia**: Historische Top 2000 data wordt gescrapet van de pagina "Lijst_van_Radio_2-Top_2000's"
- **iTunes API**: Album covers en audio previews
- **RSS Feed**: Nieuws over de Top 2000
- **Spotify Web API**: Playlist creatie en track zoeken
- **YouTube Data API v3**: Playlist creatie en video zoeken

## 🎯 Berekening Allertijden

De allertijden score wordt berekend met de volgende formule:

```
Score per jaar = 2001 - Rank
Totale Score = Σ (Score per jaar voor alle jaren)
```

**Voorbeeld:**
- Een nummer staat op plek 1 in 2020 → 2000 punten
- Hetzelfde nummer staat op plek 100 in 2021 → 1901 punten
- Totale score = 2000 + 1901 = 3901 punten

## 🔄 Caching Systeem

De applicatie gebruikt localStorage om data 24 uur lang te cachen. Dit zorgt voor:
- Snellere laadtijden bij terugkerende bezoekers
- Minder belasting op Wikipedia servers
- Offline beschikbaarheid van eerder opgehaalde data

Cache wordt automatisch ververst na 24 uur of kan handmatig worden gewist via de browser developer tools.

## ⚡ Performance Optimalisaties

De applicatie is geoptimaliseerd voor snelle laadtijden en soepele gebruikerservaring:

### React Optimalisaties
- **React.memo**: Componenten worden alleen opnieuw gerenderd wanneer nodig
- **useMemo**: Dure berekeningen worden gecached
- **useCallback**: Event handlers worden gememoized om re-renders te voorkomen
- **Code Splitting**: Grote componenten (zoals Modal) worden lazy loaded

### Search Optimalisaties
- **Debouncing**: Zoekopdrachten worden 300ms vertraagd om onnodige re-renders te voorkomen
- **Efficiënte filtering**: Filtering gebeurt alleen wanneer nodig

### Image Optimalisaties
- **Lazy Loading**: Afbeeldingen worden alleen geladen wanneer ze zichtbaar zijn
- **Priority Loading**: Kritieke afbeeldingen (logo's) worden met hoge prioriteit geladen
- **Async Decoding**: Afbeeldingen worden asynchroon gedecodeerd voor betere rendering

### Intersection Observer
- **Efficiënte lazy loading**: Componenten worden alleen geladen wanneer ze in beeld komen
- **Proper cleanup**: Observers worden correct opgeruimd om memory leaks te voorkomen

### Build Optimalisaties
- **Code Splitting**: Vendor libraries worden gescheiden in chunks
- **Tree Shaking**: Ongebruikte code wordt verwijderd
- **Minification**: Code wordt geminified voor kleinere bundle sizes
- **Chunk Optimization**: Intelligente chunking voor optimale laadtijden

## 📥 Export Functionaliteit

De applicatie biedt uitgebreide export mogelijkheden om de Top 2000 lijst te downloaden en te gebruiken in andere applicaties:

### Excel Export
Exporteer de volledige lijst naar een Excel bestand (.xlsx) met alle relevante informatie:
- Rank (Allertijden of per jaar)
- Artiest
- Titel
- Jaar
- Score

### PDF Export
Genereer een professioneel PDF document met de Top 2000 lijst in landscape formaat, geschikt voor printen of delen.

### Afspeellijsten

Spotify en YouTube Music kunnen een persoonlijke afspeellijst aanmaken met de actieve selectie. De OAuth-uitwisseling loopt via de Vercel Function. CSV, Excel en PDF bevatten de geselecteerde nummers. De publieke Soundiiz-URL bevat alle nummers van het gekozen jaar of de hele allertijdenlijst en ondersteunt JSON en XSPF.

## 🌐 Browser Ondersteuning

De applicatie werkt in alle moderne browsers:
- Chrome (laatste versie)
- Firefox (laatste versie)
- Safari (laatste versie)
- Edge (laatste versie)

## 📝 Licentie

Dit project is gemaakt voor educatieve doeleinden en gebruikt data van Wikipedia en de iTunes API.

---

**Disclaimer**: Dit project is niet officieel geassocieerd met NPO Radio 2. Het is een onafhankelijk project dat gebruik maakt van publiek beschikbare data.
