# Aftellen

Raketten lanceren in augmented reality, gewoon in de browser. Zet een lanceerplatform op je tafel, tel af en volg de raket met je telefoon tot in de ruimte.

## Raketten

| Raket | Platform | Wat je ziet |
|---|---|---|
| Starship | Starbase | Hot staging, daarna vangt de toren de booster |
| Falcon 9 met Dragon | LC-39A | Eerste trap landt op zijn poten |
| Falcon Heavy | LC-39A | Twee landingen tegelijk, Starman in zijn auto |
| Saturn V | LC-39A in 1969 | Zwenkarmen, drie trappen, ontsnappingstoren |
| Space Shuttle | LC-39 | Rol na de start, boosters en tank vallen weg |
| Ariane 5 | Kourou | Aftellen in het Frans, de Webb-telescoop in de neus |
| Vostok | Bajkonoer | Tulparmen, het kruis van Koroljov, de capsule van Gagarin |

## Zo gebruik je het

1. Open de site op je telefoon, kies een raket en tik op **Bekijk in AR**.
2. Tik op de vloer of tafel waar het platform moet komen. Of scan de poster (`public/poster.pdf`).
3. Tik op **Lanceer**. De oranje pijl wijst naar de raket als die uit beeld is.
4. De knop met de pijlen zet alles op ware grootte, 260 meter verderop. Doe dat buiten.

## Wat klopt en wat niet

- Maten zijn de echte maten in meters. Alle raketten staan op dezelfde schaal.
- Tijd, hoogte en snelheid in de meter zijn afgerond en grotendeels een benadering; alleen de momenten hieronder komen uit een bron. De eerste tien seconden lopen in echte tijd, daarna gaat het sneller.
- De hoogte in beeld is samengeperst (`toView` in `src/lib/math.ts`): eerst op schaal, daarna telt elke kilometer minder mee. Anders was de raket op tafelformaat binnen een minuut onzichtbaar klein.
- Het laatste deel wordt in de ruimte iets vergroot. De landingsplatforms liggen in het echt kilometers verderop.

Voor Falcon 9, Falcon Heavy en Ariane 5 zijn de tijden uit het hoofd gedaan en niet nagezocht.

Bronnen: [Apollo 11, NASA](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11d_Ascent_Phase.htm), [Starship](https://en.wikipedia.org/wiki/SpaceX_Starship) en [vlucht 12](https://en.wikipedia.org/wiki/Starship_flight_test_12), [Shuttle](https://rdataspace.github.io/space_shuttle/sts-profile.html), [Vostok](https://russianspaceweb.com/vostok_lv.html).

## Techniek

three.js, Vite, TypeScript en de 8th Wall-engine, omdat Safari op iPhone geen WebXR heeft. Alle modellen zijn code: er worden geen 3D-bestanden geladen.

- `src/flight.ts` speelt een lancering af. `src/rockets/index.ts` beschrijft elke missie als lijst van momenten.
- `src/rockets/` en `src/pads.ts` bouwen raketten en platforms met `src/lib/kit.ts`.
- `src/lib/plume.ts` maakt vlammen, `src/lib/smoke.ts` rook, `src/lib/space.ts` de sterrenhemel.
- `src/audio.ts` laat het motorgeluid meebewegen met stuwkracht en luchtdichtheid.

```bash
npm install
npm run dev                   # op je computer
npm run dev -- --mode https   # op je telefoon, via hetzelfde wifi-netwerk
npm run build
```

`?raket=saturn5` opent direct een raket. De poster maak je met `node tools/make-poster.mjs https://jouw-adres/`, de geluiden met `tools/sounds.py`.

## Publiceren

Elke push naar `main` zet de site op GitHub Pages.

## Licenties

De AR-motor is gratis, maar niet voor een betaald product waarvan de waarde vooral uit de AR-motor komt (`node_modules/@8thwall/engine-binary/dist/LICENSE`). De vermelding op het startscherm is verplicht. De geluiden komen van een gratis ElevenLabs-abonnement: niet commercieel, en met elevenlabs.io in de paginatitel.
