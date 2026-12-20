"use client";
import { useEffect, useRef, useState } from "react";
import { Check, ScanLine, RotateCcw, Volume2, VolumeX } from "lucide-react";
import QRCode from "qrcode";

export function LandingVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const label = muted ? "Activer le son" : "Couper le son";
  const SoundIcon = muted ? VolumeX : Volume2;

  function toggleSound() {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    // Some browsers require a tap even for muted autoplay.
    if (video.paused) {
      video.play().catch(() => {
        video.muted = true;
      });
    }
  }

  return (
    <div className="landingVideoPlayer">
      <video
        ref={videoRef}
        className="landingVideo"
        aria-label="Cowork Pilot en une minute, en darija"
        autoPlay
        muted={muted}
        loop
        playsInline
        onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
        poster="/pilot-poster.jpg"
        src="/pilot-demo.mp4"
      >
        <track
          kind="subtitles"
          src="/pilot.vtt"
          srcLang="ar-MA"
          label="الدارجة المغربية"
        />
      </video>
      <button
        type="button"
        className="landingVideoSound"
        aria-label={label}
        title={label}
        onClick={toggleSound}
      >
        <SoundIcon size={19} aria-hidden="true" />
      </button>
    </div>
  );
}

export function ScanDemo() {
  const [step, setStep] = useState(0);
  const [qr, setQr] = useState("");
  useEffect(() => {
    QRCode.toDataURL("cowork-pilot-exemple-sara", {
      width: 220,
      margin: 2,
    }).then(setQr);
  }, []);
  const statuses = [
    "10 jours disponibles",
    "Accès autorisé",
    "Entrée confirmée",
    "Déjà pointée aujourd’hui",
  ];
  const buttons = [
    "Simuler le scan",
    "Confirmer l’entrée",
    "Scanner à nouveau",
    "Recommencer",
  ];
  return (
    <div className="ticketDemo" data-step={step}>
      <div className="memberPass">
        <strong>Atlas Cowork</strong>
        <span>Casablanca</span>
        <div className="holder">
          Sara El Mansouri<small>Carnet de 10 jours</small>
        </div>
        {qr && <img src={qr} alt="QR de démonstration" />}
        {step === 1 && <i className="scanBeam" aria-hidden="true" />}
      </div>
      <div className="scanTray">
        <div role="status" aria-atomic="true">
          <small>{step >= 2 ? "9 jours restants" : "Démo interactive"}</small>
          {statuses[step]}
        </div>
        <button onClick={() => setStep((step + 1) % buttons.length)}>
          {step === 3 ? (
            <RotateCcw size={18} />
          ) : step === 1 ? (
            <Check size={18} />
          ) : (
            <ScanLine size={18} />
          )}
          {buttons[step]}
        </button>
      </div>
    </div>
  );
}
