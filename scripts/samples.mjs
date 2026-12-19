// Original, self-contained example designs. No third-party screenshots or user data.
import sharp from 'sharp'
const text = (x, y, s, size, color, opts = '') =>
  `<text x="${x}" y="${y}" font-family="Helvetica Neue, Helvetica, sans-serif" font-size="${size}" fill="${color}" ${opts}>${s}</text>`
const circle = (x, y, r, c, stroke = '', w = 1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${stroke || 'none'}" stroke-width="${w}"/>`
const rect = (x, y, w, h, c, r = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}"/>`
const line = (a, b, c, d, color, w = 1) =>
  `<path d="M${a},${b}L${c},${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
const bold = 'font-weight="700"',
  medium = 'font-weight="500"'
const save = async (name, w, h, content) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${content}</svg>`,
    ),
  )
    .webp({ quality: 94 })
    .toFile('public/samples/' + name + '.webp')
const k = '#11120f',
  paper = '#f5f0df',
  o = '#ff5828'
await save(
  'orbit',
  1440,
  1050,
  `<defs>
 <linearGradient id="disc" x1="0" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#090909"/><stop offset=".35" stop-color="#111"/><stop offset=".48" stop-color="#3c3b3a"/><stop offset=".57" stop-color="#242423"/><stop offset=".73" stop-color="#070707"/><stop offset="1" stop-color="#080808"/></linearGradient>
</defs>
${rect(0, 0, 1440, 1050, o)}
${repeat(3, (i) => circle(78 + 13 * i, 80, 20, 'none', k, 4))}
${text(143, 93, 'ORBIT®', 37, k, bold)}
${text(566, 91, 'Catalog', 24, k, medium)}${text(726, 91, 'Journal', 24, k)}${text(875, 91, 'Radio', 24, k)}
${rect(1200, 52, 176, 55, k, 28)}${text(1243, 88, 'Sign in  ↗', 23, paper, medium)}
${line(58, 146, 1370, 146, k, 2)}
<g transform="translate(1150 607) scale(.89) translate(-1125 -520)">${circle(1125, 520, 483, 'url(#disc)')}
${repeat(87, (i) => circle(1125, 520, 174 + i * 3.49, 'none', i % 19 === 0 ? '#030303' : '#00000066', i % 19 === 0 ? 5 : 1.2))}
${circle(1125, 520, 148, paper)}${circle(1125, 520, 135, 'none', k)}${circle(1125, 520, 17, o, k, 4)}
${text(1018, 474, 'ORBIT', 65, k, 'font-weight="900" letter-spacing="-5"')}
${text(1063, 600, 'SIDE  A   /   33', 19, k, bold)}</g>
${text(64, 244, 'NOW PLAYING      •      VOL. 008', 22, k, bold)}
${text(48, 446, 'Slow', 196, k, bold + ' letter-spacing="-14"')}
${text(45, 611, 'Motion', 182, k, bold + ' letter-spacing="-12"')}
${text(67, 689, 'Analog cuts for your daily rituals.', 30, k)}
${rect(64, 795, 257, 86, k, 43)}<path d="M101 823v30l26-15z" fill="${paper}"/>${text(148, 847, 'Listen now', 25, paper, medium)}
${circle(394, 838, 42, 'none', k, 2)}${line(378, 838, 410, 838, k, 3)}${line(394, 822, 394, 854, k, 3)}
${text(65, 992, '01  /  06', 24, k, medium)}${line(211, 984, 547, 984, '#22222255', 2)}${line(211, 984, 278, 984, k, 4)}`,
)
const dark = '#182d2d',
  sage = '#d5ebde',
  green = '#066149',
  muted = '#637876'
