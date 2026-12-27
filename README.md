# running
personal app to support your training as a runner

## Dokumentation

- [Flere brugere (familie)](docs/MULTI_USER.md)

## Film af en tur

Åbn et løb under År → Alle løb og vælg "Lav film på satellitbillede". Filmen optages i browseren og gemmes som MP4 eller
WebM. Backend henter kortfelterne: danske luftfotos, når `DATAFORSYNINGEN_TOKEN` er sat, ellers Esri World Imagery (se
`env.example`).

## Designsystem

Frontenden henter [useful-design](https://github.com/hsk-dk/useful-design) som npm-afhængighed fra et fast tag
(`frontend/package.json`, pinnet med integritetshash i `package-lock.json`). For at skifte version: ret URL'en til
det nye tag og kør `npm install` i `frontend/`.
