# GymTime - 1.0.0

[Terv](ROADMAP.md) · [Változások](CHANGELOG.md) · [Felépítés](docs/architecture.md) · [Tesztek](docs/testing.md) · [Kiadás](docs/release.md)

Mobilra optimalizált, magyar nyelvű PWA közös konditermi edzés időpontjainak egyeztetésére.

## v1.0.0 – Első stabil kiadás

- Közös heti időpont-egyeztetés és edzések véglegesítése.
- Napi edzéstípus-szavazás, részvétel, edzésnapló és heti célok.
- Meghívókódos csoportok, Supabase-szinkronizálás és push emlékeztetők.
- Android és iOS PWA, összecsukható felületi szakaszok.

A Sprint 7-ről frissítőknek nincs új adatbázis-migráció vagy Edge Function módosítás. Az alábbi sprintleírások történeti és telepítési referenciák.

## Sprint 7 – Részvétel, edzésnapló és heti célok

1. A meglévő Supabase-projekt SQL Editorában futtasd le egyszer a `supabase/sprint7.sql` teljes tartalmát **a Sprint 6 után**. Az eddigi adatok megmaradnak; a régi véglegesített edzések résztvevői az aktuálisan tárolt elérhetőségekből kerülnek felvételre, ezért a múltbeli részvétel csak becslés.
2. A részvételváltozás új értesítésszövegéhez frissítsd a meglévő `gym-push` Edge Functiont: a projektmappában futtasd a `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\copy-push-function.ps1` parancsot. A Dashboardban a meglévő function `index.ts` tartalmát cseréld a vágólap tartalmára, majd telepítsd. A Cron, a VAPID kulcsok és a secret beállítások változatlanok. A résztvevői emlékeztetőket az SQL már az új részvétel alapján kezeli; az Edge Function frissítése nélkül az új változásértesítés általános GymTime szöveggel érkezhet.
3. Indítsd újra a `start.cmd`-vel, majd Ctrl+F5; a Beállításokban az aktuális verzió látható.

Véglegesítéskor az időpontra szavazók automatikusan résztvevők. Utólag a véglegesített edzés kártyáján saját részvétel lemondható vagy csatlakozás jelezhető. Ez nem változtatja meg az elérhetőségi jelölést. Újravéglegesítéskor az aktuális elérhetőség alapján új résztvevőlista készül. A többi csoporttag az „Edzés visszavonása és részvétel változása” értesítési beállítással kaphat jelzést. Egy már kézbesített értesítés nem vonható vissza.

A **Napló** az aktuális és az előző 52 hét kezdési időpontján túli edzéseit mutatja. A részvételt automatikusan a végleges lista alapján számolja, utólag saját részvétel korrigálható. Mivel nincs időtartam vagy tényleges jelenlét-ellenőrzés, az adatok nem bizonyítják a megtartást. A visszavont edzések nem számítanak bele. Alapértelmezett heti cél 3, 1–14 között módosítható. A heti átlag az előző négy teljes hétre vonatkozik; a közös edzés legalább két résztvevőt jelent. A típusmegoszlás a napi legtöbb szavazatot kapott típusokat mutatja (holtversenyben több típus is számít). A jelenlegi csoport tagjainak adatai láthatók; kilépéssel a tagsághoz tartozó részvételi és céladatok törlődnek. A korábbi, már Sprint 7 előtt visszavont edzések nem állíthatók helyre.

**Elfogadási teszt:** két tag jelöljön különböző elérhetőséget, majd véglegesítsetek egy jövőbeli félórás időpontot. Ellenőrizzétek az automatikus részvételt, a lemondást és utólagos csatlakozást, az elérhetőség változatlanságát, a másik telefonon megjelenő adatot és az értesítéseket. Ellenőrizzétek a heti cél mentését, az elmúlt edzés saját részvételének javítását, a statisztikák változását, és hogy egy visszavont edzés nem számít a célba. Más csoport illetve kijelentkezett felhasználó ne férjen hozzá. A helyi `node --test` tesztek nem futtatják az éles SQL-t és nem küldenek valódi push értesítést.

