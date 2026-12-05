import { tableRates } from './crews';
for (const size of [4, 6, 8]) for (const name of ['alwaysPatch', 'alwaysFix', 'likeTravis', 'asRival', 'readTheRoom']) {
  const r = tableRates(name, size);
  const vals = Object.values(r.rates);
  console.log(size, name.padEnd(12), 'min', Math.min(...vals).toFixed(2), 'max', Math.max(...vals).toFixed(2), 'turns', r.avgTurns.toFixed(1), 'port', r.portShare.toFixed(2), JSON.stringify(Object.fromEntries(Object.entries(r.rates).map(([k, v]) => [k, +v.toFixed(2)]))));
}
