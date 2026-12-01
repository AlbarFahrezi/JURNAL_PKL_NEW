const fs = require('fs');
const path = require('path');

const file = path.join(process.cwd(), 'src', 'App.jsx');

if (!fs.existsSync(file)) {
  console.error('❌ src/App.jsx tidak ditemukan. Jalankan dari root project.');
  process.exit(1);
}

let code = fs.readFileSync(file, 'utf8');
fs.writeFileSync(file + '.bak', code);

const log = [];

code = code.replace(/import \{ login, register \} from '\.\/services\/auth';\r?\n/, '');
if (!/import LoginPage from '\.\/LoginPage';/.test(code)) {
  code = code.replace(
    /(import api from '\.\/services\/api';\r?\n)/,
    "$1import LoginPage from './LoginPage';\n"
  );
  log.push('✅ import LoginPage ditambahkan');
} else {
  log.push('✔ import LoginPage sudah ada');
}

const idxLogo = code.indexOf('function Logo()');
const idxApp = code.indexOf('function App()');

if (idxLogo !== -1 && idxApp !== -1 && idxLogo < idxApp) {
  const start = code.lastIndexOf('/*', idxLogo);
  const end = code.lastIndexOf('/*', idxApp);
  if (start !== -1 && end > start) {
    code = code.slice(0, start) + code.slice(end);
    log.push('✅ Logo & LoginPage lama dihapus');
  } else {
    console.error('❌ Struktur komentar tidak sesuai, tidak ada yang diubah.');
    process.exit(1);
  }
} else {
  log.push('✔ Logo & LoginPage lama sudah tidak ada');
}

const logoutNew = `const logout = async () => {
    try {
      await api.post('/logout');
    } catch {
      // abaikan error, tetap logout di sisi client
    } finally {
      localStorage.removeItem('token');
      setToken(null);
      setUser(null);
      setView('dashboard');
      setViewHistory([]);
    }
  };
`;

const logoutRegex = /const logout = async \(\) => \{[\s\S]*?\/\/ close function body \(level 0\)\r?\n/;

if (logoutRegex.test(code)) {
  code = code.replace(logoutRegex, () => logoutNew);
  log.push('✅ logout diperbaiki');
} else if (/\} finally \{\s*localStorage\.removeItem\('token'\)/.test(code)) {
  log.push('✔ logout sudah benar');
} else {
  log.push('⚠ logout tidak ditemukan polanya, ganti manual');
}

fs.writeFileSync(file, code);
console.log(log.join('\n'));
console.log('\nSelesai. Backup: src/App.jsx.bak');