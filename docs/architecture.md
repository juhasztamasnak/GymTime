# GymTime – felépítés

Belépési pont: `index.html`

Az app.js a kiválasztott hetet és a naplót jeleníti meg. A schedule.js WebSocket értesítése érvényteleníti az adatokat, az új állapotot a cloud.js RPC hívása adja. Az sw.js az alkalmazásfájlokat kezeli. A gym-push külön szerveroldali kézbesítő.

## Megőrzendő működés

Őrizd meg a mobilos összecsukható szakaszokat és a napi egy izomcsoport-szavazat szabályát. Elavult adatokkal ne engedj módosítást.