const points = [
  13, 18, 14, 28, 29, 21, 18, 25, 19, 23, 37, 30, 33, 36, 26, 39, 35, 43, 52, 48, 52, 49, 72, 60, 61, 76, 82,
  70, 88, 81, 92,
]
const path = 'M' + points.map((p, i) => 106 + 22 * i + ',' + (614 - p * 2.45)).join(' L')
await save(
  'studio',
  1440,
  1050,
  `<defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#5bb89f" offset="0" stop-opacity=".65"/><stop stop-color="#c8ecdf" offset="1" stop-opacity=".1"/></linearGradient></defs>
${rect(0, 0, 1440, 1050, '#ecf0ed')}
${rect(0, 0, 1440, 105, 'white')}
<g transform="translate(78 52) rotate(-28)">${repeat(3, (i) => rect(i * 13 - 15, -22, 10, 44, green, 6))}</g>
${text(124, 66, 'Forma', 40, dark, bold + ' letter-spacing="-2"')}
${rect(435, 25, 132, 54, '#e4f2eb', 27)}${['Overview', 'Accounts', 'Analytics', 'Activity'].map((s, i) => text(455 + 158 * i, 60, s, 22, i ? muted : green, medium)).join('')}
${circle(1344, 54, 28, sage)}${text(1329, 61, 'AL', 21, green, bold)}
${text(62, 200, 'Overview', 52, dark, medium + ' letter-spacing="-2"')}
${rect(1145, 145, 228, 64, green, 32)}${text(1182, 185, '＋  Add account', 23, '#fff', medium)}
${rect(64, 248, 774, 503, '#fff', 27)}
${text(105, 308, 'Total balance', 25, muted, medium)}
${text(101, 400, '$86,402.18', 64, dark, medium + ' letter-spacing="-3"')}
${rect(441, 358, 120, 46, sage, 23)}${text(455, 389, '↗ 12.4%', 22, green, bold)}
${repeat(4, (i) => line(105, 452 + i * 58, 779, 452 + i * 58, '#ecefed', 2))}
<path d="${path} L766 646 L106 646 Z" fill="url(#area)"/><path d="${path}" fill="none" stroke="${green}" stroke-linejoin="round" stroke-width="5"/>
${circle(766, 389, 9, green, '#fff', 3)}
${['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((s, i) => text(105 + i * 106, 702, s, 19, muted)).join('')}
${rect(867, 248, 508, 503, dark, 27)}
${text(908, 310, 'Spending', 27, '#fff', medium)}
${circle(1120, 493, 119, 'none', '#45625f', 39)}
<circle cx="1120" cy="493" r="119" fill="none" stroke="#d7fb91" stroke-width="39" stroke-dasharray="362 600" transform="rotate(-90 1120 493)"/>
<circle cx="1120" cy="493" r="119" fill="none" stroke="#a7dac7" stroke-width="39" stroke-dasharray="190 600" transform="rotate(90 1120 493)"/>
${text(1058, 508, '$4,680', 38, '#fff', medium)}${circle(956, 692, 8, '#d7fb91')}${text(974, 699, 'Fixed', 21, 'white')}
${circle(1095, 692, 8, '#a7dac7')}${text(1114, 699, 'Other', 21, 'white')}
${circle(1233, 692, 8, '#45625f')}${text(1252, 699, 'Flex', 21, 'white')}
${rect(64, 782, 1311, 316, 'white', 27)}${text(106, 854, 'Recent activity', 32, dark, medium)}
${text(1240, 852, 'See all ↗', 21, green, medium)}
${line(105, 893, 1331, 893, '#e5e9e6', 2)}${circle(139, 959, 32, '#edeee9')}${text(126, 970, 'M', 29, dark, bold)}
${text(201, 969, 'Mono Studio', 24, dark, medium)}${text(595, 969, 'Subscription', 22, muted)}${text(926, 969, 'Dec 04', 22, muted)}${text(1226, 969, '– $29.00', 25, dark, medium)}`,
)
const pale = '#e2ebff'
const hills = ['#829cc7', '#526c9f', '#364e80', '#243862', '#111f40', '#091329']
const ridge = repeat(6, (i) => {
  const base = [488, 585, 641, 736, 795, 896][i]
  const d = repeat(361, (n) => {
    const x = n * 4
    const h =
      base +
      Math.cos((x + i * 174) / 208) * 87 +
      Math.sin((x + i * 199) / 57) * 31 +
      Math.cos((x + i * 120) / 19) * 8 +
      Math.sin(x * 17.13 + i * 11.71) * 5 +
      Math.sin(x * 4.05 + i) * 6
    return ' L' + x + ' ' + h.toFixed(1)
  })
  return `<path fill="${hills[i]}" d="M0 1050${d} V1050Z"/>`
})
await save(
  'ridge',
  1440,
  1050,
  `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#183768"/><stop stop-color="#7697cc" offset=".3"/><stop stop-color="#f8ccb1" offset=".59"/><stop stop-color="#859ecc" offset="1"/></linearGradient></defs>
${rect(0, 0, 1440, 1050, 'url(#sky)')}${circle(1093, 331, 146, '#ffdfbb')}
${repeat(48, (i) => circle((i * 97) % 1440, (i * 73 + 29) % 294, 0.8 + (i % 4) / 3, '#ffffff90'))}
${ridge}
${text(76, 87, 'ALTITUDE', 32, pale, bold + ' letter-spacing="4"')}
${text(893, 83, 'Routes', 23, pale)}${text(1030, 83, 'About', 23, pale)}
<rect x="1174" y="40" width="183" height="65" stroke="white" stroke-width="2" rx="32" fill="none"/>
${text(1210, 81, 'Explore  ↗', 22, pale, medium)}
${text(80, 260, 'JOURNEY  /  01', 22, 'white', 'letter-spacing="5"')}
<text x="63" y="429" font-family="Times New Roman,serif" font-size="178" letter-spacing="-8" fill="white">Blue hour</text>
${text(80, 874, 'Into the alpine wilderness.', 33, pale)}
${text(80, 933, 'A field guide to the quiet trails of the Dolomites.', 25, pale)}
${circle(1199, 905, 41, 'none', pale, 2)}${circle(1303, 905, 41, 'white')}
${text(1180, 915, '←', 32, pale)}${text(1284, 916, '→', 32, dark)}
`,
)
