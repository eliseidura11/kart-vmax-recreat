// Cele douăsprezece cuvinte. Fiecare are un comutator care chiar pornește și oprește tehnica în timpul jocului.
import { U } from './light.js';
const w = (n, key, name, say) => ({ n, key, name, say, on: true, set(on) { this.on = on; } });
export const WORDS = [
  w(1, '1', 'Zgomot procedural', 'Asfaltul capătă petice, praf și cauciuc depus'),
  w(2, '2', 'Hărți de normale', 'Granulația asfaltului și urmele de pneuri, în relief'),
  w(3, '3', 'Rugozitate', 'Asfaltul lustruit prinde lămpile în dâre lungi'),
  w(4, '4', 'Ocluzie ambientală', 'Karturile stau grele pe pistă'),
  w(5, '5', 'Lumina halei', 'Lămpile LED luminează hala, cu umbre sub etaj'),
  w(6, '6', 'Umbre moi', 'Parapete, stâlpi și karturi lasă umbră'),
  w(7, '7', 'Reflexie plană', 'Podeaua lustruită de lângă pistă oglindește hala'),
  w(8, '8', 'Împrăștiere sub suprafață', 'Lumina trece prin plasticul roșu și prin bannere'),
  w(9, '9', 'Particule', 'Fum, firimituri de cauciuc, scântei'),
  w(10, '0', 'Lumină volumetrică', 'Farurile și lămpile taie aerul'),
  w(11, '-', 'Neclaritate de mișcare', 'Acum se simte viteza'),
  w(12, '=', 'Gradare de culoare', 'Din joc, în film'),
];
// trecerea e lină: 0 -> 1 în cam un sfert de secundă
export function stepWords(dt) { const W = U.uW.value; for (const x of WORDS) W[x.n] += Math.max(-dt * 4, Math.min(dt * 4, (x.on ? 1 : 0) - W[x.n])); }
