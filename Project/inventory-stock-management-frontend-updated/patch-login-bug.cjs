useEffect(() => {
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
}, [token]);