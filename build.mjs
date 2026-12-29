// Вшиває стилі й скрипти в index.html, щоб сторінка працювала навіть на поганому зв'язку:
// або вона доїхала вся, або не доїхала зовсім. Сирці лежать у css/ і js/.
// Запуск після кожної зміни в них:  node build.mjs
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const es = (a, input) => execSync(`npx --yes esbuild@0.28.2 ${a}`, { input, encoding: 'utf8', maxBuffer: 1e8 }).trim();
const css = es('--loader=css --minify', readFileSync('css/seven.css', 'utf8') + '\n' + readFileSync('css/main.css', 'utf8'));
const js = es('js/app.js --bundle --minify --format=iife --charset=utf8 --target=es2020').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const text = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const forge = text(es('js/forge.js --bundle --minify --format=iife --charset=utf8 --target=es2020'));
const put = (h, re, s) => { if (!re.test(h)) throw new Error('Немає мітки ' + re); return h.replace(re, () => s); };
let h = readFileSync('index.html', 'utf8'); // скрипт стартує після першого кадру: спершу людина бачить дім і заголовок, а тоді рахуємо 3D
h = put(h, /<style id="css">[\s\S]*?<\/style>/, `<style id="css">${css}</style>`);
h = put(h, /<script type="text\/plain" id="forge">[\s\S]*?<\/script>/, `<script type="text/plain" id="forge">${forge}</script>`);
h = put(h, /<script type="module" id="js">[\s\S]*?<\/script>/, `<script type="module" id="js">(()=>{let d=0;const go=()=>{if(d)return;d=1;setTimeout(()=>{${js}})},v=document.getElementById('film');if(v&&v.src&&!(v.currentTime>0)){v.addEventListener('timeupdate',go,{once:true});v.addEventListener('playing',()=>setTimeout(go,60),{once:true});setTimeout(go,1400)}else requestAnimationFrame(go)})();</script>`);
writeFileSync('index.html', h);
console.log(`index.html ${(h.length / 1024).toFixed(0)} КБ`);
