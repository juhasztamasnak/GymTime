# GymTime – ellenőrzés

A gyökérből, Bash alatt, tiszta tesztpéldányban futtasd. Python 3.12 mellett Node 22 szükséges.

```bash
set -e
python3 scripts/verify_release.py
node --test
```

## Kézi átvétel

Két tesztfiókkal jelölj félórás időpontot. Ellenőrizd a másik telefonon, majd szakítsd meg a hálózatot. Offline ne lehessen írni. Visszatérés után frissüljön a heti nézet és a napló.

Jegyezd fel a commitot, az eszközt, a várt és a tényleges eredményt. Sikertelen teszt után ne publikálj.