## Sprint 6 – Napi edzéstípusok és letisztított felület

1. A meglévő Supabase-projekt SQL Editorában futtasd le egyszer a `supabase/sprint6.sql` teljes tartalmát. A migráció új táblát és RPC-t hoz létre, a heti lekérdezést bővíti; a korábbi fiókok, időpontok, edzések és értesítési beállítások megmaradnak. Az Edge Function és Cron konfigurációját nem kell módosítani.
2. Indítsd újra a helyi alkalmazást a `start.cmd`-vel, majd frissítsd (Ctrl+F5). A 0.6.0 verzió a Beállításokban ellenőrizhető.
3. Bejelentkezve, csoporttagként válassz egy napot; az Edzéstípusok kártyán több típust is megjelölhetsz. Újbóli érintés törli az adott típust. A választások naphoz kötődnek, nem egy konkrét órához, és minden tag saját választásait módosíthatja. A megjelölés nem helyettesíti az időpont kiválasztását vagy véglegesítését.
4. Két fiókkal ellenőrizd a többféle választást, törlést, eltérő napokat, név szerinti megjelenítést és a szinkronizálást; másik csoportból vagy kilépés után ne legyen hozzáférés. A múltbeli napok csak olvashatók. A 17:30-as időpontok, edzésvéglegesítés és értesítések továbbra is az eddigi módon működnek.

A fiktív csoporttagok, a tesztértesítés gombja és a fejlesztési sprintjelölések eltűntek a felületről. A helyi, saját időpontválasztás felhős konfiguráció nélkül továbbra is működik, de nem generál edzőtársakat. A bejelentkezett profil neve a fiókban mentődik. A korábbi sprintspecifikus útmutatók alább történeti referencia; a 0.6.0 felülete eltérhet tőlük. Az éles értesítéseket véglegesítéssel/visszavonással lehet ellenőrizni a tesztgomb helyett.

### Elfelejtett jelszó

A bejelentkezési űrlapon add meg az e-mail-címed, majd válaszd az **Elfelejtettem a jelszavam** gombot. A levélben kapott hivatkozás az alkalmazás új jelszó űrlapjára vezet. Mentés után az új jelszóval jelentkezz be. A fiók és a csoportadatok megmaradnak.

A Supabase Authentication / URL Configuration / Redirect URLs listáján engedélyezd az alkalmazás pontos URL-jét (pl. `http://127.0.0.1:8080/` helyi tesztelésnél, `https://juhasztamasnak.github.io/GymTime/` a publikált változathoz). Ha a helyi indító másik portot választ, azt a pontos címet add hozzá. A link megnyitásakor az azon a címen futó GymTime-nak már tartalmaznia kell az új jelszó űrlapot. A levelek kézbesítését a Supabase e-mail/SMTP beállításai határozzák meg. Nincs új SQL-migráció.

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
- Sprint 5: push értesítések és emlékeztetők (a lenti egyszeri felhős aktiválással).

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
- Internetkapcsolat nélkül az alkalmazás nem enged felhős mentést. Újracsatlakozáskor frissít; aktív WebSocket mellett 60, nélküle 10 másodperc után ellenőriz. Hiba esetén 5–60 másodperces, növekvő várakozás következik. A háttérben az ütemezett ellenőrzés és a WebSocket szünetel.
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

## Sprint 5 – Push értesítések (0.5.0)

A Beállítások / Értesítések kártyán eszközönként engedélyezhetők az új és törölt közös edzések jelzései, az edzés előtti 30/60/120 perces emlékeztető, valamint a vasárnap 18:00-s heti egyeztetési emlékeztető. Az edzés előtti értesítés csak a véglegesített **és a saját elérhetőségnél bejelölt** időpontra jár. A heti jelzés minden azt bekapcsoló csoporttaghoz eljut.

