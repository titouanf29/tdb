// node demander.js [ancien|complet] "question" … : ce que Nord répond, sans navigateur
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process'), MODE = /^(ancien|complet)$/, dits = process.argv.slice(2);
const jeu = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dem-')), 'questions.json'); fs.writeFileSync(jeu, JSON.stringify(dits.filter((x) => !MODE.test(x)).map((q) => [q, '.'])));
try { console.log(execFileSync('node', [path.join(__dirname, 'questions.js'), 'tout', ...dits.filter((x) => MODE.test(x))], { env: { ...process.env, JEU: jeu } }).toString()); } catch (e) { console.log(String(e.stdout || e)); } fs.rmSync(path.dirname(jeu), { recursive: true, force: true });
