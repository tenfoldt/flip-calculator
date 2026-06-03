const fs = require('fs');
let html = fs.readFileSync('index.html','utf8');
html = html.replace('id="calc-root"', 'id="calc-standalone-root"');
fs.writeFileSync('index.html', html);
console.log('Fixed. Has correct id:', html.includes('id="calc-standalone-root"'));