A webes frontend továbbra is GitHub Pages-en fut. A Supabase adatbázis az eseményeket sorba állítja, a Cron percenként hívja a `gym-push` Edge Functiont, amely a böngészők push szolgáltatásain át küldi ki az értesítéseket. Nem kell nyitva tartani a GymTime-ot vagy bekapcsolva hagyni a PC-t. A percenkénti ütemezés és a telefon internetkapcsolata miatt az érkezés késhet; a lejárt események nem kerülnek újraküldésre. A küldő legfeljebb háromszor próbálkozik átmeneti hibánál, a stabil értesítési tag csökkenti a duplikált megjelenítés esélyét. A lezárt események hét nap után törlődnek.

### Egyszeri felhős aktiválás

1. A meglévő Supabase projekt SQL Editorában futtasd le a `supabase/sprint5.sql` teljes tartalmát **a Sprint 3.1 migráció után**. Az edzések, csoportok, jelölések és fiókok megmaradnak.
2. Helyben futtasd egyszer CMD-ben a `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\generate-push-keys.ps1` parancsot (Windows, Node.js nélkül). Alternatívaként Node.js esetén a `node scripts/generate-push-keys.mjs` parancs is használható. A terminálban lesz három új érték: `GYM_VAPID_PUBLIC`, `GYM_VAPID_PRIVATE`, `GYM_CRON_SECRET`. Ne másold be a két titkos értéket a chatbe, a repositoryba vagy frontendbe; őrizd őket biztonságosan. A VAPID kulcspárt később ne generáld újra szükségtelenül.
3. A Supabase Edge Functions / Secrets beállításaiban hozd létre az előző három értéket a nevükkel, és a `GYM_VAPID_SUBJECT` értéket is, pl. `mailto:sajat-email-cimed@example.com` (a saját kapcsolattartási címeddel). A `SUPABASE_URL` és `SUPABASE_SERVICE_ROLE_KEY` beépített Edge Function környezeti változók.
4. A Supabase SQL Editorában futtasd a következő SQL-t a **publikus** VAPID kulcs behelyettesítésével:

   ```sql
   insert into public.gym_push_config(singleton, public_key)
   values (true, 'IDE_A_GYM_VAPID_PUBLIC_ERTEKE')
   on conflict(singleton) do update set public_key=excluded.public_key;
   ```

5. Telepítsd a `gym-push` Edge Functiont. Node.js nélkül a Dashboard Edge Functions / Deploy a new function / Via Editor felületén hozz létre `gym-push` nevű függvényt. A GymTime mappájából futtasd CMD-ben a `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\copy-push-function.ps1` parancsot; ez a teljes függvénykódot a vágólapra másolja (titkok nélkül). Cseréld le a szerkesztőben az `index.ts` teljes tartalmát a vágólap tartalmára, telepítsd, majd a Details fülön kapcsold ki a beépített JWT ellenőrzést. A függvény saját Cron secret ellenőrzése aktív marad. Alternatívaként a Supabase CLI is használható. A projekt azonosítója a Dashboard projekt URL-jének `https://` utáni és `.supabase.co` előtti része. A CLI-t külön kell telepíteni, ha nincs a gépen; belépés után a GymTime mappájából futtasd:

   ```powershell
   supabase login
   supabase functions deploy gym-push --project-ref SAJAT_PROJEKT_REF --no-verify-jwt
   ```

   A function nem nyilvános küldési API: a JWT-ellenőrzés helyett kizárólag a szerveroldali `x-gym-cron-secret` fejlécet fogadja el, és csak a sorba állított feladatokat dolgozza fel. A service role kulcs sosem kerül a kliensbe.
6. A Supabase Vault felületén hozz létre két secretet: `gym_push_url` = `https://SAJAT_PROJEKT_REF.supabase.co/functions/v1/gym-push`, és `gym_push_cron_secret` = a 2. lépésben létrehozott **azonos** `GYM_CRON_SECRET`. Ezután futtasd a SQL Editorban a `supabase/sprint5-cron.sql` fájlt. Ellenőrizd a Cron / Jobs alatt a `gymtime-push-minute` feladatot, illetve az Edge Function naplóját. Ha a function 401-et ad, ellenőrizd a két cron secret egyezését. A Cron leállításához: `select cron.unschedule('gymtime-push-minute');`.
7. Frissítsd a helyi alkalmazást (újraindítás + Ctrl+F5), vagy publikáld az elfogadott Sprint 5 verziót GitHub Pages-re. A Beállításokban ellenőrizd a 0.5.0 verziót, jelentkezz be, majd engedélyezd az értesítéseket. A kulcs csak az SQL-konfiguráció után válik elérhetővé. A tesztértesítés gomb valódi push küldést kezdeményez, nem helyi értesítést.

