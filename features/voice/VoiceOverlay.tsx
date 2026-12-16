"use client";

import React, { useEffect, useRef } from 'react';
import { useSpeechToText } from './useSpeechToText';

interface VoiceOverlayProps {
  show: boolean;
  onClose: () => void;
  onTranscript: (text: string) => void;
}

export const VoiceOverlay: React.FC<VoiceOverlayProps> = ({
  show,
  onClose,
  onTranscript,
}) => {
  const onCloseRef = useRef(onClose);
  const onTranscriptRef = useRef(onTranscript);
  onCloseRef.current = onClose;
  onTranscriptRef.current = onTranscript;

  const {
    status,
    transcript,
    error,
    engine,
    modelProgress,
    start,
    stop,
    cancel,
  } = useSpeechToText({
    onResult: (text) => {
      onTranscriptRef.current(text);
      onCloseRef.current();
    },
  });

  // Auto-start when opened, clean up when closed
  useEffect(() => {
    if (show) {
      void start();
    } else {
      cancel();
    }
  }, [show, start, cancel]);

  // Escape key closes cleanly
  useEffect(() => {
    if (!show) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancel();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [show, cancel]);

  const handleStopClick = () => {
    if (status === 'listening') {
      // Stop and keep what was heard (native flushes via onend; local transcribes recorded audio)
      stop();
      return;
    }
    cancel();
    onClose();
  };

  const handleCloseClick = () => {
    cancel();
    onClose();
  };

  const isListening = status === 'listening';
  const isLoadingModel = status === 'loading-model';
  const isTranscribing = status === 'transcribing';
  const isError = status === 'error';

  const titleText = isLoadingModel
    ? 'PRÉPARATION'
    : isTranscribing
      ? 'TRANSCRIPTION…'
      : isError
        ? 'DICTÉE VOCALE'
        : 'VMIND ÉCOUTE';

  return (
    <div
      className={`voice-overlay ${show ? 'show' : ''}`}
      id="voiceOverlay"
      data-stt-status={status}
      data-stt-engine={engine}
      role="dialog"
      aria-modal="true"
      aria-label="Dictée vocale"
    >
      <div className="voice-modal" style={{ maxWidth: '460px' }}>
        <div
          className="voice-ring"
          style={
            isError
              ? { borderColor: 'rgba(255, 71, 87, 0.7)', background: 'rgba(255, 71, 87, 0.08)' }
              : !isListening
                ? { opacity: 0.9 }
                : undefined
          }
        >
          🎙
        </div>

        <div
          className="voice-title"
          style={isError ? { color: '#FF6B7A' } : undefined}
        >
          {titleText}
        </div>

        {isLoadingModel && (
          <div className="voice-sub" style={{ marginBottom: '20px' }}>
            <div>Préparation de la reconnaissance vocale… {modelProgress} %</div>
            <div
              style={{
                marginTop: '12px',
                height: '5px',
                width: '100%',
                borderRadius: '999px',
                background: 'rgba(255, 255, 255, 0.1)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${modelProgress}%`,
                  background: 'var(--cyan)',
                  transition: 'width 0.2s ease',
                }}
              />
            </div>
          </div>
        )}

        {isTranscribing && (
          <div className="voice-sub">
            Transcription de votre message en cours…
          </div>
        )}

        {isListening && (
          <div className="voice-sub">
            {transcript ? (
              <div
                style={{
                  color: '#F0F4F8',
                  fontSize: '14px',
                  lineHeight: 1.5,
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: 'rgba(0, 229, 200, 0.06)',
                  border: '1px solid rgba(0, 229, 200, 0.2)',
                  marginTop: '6px',
                  wordBreak: 'break-word',
                }}
              >
                {transcript}
              </div>
            ) : (
              <>
                Parlez en français<br />
                Le texte apparaîtra dans le champ de saisie sans envoi automatique
              </>
            )}
          </div>
        )}

        {isError && (
          <div
            className="voice-sub"
            style={{ color: '#FDA4AF', fontSize: '13px', lineHeight: 1.5 }}
          >
            {error || 'Reconnaissance vocale indisponible.'}
          </div>
        )}

        {status === 'idle' && (
          <div className="voice-sub">
            Parlez en français<br />
            Le texte apparaîtra dans le champ de saisie sans envoi automatique
          </div>
        )}

        {engine === 'local' && (
          <div
            className="voice-sub"
            style={{
              fontSize: '12px',
              opacity: 0.72,
              marginTop: '-12px',
              marginBottom: '18px',
            }}
          >
            Pour une meilleure reconnaissance, utilisez Chrome ou Edge.
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
          {isError ? (
            <>
              <button
                type="button"
                className="voice-close"
                style={{ borderColor: 'var(--cyan)', color: 'var(--cyan)' }}
                onClick={() => void start()}
              >
                Réessayer
              </button>
              <button type="button" className="voice-close" onClick={handleCloseClick}>
                ✕ Fermer
              </button>
            </>
          ) : (
            <button type="button" className="voice-close" onClick={handleStopClick}>
              {isLoadingModel || isTranscribing ? '✕ Annuler' : '✕ Arrêter'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
