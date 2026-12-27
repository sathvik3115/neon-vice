// Writes the part "Damage and things" of docs/PHYSICS-RESULTS.md from what the tests print.
//   node tools/physics/report.mjs [name=log ...]     runs the tests without a browser itself; logs are those of the game tests
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
const at = (f) => new URL(f, import.meta.url).pathname, clean = (s) => s.replace(/\|/g, '/').slice(0, 230)
const parts = [['Damage on plain numbers', 'damage.test.mjs'], ['From the crash to the damage, real cars in the lab', 'crash.test.mjs'], ['What things hold and what they cost a car, lab', 'things.test.mjs'], ['Every kind of thing dropped, struck, on a slope, in a pile, in water, lab', 'objects.test.mjs']]
  .map(([n, f]) => [n, 'node tools/physics/' + f, spawnSync('node', [at(f)], { encoding: 'utf8' }).stdout])
for (const a of process.argv.slice(2)) { const [n, f] = a.split('='); parts.push([n, 'in the game, headless, Intel card', readFileSync(f, 'utf8')]) }
let out = '<!-- damage -->\n## Damage and things (nv-peds)\n\n', all = 0, bad = 0
for (const [name, how, text] of parts) {
  const l = text.split('\n').filter((x) => /^(ok  |FAIL) /.test(x) && !/has a material/.test(x)), no = l.filter((x) => x.startsWith('FAIL')).length
  all += l.length; bad += no
  out += `### ${name}\n\n\`${how}\`: ${l.length - no} of ${l.length} pass.\n\n| Test | | Result |\n|---|---|---|\n` + l.map((x) => { const [t, ...r] = x.slice(5).split('  '); return `| ${clean(t)} | ${x.startsWith('ok') ? 'pass' : '**fail**'} | ${clean(r.join(' '))} |` }).join('\n') + '\n\n'
  const table = text.split('\n').filter((x) => x.startsWith('│')).map((x) => '|' + x.slice(1, -1).split('│').slice(1).map((c) => ' ' + c.trim().replace(/^'|'$/g, '') + ' ').join('|') + '|')
  if (table.length) out += [table[0], '|' + '---|'.repeat(table[0].split('|').length - 2), ...table.slice(1)].join('\n') + '\n\n'
}
out += '<!-- /damage -->'
const P = at('../../docs/PHYSICS-RESULTS.md'), was = existsSync(P) ? readFileSync(P, 'utf8') : '# Results of the physics tests\n', a = '<!-- damage -->', b = '<!-- /damage -->'
writeFileSync(P, was.includes(a) ? was.slice(0, was.indexOf(a)) + out + was.slice(was.indexOf(b) + b.length) : was.trimEnd() + '\n\n' + out + '\n')
console.log(all, 'checks,', bad, 'failed'); process.exit(bad ? 1 : 0)
