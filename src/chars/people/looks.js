// From the people library (~/Downloads/neon-vice-chars/lab); changes for the game are marked "game:".
// ids: 1 skin 2 hair 3 top 4 inner top 5 bottom 6 shoes 7 extra 8 hat
const F = (t, i, b, s = 'leather', e = 'leather') => ({ 1: 'skin', 2: 'hair', 3: t, 4: i, 5: b, 6: s, 7: e, 8: 'knit' })
export const FABRICS = { '04': F('leather', 'cotton', 'cotton'), '09': F('suit', 'cotton', 'suit', 'leather', 'metal'), '11': F('cotton', 'cotton', 'cotton', 'leather', 'cotton'), '13': F('suit', 'cotton', 'denim', 'leather', 'leather'), '15': F('cotton', 'cotton', 'cotton', 'leather', 'leather'), '06': F('knit', 'cotton', 'denim', 'leather', 'knit'), '07': F('cotton', 'cotton', 'cotton'), '08': F('cotton', 'cotton', 'denim', 'none'), '14': F('fur', 'cotton', 'suit'), '17': F('leather', 'cotton', 'denim', 'leather', 'metal') }
export const IRIS = { '04': '#4a5058', '09': '#2e1a0f', '11': '#5d7682', '13': '#4d3d26', '15': '#3d2616', '06': '#6a8290', '07': '#4a2b18', '08': '#5b4427', '14': '#6b8478', '17': '#412917' }
// [colour, how much of the original shading to keep, pattern, colour 2, colour 3, fabric]
export const OUTFITS = {
  '04': [{}, { 3: ['#6b3f22', 0.9], 4: ['#d8d2c4', 0.9], 5: ['#23262e', 0.8] }, { 3: ['#1d2b45', 0.8, 0, 0, 0, 'suit'], 4: ['#c9c9c9', 0.9], 5: ['#1b2436', 0.8, 0, 0, 0, 'suit'] }],
  '09': [{}, { 3: ['#e9e2d0', 0.9], 4: ['#7a1f3d', 0.7], 5: ['#e4dcc8', 0.9] }, { 3: ['#1b1b22', 0.9, 'pin', '#6a6a78'], 4: ['#c9b98f', 0.7], 5: ['#1b1b22', 0.9, 'pin', '#6a6a78'] }],
  '11': [{}, { 3: ['#101114', 0.8], 5: ['#24303a', 0.12, 'bands', '#24303a'] }, { 3: ['#e8e6df', 0.8], 5: ['#5b6040', 0.1, 'camo', '#30351f', '#8b8560'] }],
  '13': [{}, { 3: ['#5a1f2a', 0.8], 4: ['#e6e2da', 0.9], 5: ['#26282c', 0.9] }, { 3: ['#c8b48c', 0.8], 4: ['#6f93b5', 0.9], 5: ['#3a2c20', 0.9, 0, 0, 0, 'suit'], 6: ['#5b321a', 0.8] }],
  '15': [{}, { 3: ['#7a2420', 0.8], 5: ['#22252a', 0.8], 8: ['#7f7a70', 0.8] }, { 3: ['#56614a', 0.8], 5: ['#6d5f45', 0.5, 'camo', '#40402c', '#8f8262'], 8: ['#22262b', 0.8] }],
  '06': [{}, { 3: ['#a3563a', 0.8], 5: ['#22242b', 0.8], 7: ['#e4d9c3', 0.8] }, { 3: ['#c9c2b4', 0.8], 4: ['#1c4a4f', 0.9], 5: ['#c9b48f', 0.8, 0, 0, 0, 'cotton'], 7: ['#8c2f3f', 0.8] }],
  '07': [{}, { 3: ['#e6447a', 0.7, 'floral', '#0f6d66', '#ffd9a0'], 5: ['#1c2028', 0.8] }, { 3: ['#f2efe8', 0.7, 'stripes', '#23365c'], 5: ['#476a8d', 0.8, 0, 0, 0, 'denim'] }],
  '08': [{}, { 3: ['#1f7d86', 0.9], 5: ['#e6e2d8', 0.8] }, { 3: ['#a02a2a', 0.9, 'plaid', '#1b1d22', '#e4d8b8'], 5: ['#1f2126', 0.8] }],
  '14': [{}, { 3: ['#e9e4da', 0.8], 5: ['#111215', 0.8, 0, 0, 0, 'leather'] }, { 3: ['#d0337c', 0.8], 5: ['#2a4c86', 0.8, 0, 0, 0, 'denim'] }],
  '17': [{}, { 3: ['#7a2a1c', 0.9], 5: ['#1c1d21', 0.8] }, { 3: ['#2b4467', 0.9, 0, 0, 0, 'denim'], 5: ['#7f7a63', 0.8, 0, 0, 0, 'cotton'] }],
}
// More outfits per person. tint: same format as OUTFITS; cut: limbs.js; over: [garment, colours, fabric]; acc: accessories (worn together with it)
export const LOOKS = {
  '04': [
    { name: 'long coat', tint: { 4: ['#d8d2c4', 0.9], 5: ['#23262e', 0.8] }, over: [['coat', ['#2c3038', 1], 'suit']], acc: [{ type: 'fedora', felt: true, color: '#23262d' }] },
    { name: 'winter vest', tint: { 3: ['#3a3f46', 0.8, 0, 0, 0, 'knit'], 5: ['#2c3a55', 0.8, 0, 0, 0, 'denim'] }, over: [['puffer', ['#b5461f', 1], 'cotton']], acc: [{ type: 'beanie', color: '#33404f' }] }],
  '09': [
    { name: 'camel coat', tint: { 3: ['#1b1b22', 0.9], 4: ['#e6e2da', 0.8], 5: ['#1b1b22', 0.9] }, over: [['coat', ['#b08850', 1], 'suit']], acc: ['shades'] },
    { name: 'check suit', tint: { 3: ['#4a5262', 0.9, 'plaid', '#39404e', '#8f98a8'], 4: ['#1c1d24', 0.7], 5: ['#4a5262', 0.9, 'plaid', '#39404e', '#8f98a8'] }, acc: [{ type: 'reading', metal: 'black' }] }],
  '11': [
    { name: 'beach shirt', tint: { 3: ['#f0ede4', 0.8], 5: ['#c9b48f', 0.12] }, cut: { legs: 'knee' }, over: [['shirt', ['#0f7f86', 1, 'floral', '#f2c14e', '#e2603c'], 'cotton']], acc: ['aviators', { type: 'thinchain', metal: 'gold' }, { type: 'beads', side: 'Right' }, { type: 'digitalwatch', side: 'Left' }] },
    { name: 'street jacket', tint: { 3: ['#e8e6df', 0.8], 5: ['#17181c', 0.12] }, over: [['jacket', ['#20242c', 1], 'leather']], acc: [{ type: 'snapback', color: '#1b1d22' }, { type: 'dogtags', metal: 'steel' }, { type: 'signet', metal: 'gold', side: 'Right', finger: 'Ring' }] }],
  '13': [
    { name: 'rolled sleeves', tint: { 3: ['#5b3b26', 0.8], 4: ['#c9d6e2', 0.9], 5: ['#2a2f3a', 0.9] }, cut: { sleeves: 'elbow' }, acc: [{ type: 'round', metal: 'gold' }, { type: 'metalwatch', bare: true }, { type: 'leatherband', side: 'Right', bare: true }, { type: 'bandring', metal: 'gold', side: 'Left', finger: 'Ring' }] },
    { name: 'dark coat', tint: { 3: ['#33363d', 0.8], 4: ['#e6e2da', 0.9] }, over: [['coat', ['#4a1f24', 1], 'suit']], acc: ['shades', { type: 'signet', metal: 'gold', side: 'Right', finger: 'Pinky' }] }],
  '15': [
    { name: 'padded vest', tint: { 3: ['#6f7377', 0.8], 5: ['#1f2227', 0.8] }, over: [['puffer', ['#1f3d5a', 1], 'cotton']], acc: [{ type: 'reading' }] },
    { name: 'summer runner', tint: { 3: ['#c8c2b4', 0.8], 5: ['#2b2f36', 0.8] }, cut: { legs: 'knee' }, acc: ['backpack', 'sport'] }],
  '06': [
    { name: 'pleated skirt', tint: { 3: ['#c9c2b4', 0.8], 7: ['#8c2f3f', 0.8] }, cut: { legs: 'skirt', tights: '#17171b' }, over: [['midi', ['#5a2430', 1, 'plaid', '#1f2a3a', '#d8c49a'], 'suit']], acc: [{ type: 'hoops', metal: 'gold' }, { type: 'round', metal: 'gold' }, { type: 'gemring', side: 'Right', finger: 'Ring' }] },
    { name: 'autumn coat', tint: { 3: ['#e6dfd0', 0.8], 5: ['#2a3852', 0.8], 7: ['#c7772e', 0.8] }, over: [['coat', ['#8a6a48', 1], 'suit']], acc: [{ type: 'beanie', color: '#8c2f3f', pom: true }, 'studs'] }],
  '07': [
    { name: 'summer skirt', tint: {}, cut: { legs: 'skirt' }, over: [['mini', ['#e8e2d4', 1, 'bands', '#d0456a'], 'cotton']], acc: ['cateye', { type: 'studs' }, { type: 'bangles', metal: 'gold', side: 'Right' }, { type: 'anklet', metal: 'gold' }] },
    { name: 'long skirt', tint: { 3: ['#f2efe8', 0.7] }, cut: { legs: 'skirt' }, over: [['maxi', ['#1c5a62', 1, 'floral', '#f0a65a', '#f6e4c0'], 'cotton']], acc: [{ type: 'bighoops', metal: 'gold' }, { type: 'thickchain', metal: 'gold' }, { type: 'beads', side: 'Left' }, { type: 'handbag', color: '#7a4a2a' }] },
    { name: 'open shirt and shorts', tint: { 5: ['#3f638b', 0.8, 0, 0, 0, 'denim'] }, cut: { legs: 'hot' }, over: [['shirt', ['#f3d9c0', 1], 'cotton']], acc: ['shades', { type: 'headphonesneck' }, { type: 'digitalwatch', side: 'Left' }] }],
  '08': [
    { name: 'office skirt', tint: { 3: ['#f0ece2', 0.9] }, cut: { legs: 'skirt', tights: '#2a2224' }, over: [['midi', ['#23262d', 1], 'suit']], acc: ['reading', { type: 'pearls' }, 'studs'] },
    { name: 'short sleeves', tint: { 3: ['#e0a32e', 0.9], 5: ['#2b4b78', 0.8, 0, 0, 0, 'denim'] }, cut: { sleeves: 'short', legs: 'capri' }, acc: ['cateye', { type: 'drops', metal: 'gold' }, { type: 'leatherwatch', side: 'Left', bare: true }, { type: 'beads', side: 'Right', bare: true }] },
    { name: 'long coat', tint: { 3: ['#1f2126', 0.9], 5: ['#e6e2d8', 0.8] }, over: [['coat', ['#9c2f3a', 1], 'suit']], acc: [{ type: 'drops', metal: 'silver' }, { type: 'fedora', felt: true, color: '#2a2024' }] }],
  '14': [
    { name: 'club skirt', tint: { 3: ['#17171b', 0.8] }, cut: { legs: 'skirt' }, over: [['mini', ['#b01f5a', 1], 'leather']], acc: ['cateye', { type: 'gemring', side: 'Right', finger: 'Middle' }] },
    { name: 'evening skirt', tint: { 3: ['#6a1f2c', 0.8] }, cut: { legs: 'skirt', tights: '#141417' }, over: [['midi', ['#17181d', 1], 'suit']], acc: [{ type: 'pendant', metal: 'silver' }, { type: 'bandring', side: 'Left', finger: 'Index', metal: 'silver' }] }],
  '17': [
    { name: 'festival skirt', tint: { 3: ['#2a2a30', 0.9] }, cut: { legs: 'skirt' }, over: [['maxi', ['#7a2a1c', 1, 'bands', '#e0a040'], 'cotton']], acc: [{ type: 'bighoops', metal: 'gold' }, { type: 'choker' }, { type: 'bangles', metal: 'gold', side: 'Left' }, { type: 'gemring', side: 'Right', finger: 'Ring' }] },
    { name: 'shorts and open shirt', tint: { 5: ['#4a6a90', 0.8, 0, 0, 0, 'denim'] }, cut: { legs: 'short' }, over: [['shirt', ['#d8d0bc', 1, 'plaid', '#6a3a2a', '#23272e'], 'cotton']], acc: ['aviators', { type: 'bandana', color: '#8c2222' }, { type: 'leatherband', side: 'Right' }] }],
}
// what goes with the three first outfits
export const WORN = {
  '04': [[], ['aviators'], [{ type: 'cap', color: '#2b2f38' }]],
  '09': [[], ['shades'], [{ type: 'sling' }]],
  '11': [[{ type: 'dogtags', metal: 'steel' }, { type: 'leatherwatch', side: 'Left' }], ['cap', { type: 'thickchain', metal: 'gold' }, { type: 'metalwatch', side: 'Left' }], ['aviators', { type: 'headphonesneck' }, { type: 'digitalwatch', side: 'Left' }]],
  '13': [[{ type: 'bandring', metal: 'gold', side: 'Left', finger: 'Ring' }], ['shades', { type: 'signet', metal: 'gold', side: 'Right', finger: 'Pinky' }], ['round']],
  '15': [[], ['backpack'], ['sport', 'sling']],
  '06': [['studs', { type: 'bandring', metal: 'gold', side: 'Left', finger: 'Ring' }], ['shades', { type: 'hoops', metal: 'gold' }], [{ type: 'headband' }, 'studs']],
  '07': [[{ type: 'studs' }, { type: 'leatherwatch', side: 'Left' }], ['shades', { type: 'pendant', metal: 'gold', shape: 'gem' }, { type: 'bangles', metal: 'silver', side: 'Right' }], ['backpack', 'headphones', { type: 'digitalwatch', side: 'Left' }]],
  '08': [['reading', 'studs'], ['shades', { type: 'handbag', color: '#5a2a20' }], [{ type: 'bucket', color: '#c9b48f' }, { type: 'drops', metal: 'gold' }]],
  '14': [[{ type: 'pendant', metal: 'gold' }], ['shades', { type: 'gemring', side: 'Right', finger: 'Ring' }], [{ type: 'handbag', color: '#17171b' }]],
  '17': [[{ type: 'hoops', metal: 'gold' }, { type: 'leatherband', side: 'Right' }], ['aviators', { type: 'bighoops', metal: 'silver' }, { type: 'cuff', metal: 'silver', side: 'Left' }], [{ type: 'bandana', color: '#22252c' }, { type: 'ropechain', metal: 'gold' }]],
}
