import { useCallback, useEffect, useRef, useState } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import api from '../../services/api';
import Icon from '../../Icons';

function messageFromError(error) {
  const data = error?.response?.data;

  if (data?.errors) {
    return Object.values(data.errors).flat().join(' ');
  }

  return data?.message || error?.message || 'Terjadi kesalahan.';
}

function Modal({ title, onClose, children }) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="icon-button" onClick={onClose} aria-label="Tutup">
            <Icon name="close" size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Alert({ children, type = 'error' }) {
  return <div className={`alert ${type}`}>{children}</div>;
}

function Field({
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

export default function ForceResetCameraModal({ target, onClose, onSuccess }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const faceLandmarkerRef = useRef(null);
  const lastVideoTimeRef = useRef(-1);

  // State ref untuk liveness detection (wajib mata terbuka -> berkedip -> terbuka lagi)
  const sawOpenEyesRef = useRef(false);
  const sawClosedEyesRef = useRef(false);
  const livenessVerifiedRef = useRef(false);

  const [modelReady, setModelReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [faceStatus, setFaceStatus] = useState({
    positioned: false,
    livenessVerified: false,
    message: 'Memuat sistem AI liveness detection...',
  });
  const [photoBlob, setPhotoBlob] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const resetLivenessState = useCallback(() => {
    sawOpenEyesRef.current = false;
    sawClosedEyesRef.current = false;
    livenessVerifiedRef.current = false;
  }, []);

  // 1. Inisialisasi Model AI MediaPipe FaceLandmarker (dengan Face Blendshapes)
  useEffect(() => {
    let active = true;

    const initFaceLandmarker = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        );

        const landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          },
          runningMode: 'VIDEO',
          numFaces: 2,
          outputFaceBlendshapes: true,
          minFaceDetectionConfidence: 0.7,
          minFacePresenceConfidence: 0.7,
          minTrackingConfidence: 0.7,
        });

        if (!active) {
          landmarker.close();
          return;
        }

        faceLandmarkerRef.current = landmarker;
        setModelReady(true);
        setFaceStatus({
          positioned: false,
          livenessVerified: false,
          message: 'Arahkan wajah Anda ke dalam bingkai oval...',
        });
      } catch (err) {
        if (active) {
          setCameraError(
            'Gagal memuat model liveness detection. Pastikan koneksi internet aktif: ' +
              (err?.message || '')
          );
        }
      }
    };

    initFaceLandmarker();

    return () => {
      active = false;
      if (faceLandmarkerRef.current) {
        faceLandmarkerRef.current.close();
        faceLandmarkerRef.current = null;
      }
    };
  }, []);

  // 2. Evaluasi Posisi Wajah & Liveness (Deteksi Kedipan Mata)
  const evaluateFaceAndLiveness = useCallback(
    (video) => {
      if (
        !video ||
        video.readyState < 2 ||
        !video.videoWidth ||
        !video.videoHeight
      ) {
        return {
          positioned: false,
          livenessVerified: false,
          message: 'Menunggu stream video kamera...',
        };
      }

      const landmarker = faceLandmarkerRef.current;
      if (!landmarker) {
        return {
          positioned: false,
          livenessVerified: false,
          message: 'Memuat model AI liveness detection...',
        };
      }

      const now = performance.now();
      if (now <= lastVideoTimeRef.current) {
        return null;
      }
      lastVideoTimeRef.current = now;

      const result = landmarker.detectForVideo(video, now);
      const faces = result?.faceLandmarks || [];

      if (faces.length === 0) {
        resetLivenessState();
        return {
          positioned: false,
          livenessVerified: false,
          message:
            'Wajah tidak terdeteksi! Arahkan wajah asli Anda ke dalam bingkai oval.',
        };
      }

      if (faces.length > 1) {
        resetLivenessState();
        return {
          positioned: false,
          livenessVerified: false,
          message:
            'Terdeteksi lebih dari 1 wajah! Pastikan hanya Anda sendiri di depan kamera.',
        };
      }

      // Hitung bounding box wajah dari titik landmark
      const landmarks = faces[0];
      let minX = 1;
      let maxX = 0;
      let minY = 1;
      let maxY = 0;

      for (const pt of landmarks) {
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
      }

      const boxWidth = maxX - minX;
      const boxHeight = maxY - minY;

      if (boxWidth < 0.16 || boxHeight < 0.22) {
        resetLivenessState();
        return {
          positioned: false,
          livenessVerified: false,
          message:
            'Wajah terlalu jauh. Dekatkan wajah Anda ke dalam bingkai oval.',
        };
      }

      // Pastikan titik tengah wajah berada di dalam oval tengah
      const centerX = (minX + maxX) / 2;
      const centerY = (minY + maxY) / 2;
      const normDist =
        Math.pow((centerX - 0.5) / 0.2, 2) +
        Math.pow((centerY - 0.5) / 0.32, 2);

      if (normDist > 1.0) {
        resetLivenessState();
        return {
          positioned: false,
          livenessVerified: false,
          message: 'Posisikan wajah tepat di tengah bingkai oval.',
        };
      }

      // Cek ekspresi kedipan mata dari Face Blendshapes
      const categories = result?.faceBlendshapes?.[0]?.categories || [];
      const blinkLeft =
        categories.find((c) => c.categoryName === 'eyeBlinkLeft')?.score ?? 0;
      const blinkRight =
        categories.find((c) => c.categoryName === 'eyeBlinkRight')?.score ?? 0;
      const avgBlink = (blinkLeft + blinkRight) / 2;

      if (!livenessVerifiedRef.current) {
        if (avgBlink < 0.38) {
          if (sawClosedEyesRef.current) {
            livenessVerifiedRef.current = true;
          } else {
            sawOpenEyesRef.current = true;
          }
        } else if (avgBlink >= 0.48 && sawOpenEyesRef.current) {
          sawClosedEyesRef.current = true;
        }
      }

      if (!livenessVerifiedRef.current) {
        return {
          positioned: true,
          livenessVerified: false,
          message: sawClosedEyesRef.current
            ? 'Buka kembali mata Anda...'
            : 'Wajah pas! Sekarang KEDIPKAN MATA Anda sekali untuk verifikasi.',
        };
      }

      return {
        positioned: true,
        livenessVerified: true,
        message: 'Liveness terverifikasi! Silakan klik Ambil Foto Verifikasi.',
      };
    },
    [resetLivenessState]
  );

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
    resetLivenessState();
    setFaceStatus({
      positioned: false,
      livenessVerified: false,
      message: 'Arahkan wajah Anda ke dalam bingkai oval...',
    });
  }, [resetLivenessState]);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError('');

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Browser atau koneksi saat ini tidak mendukung akses kamera. Pastikan membuka aplikasi lewat localhost atau HTTPS.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraReady(true);
    } catch (err) {
      if (err?.name === 'NotAllowedError') {
        setCameraError(
          'Izin kamera ditolak browser. Izinkan akses kamera di bilah alamat browser agar reset password dapat diverifikasi.'
        );
      } else if (err?.name === 'NotFoundError') {
        setCameraError(
          'Perangkat kamera/webcam tidak ditemukan. Sambungkan kamera terlebih dahulu.'
        );
      } else {
        setCameraError(
          'Gagal membuka kamera: ' + (err?.message || 'Perangkat sibuk.')
        );
      }
    }
  }, [stopCamera]);

  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, [startCamera, stopCamera]);

  // Loop deteksi setiap 120ms (~8 FPS) agar kedipan mata cepat tetap tertangkap akurat
  useEffect(() => {
    if (!cameraReady || !modelReady || photoPreview) return undefined;

    let cancelled = false;

    const runDetection = () => {
      if (cancelled || !videoRef.current) return;
      const result = evaluateFaceAndLiveness(videoRef.current);
      if (!cancelled && result) {
        setFaceStatus(result);
      }
    };

    runDetection();
    const intervalId = window.setInterval(runDetection, 120);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [cameraReady, modelReady, photoPreview, evaluateFaceAndLiveness]);

  useEffect(() => {
    return () => {
      if (photoPreview) {
        URL.revokeObjectURL(photoPreview);
      }
    };
  }, [photoPreview]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const finalCheck = evaluateFaceAndLiveness(video);
    if (finalCheck) {
      setFaceStatus(finalCheck);
      if (!finalCheck.livenessVerified) {
        setSubmitError(
          finalCheck.message ||
            'Verifikasi liveness belum selesai. Kedipkan mata Anda di depan kamera.'
        );
        return;
      }
    } else if (!faceStatus.livenessVerified) {
      setSubmitError(
        'Verifikasi liveness belum selesai. Kedipkan mata Anda di depan kamera.'
      );
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        if (photoPreview) {
          URL.revokeObjectURL(photoPreview);
        }
        setPhotoBlob(blob);
        setPhotoPreview(URL.createObjectURL(blob));
        setSubmitError('');
        stopCamera();
      },
      'image/jpeg',
      0.85
    );
  };

  const handleRetake = () => {
    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
    }
    setPhotoBlob(null);
    setPhotoPreview('');
    setSubmitError('');
    startCamera();
  };

  const trimmedReason = reason.trim();
  const isReasonValid = trimmedReason.length >= 5;
  const canSubmit = Boolean(photoBlob) && isReasonValid && !submitting;

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!photoBlob) {
      setSubmitError('Ambil foto verifikasi wajah terlebih dahulu.');
      return;
    }

    if (!isReasonValid) {
      setSubmitError('Alasan reset wajib diisi minimal 5 karakter.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');

    try {
      const formData = new FormData();
      formData.append(
        'verification_photo',
        new File([photoBlob], `verify-reset-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        })
      );
      formData.append('reason', trimmedReason);

      const r = await api.post(
        `/users/${target.id}/reset-password`,
        formData,
        {
          headers: { 'Content-Type': undefined },
        }
      );

      stopCamera();
      onSuccess(r.data);
    } catch (err) {
      setSubmitError(messageFromError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const hasRequest = Boolean(target.reset_requested_at);

  const statusColor =
    photoPreview || faceStatus.livenessVerified
      ? '#16a34a'
      : faceStatus.positioned
        ? '#d97706'
        : '#dc2626';

  const statusBadgeText = photoPreview
    ? '1. Foto Wajah Terkunci'
    : faceStatus.livenessVerified
      ? '1. Liveness Terverifikasi'
      : faceStatus.positioned
        ? '1. Kedipkan Mata Sekali'
        : '1. Wajah Belum Terdeteksi';

  return (
    <Modal
      title={
        hasRequest
          ? `Verifikasi Kamera — Setujui Reset (${target.name})`
          : `Verifikasi Kamera — Force Reset (${target.name})`
      }
      onClose={() => {
        stopCamera();
        onClose();
      }}
    >
      <p style={{ fontSize: 13, marginBottom: 10, opacity: 0.85 }}>
        Posisikan wajah di dalam oval, <strong>kedipkan mata sekali</strong>{' '}
        untuk verifikasi liveness, lalu isi alasan reset akun{' '}
        <strong>{target.name}</strong> ({target.email}).
      </p>

      {cameraError && <Alert>{cameraError}</Alert>}

      <div
        style={{
          position: 'relative',
          width: '100%',
          maxHeight: 240,
          aspectRatio: '16 / 10',
          borderRadius: 10,
          overflow: 'hidden',
          background: '#0f172a',
          border: `2px solid ${statusColor}`,
          marginBottom: 8,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {photoPreview ? (
          <img
            src={photoPreview}
            alt="Hasil Verifikasi Kamera"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: 'scaleX(-1)',
              }}
            />

            {cameraReady && (
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  width: '42%',
                  height: '76%',
                  borderRadius: '50%',
                  border: `2.5px dashed ${
                    faceStatus.livenessVerified
                      ? 'rgba(34, 197, 94, 0.95)'
                      : faceStatus.positioned
                        ? 'rgba(245, 158, 11, 0.95)'
                        : 'rgba(248, 113, 113, 0.9)'
                  }`,
                  boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.35)',
                  pointerEvents: 'none',
                  transition: 'border-color 0.2s ease',
                }}
              />
            )}
          </>
        )}

        <span
          style={{
            position: 'absolute',
            top: 10,
            left: 10,
            background: statusColor,
            color: '#fff',
            fontSize: 11,
            fontWeight: 700,
            padding: '3px 9px',
            borderRadius: 999,
          }}
        >
          {statusBadgeText}
        </span>
      </div>

      {!photoPreview && cameraReady && (
        <p
          style={{
            fontSize: 12,
            textAlign: 'center',
            marginBottom: 10,
            fontWeight: 600,
            color: statusColor,
          }}
        >
          {faceStatus.message}
        </p>
      )}

      <div
        style={{
          display: 'flex',
          gap: 8,
          justifyContent: 'center',
          marginBottom: 12,
        }}
      >
        {!photoPreview ? (
          <button
            type="button"
            className="primary"
            disabled={
              !cameraReady || !modelReady || !faceStatus.livenessVerified
            }
            onClick={handleCapture}
            style={{
              opacity:
                cameraReady && modelReady && faceStatus.livenessVerified
                  ? 1
                  : 0.45,
              cursor:
                cameraReady && modelReady && faceStatus.livenessVerified
                  ? 'pointer'
                  : 'not-allowed',
            }}
            title={
              faceStatus.livenessVerified
                ? 'Ambil foto verifikasi wajah'
                : 'Kedipkan mata Anda di dalam oval terlebih dahulu'
            }
          >
            Ambil Foto Verifikasi
          </button>
        ) : (
          <button type="button" onClick={handleRetake} disabled={submitting}>
            Ambil Ulang Foto
          </button>
        )}

        {cameraError && (
          <button type="button" onClick={startCamera}>
            Coba Nyalakan Kamera Lagi
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit}>
        <Field
          label="2. Alasan / Keterangan Reset"
          value={reason}
          onChange={setReason}
          required
        />

        <p
          className="hint"
          style={{
            marginTop: -6,
            marginBottom: 10,
            color: isReasonValid && photoBlob ? '#16a34a' : undefined,
          }}
        >
          {!photoBlob
            ? 'Selesaikan verifikasi liveness & ambil foto wajah, lalu isi alasan minimal 5 karakter.'
            : !isReasonValid
              ? `Wajib diisi minimal 5 karakter (${trimmedReason.length}/5) sebelum tombol aktif.`
              : 'Foto wajah liveness dan alasan lengkap. Siap diproses.'}
        </p>

        {submitError && <Alert>{submitError}</Alert>}

        <div className="form-actions">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            disabled={submitting}
          >
            Batal
          </button>

          <button
            type="submit"
            className="danger-btn"
            disabled={!canSubmit}
            style={{
              opacity: canSubmit ? 1 : 0.45,
              cursor: canSubmit ? 'pointer' : 'not-allowed',
            }}
          >
            {submitting
              ? 'Memproses Reset...'
              : 'Konfirmasi & Reset Password'}
          </button>
        </div>
      </form>
    </Modal>
  );
}