import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Gift,
  Heart,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Hand,
  Smartphone,
} from 'lucide-react';
import { FINALE_LETTER, GIFTS } from '../data/gifts';
import { useGiftStore } from '../store/useGiftStore';
import { holidayAudio } from '../utils/audio';

export function HUD() {
  const musicEnabled = useGiftStore((s) => s.musicEnabled);
  const toggleMusic = useGiftStore((s) => s.toggleMusic);
  const openedIds = useGiftStore((s) => s.openedIds);
  const guesses = useGiftStore((s) => s.guesses);
  const selectedGiftId = useGiftStore((s) => s.selectedGiftId);
  const stage = useGiftStore((s) => s.stage);
  const shakeProgress = useGiftStore((s) => s.shakeProgress);
  const ribbonUntied = useGiftStore((s) => s.ribbonUntied);
  const tearRatio = useGiftStore((s) => s.tearRatio);
  const lidOpened = useGiftStore((s) => s.lidOpened);
  const showFinale = useGiftStore((s) => s.showFinale);
  const hasSeenIntro = useGiftStore((s) => s.hasSeenIntro);

  const selectGift = useGiftStore((s) => s.selectGift);
  const backToTree = useGiftStore((s) => s.backToTree);
  const setStage = useGiftStore((s) => s.setStage);
  const addShakeEnergy = useGiftStore((s) => s.addShakeEnergy);
  const submitGuess = useGiftStore((s) => s.submitGuess);
  const untieRibbon = useGiftStore((s) => s.untieRibbon);
  const clearPaper = useGiftStore((s) => s.clearPaper);
  const openLid = useGiftStore((s) => s.openLid);
  const openFinale = useGiftStore((s) => s.openFinale);
  const closeFinale = useGiftStore((s) => s.closeFinale);
  const dismissIntro = useGiftStore((s) => s.dismissIntro);
  const resetProgress = useGiftStore((s) => s.resetProgress);

  const [motionAvailable, setMotionAvailable] = useState(false);

  const activeGift = GIFTS.find((g) => g.id === selectedGiftId) ?? null;
  const allOpened = openedIds.length === GIFTS.length;

  useEffect(() => {
    if (musicEnabled) holidayAudio.startMusic();
    else holidayAudio.stopMusic();
    return () => holidayAudio.stopMusic();
  }, [musicEnabled]);

  // Real phone accelerometer shaking works alongside direct 3D grab-and-shake!
  useEffect(() => {
    if (stage !== 'shake' || !activeGift) return;
    let lastShake = 0;

    const handleMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const mag = Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);
      if (mag > 16.0) {
        const now = Date.now();
        if (now - lastShake > 320) {
          lastShake = now;
          holidayAudio.playShakeSound(activeGift.shakeSound);
          const next = addShakeEnergy(0.26);
          if (next >= 1.0) {
            window.setTimeout(() => setStage('guess'), 950);
          }
        }
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => window.removeEventListener('devicemotion', handleMotion);
  }, [stage, activeGift, addShakeEnergy, setStage]);

  const handleStartShake = () => {
    holidayAudio.unlock();
    const DME = DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof DME !== 'undefined' && typeof DME.requestPermission === 'function') {
      DME.requestPermission()
        .then((res) => setMotionAvailable(res === 'granted'))
        .catch(() => {});
    } else if (typeof window !== 'undefined' && 'DeviceMotionEvent' in window) {
      setMotionAvailable(true);
    }
    setStage('shake');
  };

  const handleAssistUntie = () => {
    if (ribbonUntied) return;
    holidayAudio.playRibbonUntie();
    untieRibbon();
    window.setTimeout(() => setStage('unwrap_paper'), 660);
  };

  const handleAssistTear = () => {
    holidayAudio.playPaperTear(1.3);
    clearPaper();
    window.setTimeout(() => setStage('open_lid'), 550);
  };

  const handleAssistOpenLid = () => {
    if (lidOpened) return;
    holidayAudio.playBoxOpen();
    openLid();
    window.setTimeout(() => {
      holidayAudio.playMagicReveal();
      setStage('reveal');
    }, 950);
  };

  const handleBackToTree = () => {
    backToTree();
    if (allOpened) {
      window.setTimeout(() => openFinale(), 380);
    }
  };

  const guessedIdx = activeGift ? guesses[activeGift.id] : undefined;
  const guessedRight =
    activeGift && guessedIdx !== undefined && guessedIdx === activeGift.correctOptionIndex;

  return (
    <div className="hud-layer">
      <header className="hud-topbar">
        {selectedGiftId ? (
          <button className="pill-btn" onClick={handleBackToTree} aria-label="Volver al árbol">
            <ArrowLeft size={16} />
            <span>Bosque</span>
          </button>
        ) : (
          <div className="brand-badge">
            <Sparkles size={14} className="gold-icon" />
            <span>Bosque Encantado</span>
          </div>
        )}

        <div className="top-right-actions">
          <span className="progress-pill">
            {openedIds.length}/{GIFTS.length}
          </span>
          <button
            className="icon-btn"
            onClick={() => {
              holidayAudio.unlock();
              toggleMusic();
            }}
            aria-label={musicEnabled ? 'Silenciar música' : 'Activar música'}
          >
            {musicEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
        </div>
      </header>

      {!selectedGiftId && !hasSeenIntro && (
        <div className="intro-banner" onClick={dismissIntro}>
          <p className="intro-title">¡Feliz Navidad, mi amor! ✨</p>
          <p className="intro-sub">
            Explora el bosque: toca los regalos, el árbol, el farol, la nieve o el cielo.
          </p>
        </div>
      )}

      {!selectedGiftId && !showFinale && (
        <footer className="hud-bottom-dock">
          {allOpened && (
            <button className="finale-cta" onClick={openFinale}>
              <Heart size={16} />
              <span>Leer tu carta de Navidad</span>
            </button>
          )}
          <div className="gift-carousel">
            {GIFTS.map((gift) => {
              const isOpen = openedIds.includes(gift.id);
              const isMom = gift.from === 'mom';
              return (
                <button
                  key={gift.id}
                  className={`gift-chip ${isOpen ? 'opened' : ''} ${isMom ? 'mom' : ''}`}
                  onClick={() => {
                    dismissIntro();
                    holidayAudio.unlock();
                    holidayAudio.playSelectChime();
                    selectGift(gift.id);
                  }}
                >
                  <div className="chip-icon">
                    {isOpen ? <Check size={14} /> : <Gift size={14} />}
                  </div>
                  <div className="chip-text">
                    <span className="chip-num">#{gift.order}</span>
                    <span className="chip-from">{isMom ? 'Mamá' : 'Mío'}</span>
                  </div>
                </button>
              );
            })}
          </div>
          {openedIds.length > 0 && (
            <button className="reset-link" onClick={resetProgress}>
              <RotateCcw size={11} />
              <span>Reiniciar regalos</span>
            </button>
          )}
        </footer>
      )}

      {/* STAGE 1: INSPECT TAG */}
      {activeGift && stage === 'inspect' && (
        <section className="stage-sheet bottom">
          <div className={`sender-tag ${activeGift.from === 'mom' ? 'mom' : ''}`}>
            {activeGift.from === 'mom' ? '💛 Regalo de mi mamá' : '❤️ Regalo de tu novio'}
          </div>
          <h2 className="sheet-title">Regalo N.° {activeGift.order}</h2>
          <p className="sheet-copy">
            <strong>{activeGift.toLabel}</strong> · {activeGift.fromLabel}
            <br />
            <span className="muted">{activeGift.tagSubtitle}</span>
          </p>
          <p className="gesture-hint">
            <Hand size={14} /> Arrastra para girarlo y leer su etiqueta 3D
          </p>
          <button className="primary-btn" onClick={handleStartShake}>
            <Smartphone size={16} />
            <span>Agarrar y sacudir</span>
          </button>
        </section>
      )}

      {/* STAGE 2: DIRECT GRAB & SHAKE (NO BUTTON!) */}
      {activeGift && stage === 'shake' && (
        <section className="stage-sheet bottom compact-sheet">
          <div className="sender-tag">Paso 1 de 3 · Agita la caja</div>
          <h2 className="sheet-title">
            {shakeProgress >= 1 ? '¡Ya escuchaste la pista!' : '¡Toma el regalo y sacúdelo!'}
          </h2>
          <p className="gesture-hint">
            <Hand size={14} />{' '}
            {motionAvailable
              ? 'Agita la caja en pantalla de lado a lado o agita tu celular'
              : 'Agarra la caja con el dedo y agítala rápido de lado a lado'}
          </p>

          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${Math.round(shakeProgress * 100)}%` }} />
          </div>

          {shakeProgress > 0.18 && (
            <p className="hint-quote">“{activeGift.shakeHint}”</p>
          )}
        </section>
      )}

      {/* STAGE 3: GUESS */}
      {activeGift && stage === 'guess' && (
        <section className="stage-sheet bottom">
          <div className="sender-tag">Paso 2 de 3 · Predicción</div>
          <h2 className="sheet-title">¿Qué crees que sea?</h2>
          <p className="hint-quote compact">Pista: “{activeGift.shakeHint}”</p>
          <div className="options-stack">
            {activeGift.guessOptions.map((opt, idx) => (
              <button
                key={idx}
                className="option-btn"
                onClick={() => {
                  holidayAudio.playSelectChime();
                  submitGuess(activeGift.id, idx);
                }}
              >
                <span className="opt-letter">{String.fromCharCode(65 + idx)}</span>
                <span>{opt}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* STAGE 4: UNTIE RIBBON */}
      {activeGift && stage === 'unwrap_ribbon' && (
        <section className="stage-sheet bottom compact-sheet">
          <div className="sender-tag">Paso 3 de 3 · Desata el moño</div>
          <h2 className="sheet-title">Desliza para desatar la cinta</h2>
          <p className="gesture-hint">
            <Hand size={14} /> Desliza sobre el moño dorado
          </p>
          <button className="ghost-btn" onClick={handleAssistUntie}>
            Desatar ahora
          </button>
        </section>
      )}

      {/* STAGE 5: ORGANIC REAL PAPER TEARING */}
      {activeGift && stage === 'unwrap_paper' && (
        <section className="stage-sheet bottom compact-sheet">
          <div className="sender-tag">Rasga el papel en 3D</div>
          <h2 className="sheet-title">¡Rasga el envoltorio!</h2>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${Math.round(tearRatio * 100)}%` }} />
          </div>
          <p className="gesture-hint">
            <Hand size={14} /> Frota y rasga con el dedo sobre la caja ({Math.round(tearRatio * 100)}%)
          </p>
          <button className="ghost-btn" onClick={handleAssistTear}>
            Terminar de rasgar
          </button>
        </section>
      )}

      {/* STAGE 6: OPEN LID */}
      {activeGift && stage === 'open_lid' && (
        <section className="stage-sheet bottom compact-sheet">
          <div className="sender-tag">¡Ya casi!</div>
          <h2 className="sheet-title">Desliza hacia arriba para abrir</h2>
          <p className="gesture-hint">
            <Hand size={14} /> Levanta la tapa y mira tu regalo en 3D
          </p>
          <button className="primary-btn" onClick={handleAssistOpenLid}>
            <Gift size={16} />
            <span>Abrir caja</span>
          </button>
        </section>
      )}

      {/* STAGE 7: REVEAL (real 3D item floating above + real Temu photo card below!) */}
      {activeGift && stage === 'reveal' && (
        <section className="reveal-card compact-reveal">
          <div className="reveal-row">
            <img src={activeGift.image} alt={activeGift.title} className="reveal-thumb" />
            <div className="reveal-info">
              <span className={`sender-tag ${activeGift.from === 'mom' ? 'mom' : ''}`}>
                {activeGift.fromLabel}
              </span>
              {guessedIdx !== undefined && (
                <div className={`guess-result ${guessedRight ? 'right' : 'miss'}`}>
                  {guessedRight ? '✨ ¡Adivinaste!' : '🤭 ¡Era sorpresa!'}
                </div>
              )}
              <h2 className="reveal-title">{activeGift.title}</h2>
            </div>
          </div>
          <p className="reveal-msg">{activeGift.revealMessage}</p>
          <button className="primary-btn" onClick={handleBackToTree}>
            <Sparkles size={16} />
            <span>{allOpened ? 'Ver carta final' : 'Volver al bosque'}</span>
          </button>
        </section>
      )}

      {/* FINALE LETTER */}
      {showFinale && (
        <div className="finale-overlay">
          <div className="finale-card">
            <div className="finale-spark">
              <Heart size={24} fill="currentColor" />
            </div>
            <h2 className="finale-title">{FINALE_LETTER.heading}</h2>
            <p className="finale-sub">{FINALE_LETTER.subheading}</p>
            <p className="finale-body">{FINALE_LETTER.body}</p>
            <p className="finale-sign">{FINALE_LETTER.signature}</p>
            <p className="finale-mom">{FINALE_LETTER.momNote}</p>
            <button className="primary-btn" onClick={closeFinale}>
              Seguir disfrutando el bosque ✨
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
