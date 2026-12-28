# VMAX Test

Testul „de la zero”: pista reală VMAX Titan (637 m, parter și etaj), refăcută cu douăsprezece tehnici de grafică, fiecare cu un comutator care merge în timpul jocului. Este separat de jocul principal, [VMAX---Titan](https://github.com/eliseidura11/VMAX---Titan). Proiect neoficial.

## Cum se pornește
Jocul are nevoie de internet (three.js 0.185 vine de pe jsDelivr) și de un server, fiindcă un browser nu încarcă module și modele 3D dintr-un fișier deschis cu dublu clic:

    npx serve .        # sau: python3 -m http.server

Merge și pe GitHub Pages, fără niciun pas de build.

## Comenzi
Săgeți sau WASD, Spațiu = boost, C = camera (spate, cockpit, televiziune), R = reluare, P = pauză, H = ascunde interfața. Merge și cu controller sau pe telefon.

## Online cu prietenii

Până la 8 piloți, fără cont. Unul apasă „Online cu prietenii”, creează o cameră și trimite linkul (`?join=COD`) sau codul de 5 cifre. Gazda alege 3, 5 sau 10 ture și 60 sau 70 km/h, apoi pornește cursa pentru toți. La final apar clasamentul și revanșa.

- Tot codul e în `src/net.js`. Conexiunea e directă între browsere (WebRTC, prin PeerJS); când rețeaua nu permite, trece singură pe un releu public (MQTT).
- Gazda trebuie să țină jocul deschis pe ecran. Dacă iese, ceilalți pot termina cursa singuri.
- Fiecare își calculează propriul kart, iar ceilalți sunt desenați lin din pozițiile primite, cu o mică întârziere.
- Merge pe site, nu și în fereastra din Claude, unde conexiunile către exterior sunt blocate.

## Cele 12 tehnici
| Tasta | Tehnica | Ce s-a adaptat pentru hală | Cod |
|---|---|---|---|
| 1 | Zgomot procedural | petice, rosturi, praf și cauciuc depus pe asfalt | `noise.js`, `track.js` |
| 2 | Hărți de normale | granulația asfaltului și urmele de pneuri | `noise.js`, `track.js` |
| 3 | Rugozitate | vopsea lăcuită, plastic mat, asfalt lustruit: dârele lungi ale lămpilor sunt calculate pe pixel | `kart.js`, `light.js` |
| 4 | Ocluzie ambientală | două raze, plus umbră de contact sub fiecare pneu | `post.js`, `light.js` |
| 5 | Lumina halei (în loc de cerul HDRI) | mediul e fotografiat din hală; lămpile LED se calculează pe pixel | `light.js`, `game.js` |
| 6 | Umbre moi | hartă de umbre care urmează kartul | `game.js` |
| 7 | Reflexie plană (în loc de lac) | podeaua lustruită de lângă pistă; pe asfalt lucesc doar lămpile | `post.js`, `track.js` |
| 8 | Împrăștiere sub suprafață (în loc de zăpadă) | capacele roșii ale parapetelor și bannerele | `track.js`, `hall.js` |
| 9 | Particule | fum, firimituri de cauciuc, scântei | `particles.js` |
| 0 | Lumină volumetrică | farurile și lămpile, 14–30 de pași | `post.js` |
| - | Neclaritate de mișcare | 16 mostre, karturile tratate separat | `post.js` |
| = | Gradare de culoare | AgX, bloom, nuanțe, vignetă, granulație | `post.js` |

`?q=high`, `?q=mid` sau `?q=low` în adresă forțează nivelul de calitate; altfel se alege singur, iar rezoluția se potrivește din mers.

## Ce vine din VMAX---Titan
Traseul, fizica reglată după pragul de 51 s, turul de referință, texturile foto. Kartul RSX2 și pilotul sunt versiunea V10 a lui Elis, în `assets/v10` (trei niveluri de detaliu, texturi comprimate). Restul (materiale, lumină, hală, post-procesare, particule, cameră, interfață, sunet) e scris din nou.

Fonturi: Krona One, Saira (OFL). three.js: MIT.
