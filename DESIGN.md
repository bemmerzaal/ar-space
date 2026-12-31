# DESIGN.md

> Bron van waarheid voor design in dit project. Lees dit vóór elke UI-wijziging.
> Laatst bijgewerkt: 2026-12-31. Alles met `(aanname)` is nog niet door Barend bevestigd.

## 1. Product
- Naam: Aftellen (aanname)
- Wat het doet: beroemde raketten lanceren vanaf je eigen tafel en ze in AR volgen tot in de ruimte.

## 2. Merk
- Persoonlijkheid: nuchter, spannend, precies (aanname). Niet: sciencefiction.
- Toon van copy: kort, informeel, Nederlands, je-vorm. Zeg wat er gebeurt en waarom het bijzonder is.

## 3. Visuele richting
- Referentie: het zwart-witte rolpatroon op testraketten en de Saturn V. Dat is het herkenbare element, ook op de poster en in het laadscherm.
- Vormtaal: hoekig. Weinig UI, want de raket is het beeld.
- Anti-referentie: neon, glas en donkere ruimtedashboards.

## 4. Tokens (in `src/style.css`)
| Token | Waarde | Gebruik |
|---|---|---|
| --paper | #f6f7f7 | vlakken en tekst op donker |
| --ink | #15181c | tekst, meter, gekozen raket |
| --mute | #596068 | secundaire tekst |
| --line | #c6cbcf | randen |
| --signal | #f0561d | lanceren, de pijl naar de raket en de grens van de ruimte |

- Font: B612 (400 en 700), gemaakt voor de cockpit van Airbus. Goed leesbaar op afstand.
- Spacing: 4, 8, 12, 16, 24, 32. Radius: 2. Geen schaduw.

## 5. Componenten
- Lanceer: de enige oranje knop. Wordt tijdens de vlucht een rustige stopknop.
- Meter: tijd, hoogte en snelheid. Alleen tijdens een vlucht; dan verdwijnen de keuzes.
- Pijl: alleen in AR, alleen als de raket of een landing buiten beeld is.
- Hoogtestrepen: 1, 10, 39 en 100 km, in de 3D-wereld.
- Laden: telt echt af van 10 naar 0 met wat er binnen is.

## 6. Beslislog
| Datum | Beslissing | Waarom |
|---|---|---|
| 2026-12-31 | Modellen in code in plaats van gegenereerd | Trappen, poten en armen moeten los kunnen bewegen, en het laadt sneller |
| 2026-12-31 | Sterrenhemel alleen boven de kijker | Je ziet je tafel en de landing nog |
