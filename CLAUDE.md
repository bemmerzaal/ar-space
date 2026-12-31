# CLAUDE.md — Project Memory

Aftellen: web-AR met raketlanceringen, voor iPhone en Android. Lees `DESIGN.md` vóór UI-werk en `README.md` voor de opbouw. Interface in het Nederlands.

- Alles is in echte meters; `Stage` schaalt. Licht rekent in wereldmeters en krimpt mee via `Flight.unit`.
- Een raket is een set `Part`s met de voet op y=0. `Flight` maakt ze los met `drop` of `land`; `reset` zet alles terug.
- Seconden in `beats` zijn beeldtijd vanaf T-0, niet missietijd. Schuif je een moment, controleer dan ook `keys` en `end`.
- AR testen zonder telefoon: `?artest`, Chromium met mobiele emulatie, nagebootste `deviceorientation`/`devicemotion` en een staande nepcamera (720x960) met de poster. `?debug` zet `viewer` op window.
- Chromium zonder scherm knipt het 3D-doek af onder een dekkend paneel. Dat zit in de test, niet in de app: zet `.panel{opacity:.999}` voor een schermafbeelding.
