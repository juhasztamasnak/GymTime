# GymTime - Sprint 4

Mobilra optimalizált, magyar nyelvű PWA közös konditermi edzés időpontjainak egyeztetésére.

## Telepítés telefonra (Android és iOS)

**[GymTime megnyitása](https://juhasztamasnak.github.io/GymTime/)** – ezt a linket küldd el az edzőtársaidnak.

### Android

1. Nyisd meg a linket a Google Chrome-ban.
2. Koppints a jobb felső sarokban a három pontra (⋮).
3. Válaszd az **Alkalmazás telepítése** vagy a **Hozzáadás a kezdőképernyőhöz** lehetőséget, majd erősítsd meg.

### iOS (iPhone)

1. Nyisd meg a linket a Safariban.
2. Koppints a **Megosztás** ikonra (felfelé mutató nyíl).
3. Válaszd a **Főképernyőhöz adás** lehetőséget, majd a **Hozzáadás** gombot. Ha megjelenik a webalkalmazásként való megnyitás kapcsolója, hagyd bekapcsolva.

A GymTime ikonja megjelenik a kezdőképernyőn. Az első indításkor regisztrálj vagy jelentkezz be, majd a **Csoport** menüben add meg a meghívókódot. Nem szükséges alkalmazásbolt vagy APK-fájl.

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
- Sprint 3: a felhős elérhetőségek, az élő frissítés és az edzésidőpontok véglegesítése elkészült.
- Sprint 4: HTTPS-es GitHub Pages publikálás, telefonos PWA-telepítés és elfogadási tesztek.
- Sprint 5: push értesítések és emlékeztetők.

## Sprint 3 – egyszeri adatbázis-frissítés

1. A már meglévő GymTime Supabase-projekt SQL Editorában nyiss egy új queryt.
2. Másold be és futtasd a `supabase/sprint3.sql` teljes tartalmát. A Sprint 2 táblái és a meglévő fiókok megmaradnak. A Realtime publikációba csak a csoport változásjelzése kerül, nem a tagok adatai.
3. Állítsd le az előző helyi szervert (Ctrl+C), indítsd újra a `start.cmd`-vel, majd frissítsd a böngészőt (Ctrl+F5).
4. Jelentkezz be. Érvényes felhős konfiguráció esetén kijelentkezve a Csoport menü bejelentkezési űrlapja jelenik meg, nem a helyi demó. Sikeres bejelentkezés után az Időpontok menüben a valós közös elérhetőséget látod.

Ha a 8080-as port foglalt, a Windows indító automatikusan keres egy szabad portot 8081 és 8089 között. Mindig a konzolban kiírt címet nyisd meg; új porton új bejelentkezés szükséges. A böngészőlap címe a Sprint 3 verziót jelzi.

Az időpontok óránként, 06:00 és 21:00 között választhatók, magyarországi idő szerint. A jelölések fiókhoz és csoporthoz tartoznak; kilépéskor az adott tag jelölései törlődnek. Bármely jelenlegi csoporttag véglegesíthet és visszavonhat edzést a jövőbeli időpontoknál. Egy hétre több edzés is véglegesíthető. A véglegesítés nem jelent automatikus részvételi vállalást.

Ha már lefuttattad a Sprint 3 eredeti SQL-fájlját, a minden csoporttagra vonatkozó véglegesítési jogosultsághoz elég a `supabase/sprint3-member-workouts.sql` fájlt egyszer lefuttatni a meglévő Supabase-projekt SQL Editorában. A mentett időpontokat ez nem módosítja.

### Sprint 3 elfogadási teszt (két fiókkal)

- A és B külön böngészőprofilban ugyanahhoz a csoporthoz csatlakozik.
- A megjelöl egy jövőbeli órát. B oldalán frissítés nélkül megjelenik A neve, majd B is jelöli: mindkettőn két fő látható.
- A heti rangsor a legtöbb elérhető tagot mutatja elsőként; B jelölést törölve a számláló csökken.
- A és B egyaránt láthatja a véglegesítés gombot. B véglegesíthet, A visszavonhat és fordítva; a változás mindkettejüknél megjelenik.
- A következő hét külön jelöléseket mutat. Oldalfrissítés után az adatok megmaradnak.
- Internetkapcsolat nélkül az alkalmazás nem enged felhős mentést. Újracsatlakozáskor frissít; a WebSocket mellett 5 másodpercenkénti tartalék frissítés működik az előtérben.
- B kilépése törli B jelöléseit. Másik csoport tagja nem láthatja és nem módosíthatja az eredeti csoport adatait. Kijelentkezés után csak a helyi demó látható.
- Közvetlen RPC-próba: másik csoport UUID-jával, kilépett tagként vagy múltbeli időponttal a módosítás elutasítandó.

## Sprint 3.1 – kisebb időpontválasztó javítások

1. Az első három Sprint SQL-frissítése után futtasd le egyszer a `supabase/sprint3-half-hour.sql` teljes tartalmát a Supabase SQL Editorban, **mielőtt az új felületen félórás időpontot jelölsz**. A meglévő egész órás jelölések, edzések, csoportok és tagságok megmaradnak. Friss telepítésnél a migrációt a `sprint3.sql` után futtasd; a korábbi `sprint3-member-workouts.sql`-t utána már ne futtasd újra.
2. Indítsd újra a helyi kiszolgálót, és frissítsd az alkalmazást (Ctrl+F5). A Reggel és Napközben szakasz alapból összecsukott, érintéssel nyitható; az állapot a lapon belüli szinkronizálások és napváltások során megmarad.
3. 06:00–16:00 között egész órák, 17:00–21:00 között félórás időpontok választhatók. Két csoporttaggal ellenőrizd a 17:30-as jelölést, véglegesítést és visszavonást, illetve a meglévő egész órás adatok megmaradását.

A helyi kiszolgáló csak ezen a számítógépen érhető el. Telefonos használathoz kövesd a Sprint 4 lépéseit.

## Sprint 4 – publikálás és mobilos telepítés

Az alkalmazás statikus frontendje a GitHub Pages-en fut. Az adatbázis, a csoportok, a belépés és a szinkronizálás a meglévő Supabase-projektet használja. Ehhez a sprinthez nincs új SQL-migráció. A számítógépet nem kell bekapcsolva hagyni.

### Egyszeri GitHub Pages-beállítás

1. Nyisd meg a [GymTime Pages beállításait](https://github.com/juhasztamasnak/GymTime/settings/pages).
2. A Build and deployment / Source mezőben válaszd a **Deploy from a branch** lehetőséget. A Sprint 4 ellenőrzéséhez válaszd a `sprint-4-mobile-pwa` ágat és a `/(root)` mappát, majd Save.
3. Az Actions fülön várd meg a Pages build and deployment sikeres futását. A Pages beállításoknál ellenőrizd a tényleges címet és a HTTPS-t; a várt cím `https://juhasztamasnak.github.io/GymTime/`.
4. A Sprint 4 elfogadása és main-be olvasztása után állítsd át a Pages forráságát `main`-re, ugyanazzal a `/(root)` mappával. Innentől az elfogadott frissítések automatikusan publikálódnak; a webcím változatlan.

A repository és a Pages weboldal nyilvános, de az éles csoportadatokhoz Supabase-hitelesítés és tagság szükséges. A `cloud-config.js`-ben kizárólag publikus publishable key használható; valódi titkos kulcsot, jelszót vagy exportált felhasználói adatot ne tölts fel a repositoryba.

### Egyszeri Supabase Auth-beállítás

1. A meglévő GymTime projektben: Authentication → URL Configuration.
2. Site URL: `https://juhasztamasnak.github.io/GymTime/` (ha a Pages másik címet mutat, azt használd).
3. Redirect URLs: add hozzá ugyanezt a teljes címet a záró perjellel. Helyi teszteléshez add meg külön a tényleges localhost címet is, például `http://127.0.0.1:8080/` (másik port esetén annak címét).
4. Mentsd. Az e-mailes megerősítés maradjon bekapcsolva. A meglévő fiókok és a Sprint 3.1 adatai változatlanok; az új webcímen egyszer újra be kell jelentkezni.

### Telefonos telepítés

- Kövesd a README elején található [androidos vagy iOS-es telepítési útmutatót](#telepítés-telefonra-android-és-ios). Ha elérhető, a GymTime Beállítások menüjében is megjelenik a telepítés gomb.
- A telepített PWA ikonnal, önálló ablakban nyílik meg, alkalmazásbolt nélkül. A Beállításokban ellenőrizhető a verzió (0.4.0), és a publikus URL megosztható. A csatlakozáshoz a csoport meghívókódját külön kell átadni.
- A bejelentkezési munkamenet továbbra is sessionStorage-ban él: a teljes alkalmazásbezárás után a böngészőtől függően ismét szükség lehet belépésre. Offline az alkalmazás felülete betölthető, de a közös időpontok mentéséhez internet kell.

### Sprint 4 elfogadási teszt

- Nyisd meg a Pages URL-jét telefonon mobilinternettel, kikapcsolt helyi szerver mellett. Ellenőrizd, hogy HTTPS-t használ és az alkalmazás betöltődik.
- Telepítsd Androidra (és ha van, iPhone-ra), indítsd a kezdőképernyőről, és ellenőrizd a 0.4.0 verziót, a megjelenést, a görgetést és az alsó navigációt.
- Jelentkezz be meglévő fiókkal, ellenőrizd a csapatot és a korábbi jelöléseket. Második telefonon vagy elkülönített böngészőben másik fiókkal jelöljetek/véglegesítsetek egy jövőbeli félórás időpontot.
- Új fióknál a megerősítő e-mail a HTTPS-es GymTime oldalra vezessen vissza; utána jelentkezz be.
- Repülőgép módban a korábban online betöltött PWA felülete megnyílik, felhős mentés nem lehetséges; internet visszakapcsolásakor az adatok frissülnek.
- Későbbi publikálás után nyisd meg újra online az alkalmazást, és ellenőrizd az új verziót. A service worker frissítése és a böngésző gyorsítótára miatt rövid késés előfordulhat.

## Szerkezet

- `index.html`, `styles.css`, `app.js`, `model.js`: helyi időpontdemó és PWA-felület.
- `cloud.js`, `cloud-ui.js`, `cloud-config.js`: felhős REST-integráció, fiók/csoport UI és publikus konfiguráció.
- `supabase/sprint2.sql`: adatmodell, RLS és jogosultsági RPC-k.
- `supabase/sprint3.sql`, `schedule.js`: közös időpontok, véglegesített edzések, csoportszintű Realtime értesítés, rangsorolás.
- `server.js`, `server-windows.ps1`: helyi kiszolgálók; nem éles backend.
- `tests/`: logikai és mockolt HTTP-tesztek (valódi Supabase-kapcsolat nélkül).