### Telefonos elfogadási tesztek

- Android Chrome és iOS 16.4+ (főképernyőn telepített PWA) külön eszközön: engedélyezés, tesztértesítés, alkalmazás bezárása, értesítésre koppintás. A tesztértesítés a következő Cron futáskor indul; a kézbesítés nem garantált azonnal.
- Két csoporttag eltérő készüléken: jövőbeli félórás edzés véglegesítése, újra ugyanaz a művelet (ne legyen második esemény), majd visszavonása. Másik csoport tagja ne kapjon jelzést.
- 30 perces emlékeztető bekapcsolása; jelölj be megfelelő jövőbeli időt, véglegesítsd, ellenőrizd az érkezést. A jelölés vagy edzés törlése esetén ne érkezzen későbbi emlékeztető. A heti emlékeztetőt valódi vasárnap 18:00-kor ellenőrizd.
- Egyes értesítések kikapcsolása és mentése; teljes eszköz leiratkoztatása; kijelentkezés után az adott eszköz feliratkozása megszűnik, de az alkalmazás egyszerű bezárásakor megmarad.
- Régi böngésző, elutasított engedély és offline helyzet esetén informatív állapot, az időpontszervezés továbbra is használható.

A helyi `node --test` tesztek a payloadot, kliensoldali kódolást és a service worker működését mockolják. Az éles SQL, Edge Function és kézbesítés ellenőrzését a fentiek szerint kell elvégezni; a rendszer a szolgáltató állapotától és az eszköz beállításaitól függ. A beállítások eszközönként érvényesek; a csoporttagságot minden csoportos küldésnél ellenőrizzük.

## Szerkezet

- `index.html`, `styles.css`, `app.js`, `model.js`: helyi időpontdemó és PWA-felület.
- `cloud.js`, `cloud-ui.js`, `cloud-config.js`: felhős REST-integráció, fiók/csoport UI és publikus konfiguráció.
- `supabase/sprint2.sql`: adatmodell, RLS és jogosultsági RPC-k.
- `supabase/sprint3.sql`, `schedule.js`: közös időpontok, véglegesített edzések, csoportszintű Realtime értesítés, rangsorolás.
- `server.js`, `server-windows.ps1`: helyi kiszolgálók; nem éles backend.
- `push.js`, `push-ui.js`, `supabase/sprint5.sql`, `supabase/functions/gym-push/`: feliratkozás, értesítési beállítások, eseménysor és push küldő.
- `tests/`: logikai és mockolt HTTP-tesztek (valódi Supabase-kapcsolat nélkül).

### Sprint 9 – Áttekintés
A Sprint 7 után külön tesztprojektben futtasd a supabase/sprint9.sql fájlt. Enélkül a következő edzés csak a megnyitott hétre vonatkozik és nincs heti cél a kezdőlapon. A javaslatok a kiválasztott hét még szabad időpontjait rendezik a ráérők száma szerint. A heti cél a napló jelenlegi hetét követi. A Lemondom gomb csak a saját részvételedet módosítja.
### Sprint 10 – Értesítések
A Sprint 7 után külön tesztprojektben futtasd a supabase/sprint10.sql fájlt, majd telepítsd az új gym-push függvényt. A meglévő ütemezés marad. A két komponens együtt biztosítja a küldés előtti újbóli ellenőrzést. A korábbi eszközök beállításai megmaradnak. Új eszközön engedélyezés után alapból csak a 60 perces edzésemlékeztető aktív.

A csendes időszak választható, alapból kikapcsolt. A kezdőperc már csendes, a záróperc már nem. Az időpontok budapesti időben értendők. A kihagyott értesítéseket nem pótoljuk. A szolgáltatónak már átadott értesítést nem lehet visszavonni. A kézbesítés függ az eszköz és a böngésző beállításaitól.
