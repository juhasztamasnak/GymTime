# GymTime — Sprint 1

Mobilra optimalizált, magyar nyelvű PWA közös konditermi edzés időpontjainak egyeztetésére.

## Futtatás

Windows alatt a start.cmd használatához nincs szükség Node.js-re; a beépített Windows PowerShell kiszolgálót használja. A Node.js (22+ ajánlott) csak az alternatív fejlesztői kiszolgálóhoz és a tesztekhez szükséges. Nincs telepítendő npm-függőség.

Windows: kattints duplán a `start.cmd` fájlra. A böngésző automatikusan megnyílik; a konzolablakot hagyd nyitva. Alternatív indítás Node.js-sel a projektmappában:

```powershell
node server.js
```

Nyisd meg: http://127.0.0.1:8080/ (ha nem nyílt meg automatikusan).

Teszt: `node --test`.

## Sprint 1 – elfogadási kritériumok

- Mobilbarát, magyar kezelőfelület; hétfővel kezdődő hét, előző/következő hét, mai nap.
- 06:00–21:00 közötti óránkénti időpontok bejelölése és visszavonása egy érintéssel; lejárt új időpont nem jelölhető.
- Helyi mentés frissítés és újranyitás után, név módosítása, adatok törlése megerősítéssel.
- Egyértelműen jelölt demócsoport, heti legjobb időpontok.
- PWA manifest, alkalmazásikon, service worker és offline felület az első sikeres betöltés után.
- HTTPS-en (vagy localhoston) telepíthető támogatott böngészővel.

## Fontos határok

Ebben a sprintben nincs szerveroldali adatbázis, felhasználóazonosítás, valódi meghívás, több eszköz közötti szinkron vagy push értesítés. A három példatag nem valódi felhasználó. Saját adataid a böngésző localStorage tárhelyén vannak, és törölhetők a böngésző adataival együtt. A localhost csak a PC-n érhető el. Telefonos használathoz később HTTPS-es hosztolás szükséges.

## Következő lépések (javaslat)

1. Sprint 2: felhős adatbázis, hitelesítés, jogosultságok és csoportmeghívó.
2. Sprint 3: valódi közös elérhetőség, valós idejű frissítés, edzésidőpont véglegesítése.
3. Sprint 4: push értesítések és emlékeztetők.
4. Sprint 5: telefonos elfogadási tesztek, HTTPS-es éles üzemeltetés és finomhangolás.

## Szerkezet

- `index.html`, `styles.css`, `app.js`: felület.
- `model.js`: dátum- és elérhetőséglogika; külön kezelhető a későbbi backendhez.
- `manifest.webmanifest`, `sw.js`, `icons/`: PWA.
- `server.js`, `server-windows.ps1`: helyi fejlesztői kiszolgálók, nem éles backend.
- `tests/`: automatikus logikai tesztek.

