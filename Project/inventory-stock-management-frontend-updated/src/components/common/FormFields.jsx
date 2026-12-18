import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function Field({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  textarea = false,
}) {
  return (
    <label className="field">
      <span>
        {label}
        {required && ' *'}
      </span>

      {textarea ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          rows="3"
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
        />
      )}
    </label>
  );
}

function SearchableSelect({
  label,
  value,
  onChange,
  options = [],
  required = false,
  placeholder,
  allowClear = true,
  showSearch = true,
}) {
  const id = useId();
  const labelId = `${id}-label`;
  const listboxId = `${id}-listbox`;

  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const searchRef = useRef(null);
  const listRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [openUpward, setOpenUpward] = useState(false);
  const [pos, setPos] = useState({
    left: 0,
    width: 0,
    top: 0,
    bottom: 'auto',
    maxHeight: 280,
  });

  const safeOptions = useMemo(
    () => (Array.isArray(options) ? options : []),
    [options]
  );

  const selectedOption = useMemo(
    () => safeOptions.find((o) => String(o.id) === String(value ?? '')),
    [safeOptions, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return safeOptions;
    return safeOptions.filter((o) =>
      String(o.name ?? '')
        .toLowerCase()
        .includes(q)
    );
  }, [safeOptions, query]);

  const updatePosition = (forceUpward) => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const gap = 6;
    const margin = 10;

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const isUp =
      typeof forceUpward === 'boolean'
        ? forceUpward
        : spaceBelow < 240 && spaceAbove > spaceBelow;

    const width = Math.min(rect.width, vw - margin * 2);
    const left = Math.max(margin, Math.min(rect.left, vw - width - margin));

    if (isUp) {
      setPos({
        left,
        width,
        top: 'auto',
        bottom: vh - rect.top + gap,
        maxHeight: Math.min(280, Math.max(130, spaceAbove - gap)),
      });
    } else {
      setPos({
        left,
        width,
        top: rect.bottom + gap,
        bottom: 'auto',
        maxHeight: Math.min(280, Math.max(130, spaceBelow - gap)),
      });
    }

    return isUp;
  };

  const openDropdown = () => {
    const isUp = updatePosition();
    setOpenUpward(Boolean(isUp));
    setQuery('');
    const currentIdx = safeOptions.findIndex(
      (o) => String(o.id) === String(value ?? '')
    );
    setActiveIndex(currentIdx >= 0 ? currentIdx : 0);
    setOpen(true);
  };

  const closeDropdown = (returnFocus = false) => {
    setOpen(false);
    setQuery('');
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  };

  const handleSelect = (option) => {
    onChange(String(option.id));
    closeDropdown(true);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange('');
    setQuery('');
    triggerRef.current?.focus();
  };

  // Fokus ke kolom pencarian saat dropdown dibuka
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      if (showSearch) {
        searchRef.current?.focus();
      }
      const selectedEl = listRef.current?.querySelector(
        `[data-idx="${activeIndex}"]`
      );
      selectedEl?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, showSearch]);

  // Tutup saat klik di luar + jaga posisi saat modal/halaman di-scroll
  useEffect(() => {
    if (!open) return;

    const handleOutside = (e) => {
      if (
        wrapRef.current?.contains(e.target) ||
        panelRef.current?.contains(e.target)
      ) {
        return;
      }
      closeDropdown(false);
    };

    const handleScrollOrResize = (e) => {
      if (panelRef.current?.contains(e.target)) return;
      if (!triggerRef.current) {
        closeDropdown(false);
        return;
      }
      const rect = triggerRef.current.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        closeDropdown(false);
        return;
      }
      updatePosition(openUpward);
    };

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, openUpward]);

  // Reset highlight ke paling atas saat mengetik kata kunci
  useEffect(() => {
    if (open) {
      setActiveIndex(0);
    }
  }, [query, open]);

  // Pastikan opsi yang di-highlight selalu kelihatan saat pakai panah keyboard
  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector(`[data-idx="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const handleTriggerKeyDown = (e) => {
    if (
      e.key === 'ArrowDown' ||
      e.key === 'ArrowUp' ||
      e.key === 'Enter' ||
      e.key === ' '
    ) {
      e.preventDefault();
      if (!open) openDropdown();
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      closeDropdown(true);
    }
  };

  const handlePanelKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeDropdown(true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) =>
        filteredOptions.length ? (i + 1) % filteredOptions.length : 0
      );
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) =>
        filteredOptions.length
          ? (i - 1 + filteredOptions.length) % filteredOptions.length
          : 0
      );
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredOptions[activeIndex];
      if (target) {
        handleSelect(target);
      }
    }
  };

  const hasValue =
    value !== undefined && value !== null && String(value) !== '';

  return (
    <div className="field ss-field" ref={wrapRef}>
      <span
        id={labelId}
        onClick={() => triggerRef.current?.focus()}
        style={{ cursor: 'pointer' }}
      >
        {label}
        {required && ' *'}
      </span>

      <div className="ss-wrap">
        {/* Input tersembunyi agar validasi HTML5 required tetap berjalan */}
        {required && (
          <input
            className="ss-hidden-required"
            tabIndex={-1}
            aria-hidden="true"
            value={hasValue ? String(value) : ''}
            onChange={() => {}}
            required
          />
        )}

        <button
          ref={triggerRef}
          type="button"
          className={`ss-trigger ${open ? 'is-open' : ''}`}
          aria-labelledby={labelId}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          onClick={() => (open ? closeDropdown(false) : openDropdown())}
          onKeyDown={handleTriggerKeyDown}
        >
          <span
            className={`ss-trigger-text ${selectedOption ? '' : 'is-placeholder'}`}
          >
            {selectedOption ? selectedOption.name : placeholder}
          </span>

          <span className="ss-trigger-icons">
            {allowClear && hasValue && (
              <span
                role="button"
                tabIndex={-1}
                aria-label={`Hapus pilihan ${label}`}
                className="ss-clear"
                onClick={handleClear}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </span>
            )}
            <svg
              className={`ss-chevron ${open ? 'is-open' : ''}`}
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </button>
      </div>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            className="ss-popover"
            style={{
              left: `${pos.left}px`,
              width: `${pos.width}px`,
              top: pos.top === 'auto' ? 'auto' : `${pos.top}px`,
              bottom: pos.bottom === 'auto' ? 'auto' : `${pos.bottom}px`,
              maxHeight: `${pos.maxHeight}px`,
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onKeyDown={handlePanelKeyDown}
          >
            {showSearch && (
              <div className="ss-search-wrap">
                <svg
                  className="ss-search-icon"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  ref={searchRef}
                  type="text"
                  className="ss-search-input"
                  placeholder={`Cari ${String(label || '').toLowerCase()}...`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="ss-search-clear"
                    onClick={() => {
                      setQuery('');
                      searchRef.current?.focus();
                    }}
                    aria-label="Hapus pencarian"
                  >
                    ×
                  </button>
                )}
              </div>
            )}

            <div
              className="ss-list"
              role="listbox"
              id={listboxId}
              ref={listRef}
            >
              {filteredOptions.length === 0 ? (
                <div className="ss-empty">
                  {safeOptions.length === 0
                    ? `Belum ada data ${String(label || '').toLowerCase()}.`
                    : `Tidak ditemukan "${query}"`}
                </div>
              ) : (
                filteredOptions.map((o, idx) => {
                  const isSelected = String(o.id) === String(value ?? '');
                  const isActive = idx === activeIndex;

                  return (
                    <button
                      key={o.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-idx={idx}
                      className={`ss-option ${isSelected ? 'is-selected' : ''} ${
                        isActive ? 'is-active' : ''
                      }`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelect(o)}
                    >
                      <span className="ss-option-label">{o.name}</span>
                      {isSelected && (
                        <svg
                          className="ss-check"
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {showSearch && safeOptions.length > 0 && (
              <div className="ss-footer">
                <span>
                  {filteredOptions.length === safeOptions.length
                    ? `${safeOptions.length} pilihan`
                    : `${filteredOptions.length} dari ${safeOptions.length} pilihan`}
                </span>
                <span>↑↓ pilih • Enter simpan</span>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}

export function SelectField({ label, value, onChange, options, required }) {
  return (
    <SearchableSelect
      label={label}
      value={value}
      onChange={onChange}
      options={options}
      required={required}
      placeholder={`Pilih ${label}`}
      allowClear
      showSearch
    />
  );
}

export function SelectSimple({ label, value, onChange, options = [] }) {
  return (
    <SearchableSelect
      label={label}
      value={value}
      onChange={onChange}
      options={options}
      required={false}
      placeholder={`Pilih ${label}`}
      allowClear={false}
      showSearch={Array.isArray(options) && options.length > 5}
    />
  );
}
export function NumericInput({
  label,
  value,
  onChange,
  min = 1,
  max,
  required = false,
  placeholder = '1',
  allowZero = false,
  disabled = false,
  showStepper = true,
  className = '',
  id,
  name,
}) {
  const autoId = useId();
  const inputId = id || autoId;

  const wrapRef = useRef(null);
  const timerRef = useRef(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const triggerInvalid = (msg) => {
    setErrorMsg(msg);

    const el = wrapRef.current;
    if (el) {
      el.classList.remove('is-shake');
      void el.offsetWidth; // paksa ulang animasi shake meski ditekan berkali-kali
      el.classList.add('is-shake');
    }

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setErrorMsg('');
      wrapRef.current?.classList.remove('is-shake');
    }, 2200);
  };

  const clearError = () => {
    if (!errorMsg) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    setErrorMsg('');
    wrapRef.current?.classList.remove('is-shake');
  };

  const commitNumber = (nextNum) => {
    if (nextNum < min) {
      triggerInvalid(`Minimal jumlah adalah ${min}.`);
      return;
    }
    if (typeof max === 'number' && nextNum > max) {
      triggerInvalid(`Maksimal jumlah adalah ${max}.`);
      return;
    }
    clearError();
    onChange(String(nextNum));
  };

  const stepValue = (delta) => {
    const current = parseInt(String(value ?? ''), 10);
    const base = Number.isNaN(current) ? (delta > 0 ? min - 1 : min) : current;
    commitNumber(base + delta);
  };

  const handleKeyDown = (e) => {
    // Izinkan shortcut keyboard & navigasi
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const allowedKeys = [
      'Backspace',
      'Delete',
      'Tab',
      'Escape',
      'Enter',
      'ArrowLeft',
      'ArrowRight',
      'Home',
      'End',
    ];
    if (allowedKeys.includes(e.key)) return;

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      stepValue(1);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      stepValue(-1);
      return;
    }

    // Tolak karakter selain angka 0-9 (termasuk '-', '+', 'e', '.', ',', huruf)
    if (e.key.length === 1 && !/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      if (e.key === '-') {
        triggerInvalid('Tidak boleh minus (-). Hanya angka bulat positif.');
      } else {
        triggerInvalid('Hanya angka (0–9), tidak boleh huruf atau simbol lain.');
      }
    }
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData.getData('text').trim();
    if (!/^\d+$/.test(pasted)) {
      e.preventDefault();
      triggerInvalid('Tempelen ditolak. Hanya angka bulat positif (0–9).');
      return;
    }
    if (!allowZero && min >= 1 && /^0/.test(pasted)) {
      e.preventDefault();
      triggerInvalid(`Minimal jumlah adalah ${min}.`);
      return;
    }
    if (typeof max === 'number' && Number(pasted) > max) {
      e.preventDefault();
      triggerInvalid(`Maksimal jumlah adalah ${max}.`);
      return;
    }
    clearError();
  };

  const handleChange = (e) => {
    const raw = e.target.value;

    // Izinkan kosong sementara saat user menghapus untuk mengetik angka baru
    if (raw === '') {
      clearError();
      onChange('');
      return;
    }

    // Cadangan untuk keyboard HP / IME yang kadang melewati onKeyDown
    if (!/^\d+$/.test(raw)) {
      triggerInvalid('Hanya angka (0–9), tidak boleh huruf atau simbol lain.');
      const cleaned = raw.replace(/\D/g, '');
      if (cleaned && (!allowZero && min >= 1 && /^0+/.test(cleaned))) {
        onChange(cleaned.replace(/^0+/, ''));
        return;
      }
      onChange(cleaned);
      return;
    }

    if (!allowZero && min >= 1 && /^0/.test(raw)) {
      triggerInvalid(`Minimal jumlah adalah ${min}.`);
      return;
    }

    if (typeof max === 'number' && Number(raw) > max) {
      triggerInvalid(`Maksimal jumlah adalah ${max}.`);
      return;
    }

    clearError();
    onChange(raw);
  };

  return (
    <div className={`field num-field ${className}`}>
      {label && (
        <label htmlFor={inputId}>
          {label}
          {required && ' *'}
        </label>
      )}

      <div
        ref={wrapRef}
        className={`num-input-wrap ${errorMsg ? 'has-error' : ''}`}
      >
        <input
          id={inputId}
          name={name}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          value={value ?? ''}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          aria-invalid={Boolean(errorMsg)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onChange={handleChange}
          className="num-input"
        />

        {showStepper && (
          <div className="num-stepper">
            <button
              type="button"
              tabIndex={-1}
              disabled={disabled}
              aria-label="Tambah jumlah"
              onClick={() => stepValue(1)}
            >
              ▲
            </button>
            <button
              type="button"
              tabIndex={-1}
              disabled={disabled}
              aria-label="Kurangi jumlah"
              onClick={() => stepValue(-1)}
            >
              ▼
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <span className="num-error-msg" role="alert">
          {errorMsg}
        </span>
      )}
    </div>
  );
}