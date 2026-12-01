// Jalankan dari root project:  node patch-login-bug.cjs
// Memperbaiki efek /profile di src/App.jsx supaya login tidak tertahan oleh error lama.
// Backup otomatis: src/App.jsx.bak2

const fs = require('fs');
const path = require('path');

const file = path.join(process.cwd(), 'src', 'App.jsx');

if (!fs.existsSync(file)) {
  console.error('❌ src/App.jsx tidak ditemukan. Jalankan dari root project.');
  process.exit(1);
}

let code = fs.readFileSync(file, 'utf8');
fs.writeFileSync(file + '.bak2', code);

const effectRegex =
  /useEffect\(\(\) => \{\s*api\.get\('\/profile'\)[\s\S]*?\}, \[token\]\);/;

const effectNew = `useEffect(() => {
    // tidak ada token: tidak perlu cek profil (jangan sisakan error lama)
    if (!token) {
      setUser(null);
      setBooting(false);
      return undefined;
    }

    let ignore = false;

    setBooting(true);
    setAuthError('');

    api.get('/profile')
      .then((r) => {
        if (ignore) return;

        setUser(r.data.user);
        setBooting(false);
      })
      .catch((e) => {
        if (ignore) return;

        localStorage.removeItem('token');
        setToken(null);
        setBooting(false);
        setAuthError(messageFromError(e));
      });

    return () => {
      ignore = true;
    };
  }, [token]);`;

if (effectRegex.test(code)) {
  code = code.replace(effectRegex, () => effectNew);
  fs.writeFileSync(file, code);
  console.log('✅ Efek /profile diperbaiki.');
  console.log('Backup: src/App.jsx.bak2');
} else if (code.includes('// tidak ada token: tidak perlu cek profil')) {
  console.log('✔ Sudah diperbaiki sebelumnya.');
} else {
  console.error('⚠ Pola efek /profile tidak ditemukan. Tidak ada yang diubah.');
  process.exit(1);
}