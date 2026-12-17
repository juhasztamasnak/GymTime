# GymTime - Sprint 2

Mobilra optimalizált, magyar nyelvű PWA közös konditermi edzés időpontjainak egyeztetésére.

## Helyi futtatás

Windows: kattints duplán a `start.cmd` fájlra; Node.js nem szükséges.
A konzolablakot hagyd nyitva. Ha nem nyílik meg, a cím http://127.0.0.1:8080/.
Ha a Sprint 1 kiszolgálója még fut, állítsd le Ctrl+C-vel és indítsd újra.
Alternatíva Node.js-sel: `node server.js`. Tesztek: `node --test`.

A helyi időpontdemó felhős beállítás nélkül is működik, offline is az első teljes betöltés után.

## Sprint 2 – Supabase beállítása (egyszer)

1. Hozz létre egy új GymTime projektet a https://supabase.com/dashboard oldalon (célszerű EU-régiót választani).
2. A projekt SQL Editor felületén futtasd le a `supabase/sprint2.sql` teljes tartalmát. Ez létrehozza a profil-, csoport- és tagságtáblákat, valamint a jogosultságokkal védett API-függvényeket.
3. A Connect párbeszédablakból másold ki a Project URL-t és a **Publishable key**-t (sb_publishable_...). A `cloud-config.js` fájlban töltsd ki a két mezőt. Titkos (secret vagy service_role) kulcsot soha ne tegyél kliensoldalra.
4. Authentication alatt ellenőrizd, hogy az e-mailes regisztráció engedélyezett, az e-mail-megerősítés aktív, és a minimum jelszóhossz legalább 8. A URL Configuration / Site URL értéke helyi tesztelésnél legyen http://127.0.0.1:8080/ (élesben a HTTPS-es PWA címe).
5. Frissítsd az alkalmazást, válaszd a Csoport menüt. Regisztrálj, erősítsd meg a címed e-mailben, majd jelentkezz be. A Supabase alapértelmezett levélküldője korlátozott lehet; ha külső címekre nem küld, állíts be saját SMTP-szolgáltatót. Ne kapcsold ki az e-mail-megerősítést az éles alkalmazáshoz.

A felhős munkamenet a böngészőlap sessionStorage tárhelyén él, oldalfrissítéskor megmarad, de a lap bezárása után új bejelentkezés szükséges. A jelszó nem kerül helyi tárhelyre. A tokeneket a kliens automatikusan megújítja. A felhős funkciókhoz internet kell.

## Elfogadási teszt

- A Csoport menü felhő nélkül is egyértelműen jelzi a konfiguráció hiányát.
- Két külön böngészőprofilban vagy normál és inkognitó ablakban hozz létre két fiókot.
- A fiókkal állíts be nevet és hozz létre csoportot. Másold ki a 7 napig érvényes meghívókódot.
- B fiókkal állíts be másik nevet, próbálj ki hibás kódot, majd csatlakozz a helyes kóddal.
- A fiókkal frissítsd a csoportadatokat: mindkét tag megjelenik; csak A láthatja és újíthatja meg a kódot.
- Új kód készítése után a régi már nem használható; B kiléphet; a tulajdonos kilépése nincs támogatva.
- Kijelentkezés, új bejelentkezés és frissítés után a tagság megmarad. Egy harmadik, nem tag fiók nem láthatja a csoportot.
- Biztonsági próba: hitelesítés nélküli RPC-hívás elutasítandó; közvetlen csoporttábla-olvasás autentikált klienssel is elutasítandó. Nem tulajdonos meghívó-újítása elutasítandó.

## Határok és következő sprintek

- Egy fiók egyszerre egy csoporthoz tartozhat; a tulajdonos 7 napos megosztható kódot készíthet és lecserélheti. Felhasználói e-mail-cím nem jelenik meg más csoporttagoknak.
- A helyi demóprofil és az időpontok szándékosan elkülönülnek a felhős fióktól. A Sprint 1 jelölések nem kerülnek automatikusan fel a felhőbe.
- Sprint 3: valódi közös elérhetőség, valós idejű frissítés, edzésidőpont véglegesítése.
- Sprint 4: push értesítések és emlékeztetők.
- Sprint 5: telefonos elfogadási tesztek, HTTPS-es éles üzemeltetés és finomhangolás.

## Szerkezet

- `index.html`, `styles.css`, `app.js`, `model.js`: helyi időpontdemó és PWA-felület.
- `cloud.js`, `cloud-ui.js`, `cloud-config.js`: felhős REST-integráció, fiók/csoport UI és publikus konfiguráció.
- `supabase/sprint2.sql`: adatmodell, RLS és jogosultsági RPC-k.
- `server.js`, `server-windows.ps1`: helyi kiszolgálók; nem éles backend.
- `tests/`: logikai és mockolt HTTP-tesztek (valódi Supabase-kapcsolat nélkül).
