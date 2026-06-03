const fs = require('fs');

let calc = fs.readFileSync('../flip-tracker/public/js/calculator.js','utf8');
let num  = fs.readFileSync('../flip-tracker/public/js/numFormat.js','utf8');
const base = fs.readFileSync('../flip-tracker/public-calculator/index.html','utf8');

// Stub server-only functions so standalone works without a backend
calc = calc.replace(/function scheduleCalcSave\(\)\s*\{[\s\S]*?\n\}/m, 'function scheduleCalcSave() {}');
calc = calc.replace(/async function saveCalcState\(\)\s*\{[\s\S]*?\n\}/m, 'async function saveCalcState() {}');

const apiStub = `
// Standalone mode - no server
function api() { return Promise.resolve({}); }
const currentFlipId = null;
`;

const scriptStart = base.indexOf('<script>');
const before = base.slice(0, scriptStart);
const newHtml = before + '<script>\n' + apiStub + '\n' + num + '\n\n' + calc + '\n\ninitCalculator("standalone");\n</script>\n</body>\n</html>';

fs.writeFileSync('index.html', newHtml);
console.log('Built:', newHtml.length, 'bytes');
