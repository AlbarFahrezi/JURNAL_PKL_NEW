export function messageFromError(error) {
  const data = error?.response?.data;

  if (data?.errors) {
    return Object.values(data.errors).flat().join(' ');
  }

  return data?.message || error?.message || 'Terjadi kesalahan.';
}

export function showToast(message, type = 'success') {
  window.dispatchEvent(
    new CustomEvent('app-toast', {
      detail: { message, type },
    })
  );
}

export function confirmDialog({
  title = 'Konfirmasi',
  message = 'Apakah Anda yakin?',
  confirmText = 'Hapus',
  cancelText = 'Batal',
  variant = 'danger',
}) {
  return new Promise((resolve) => {
    window.dispatchEvent(
      new CustomEvent('app-confirm', {
        detail: {
          title,
          message,
          confirmText,
          cancelText,
          variant,
          resolve,
        },
      })
    );
  });
}

export function unwrap(response) {
  const payload = response?.data?.data ?? response?.data ?? null;

  if (Array.isArray(payload)) {
    return payload;
  }

  if (Array.isArray(payload?.data)) {
    return payload.data;
  }

  return payload;
}

export function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // abaikan jika storage penuh
  }
}

export function isOwnedByUser(trx, targetUser) {
  if (!trx || !targetUser) return false;
  const trxUserId = trx.user_id ?? trx.user?.id;
  if (
    trxUserId !== undefined &&
    trxUserId !== null &&
    targetUser.id !== undefined &&
    targetUser.id !== null
  ) {
    return Number(trxUserId) === Number(targetUser.id);
  }
  return Boolean(trx.user?.name && trx.user.name === targetUser.name);
}

export function readStoredUser() {
  try {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}