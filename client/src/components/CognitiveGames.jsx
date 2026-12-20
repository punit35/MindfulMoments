import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, Volume2, XCircle } from 'lucide-react';
import { speakText } from '../translations';

export default function CognitiveGames({ game, language, onComplete, onSkip, onCancel }) {
  const startTimeRef = useRef(Date.now());
  const [fatigue, setFatigue] = useState('comfortable');
  const [finishedMetrics, setFinishedMetrics] = useState(null);

  function finishWith(accuracy, score, mistakes, hintsUsed, details = {}) {
    const durationSec = Math.max(10, Math.round((Date.now() - startTimeRef.current) / 1000));
    const avgResponseMs = Math.max(1100, Math.round((durationSec * 1000) / Math.max(4, (details.steps || 5))));
    setFinishedMetrics({
      game_key: game.game_key,
      cognitive_domain: game.cognitive_domain,
      difficulty: game.difficulty,
      score: Math.round(score),
      accuracy: Math.max(20, Math.min(100, Math.round(accuracy))),
      avg_response_ms: avgResponseMs,
      mistakes,
      hints_used: hintsUsed,
      completed: true,
      skipped: false,
      duration_sec: durationSec,
      details
    });
  }

  if (finishedMetrics) {
    return (
      <div className="patient-card" style={{ maxWidth: 620, margin: '0 auto', textAlign: 'center' }}>
        <div style={{ fontSize: 44, marginBottom: 8 }}>🌸</div>
        <h2 style={{ margin: '0 0 8px', fontSize: 28 }}>Wonderful Job!</h2>
        <p style={{ fontSize: 16, color: '#4c4b47', marginBottom: 20 }}>
          You finished <strong>{game.game_title}</strong> and earned <strong>+2 Water Drops</strong> for your Virtual Garden!
        </p>

        <div style={{ marginBottom: 22 }}>
          <div style={{ fontWeight: 600, marginBottom: 10 }}>How are you feeling after this activity?</div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
            {[
              { id: 'fresh', label: '😊 Fresh & Energized' },
              { id: 'comfortable', label: '🙂 Comfortable' },
              { id: 'tired', label: '😌 A Bit Tired' }
            ].map((f) => (
              <button
                key={f.id}
                className={`btn ${fatigue === f.id ? 'btn-sage' : 'btn-light'}`}
                onClick={() => setFatigue(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <button
          className="btn btn-dark"
          style={{ padding: '14px 30px', fontSize: 16 }}
          onClick={() => onComplete({ ...finishedMetrics, fatigue_level: fatigue })}
        >
          Save & Return Home
        </button>
      </div>
    );
  }

  return (
    <div className="patient-card" style={{ maxWidth: 740, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <span className="pill pill-sage">{game.difficulty.toUpperCase()} · {game.duration_min} MINS</span>
          <h2 style={{ margin: '6px 0 0', fontSize: 26 }}>{game.game_title}</h2>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn btn-light btn-sm"
            onClick={() => speakText(`${game.game_title}. ${game.custom_notes || 'Take your time and enjoy this calm activity.'}`, language)}
          >
            <Volume2 size={15} /> Voice Guide
          </button>
          <button
            className="btn btn-light btn-sm"
            onClick={() =>
              onSkip({
                game_key: game.game_key,
                cognitive_domain: game.cognitive_domain,
                difficulty: game.difficulty,
                score: 0,
                accuracy: 0,
                avg_response_ms: 0,
                mistakes: 0,
                hints_used: 0,
                completed: false,
                skipped: true,
                duration_sec: Math.round((Date.now() - startTimeRef.current) / 1000),
                fatigue_level: 'tired'
              })
            }
          >
            <XCircle size={15} /> Rest & Skip
          </button>
          <button className="btn btn-light btn-sm" onClick={onCancel}>Back</button>
        </div>
      </div>

      {game.game_key === 'memory_match' && <MemoryMatchGame onFinish={finishWith} />}
      {game.game_key === 'focus_finder' && <FocusFinderGame onFinish={finishWith} />}
      {game.game_key === 'pattern_recognition' && <PatternRecognitionGame onFinish={finishWith} />}
      {game.game_key === 'picture_recognition' && <PictureRecognitionGame onFinish={finishWith} />}
      {game.game_key === 'word_match' && <WordMatchGame onFinish={finishWith} />}
      {game.game_key === 'recall_challenge' && <RecallChallengeGame onFinish={finishWith} />}
    </div>
  );
}

/* 1. MEMORY MATCH */
function MemoryMatchGame({ onFinish }) {
  const symbols = ['🌺', '☕', '🌿', '☀️'];
  const [cards] = useState(() =>
    [...symbols, ...symbols]
      .map((sym, i) => ({ id: i, sym, sort: Math.random() }))
      .sort((a, b) => a.sort - b.sort)
  );
  const [flipped, setFlipped] = useState([]);
  const [matched, setMatched] = useState([]);
  const [mistakes, setMistakes] = useState(0);
  const [hints, setHints] = useState(0);
  const [hintSym, setHintSym] = useState(null);

  function handleFlip(idx) {
    if (flipped.length === 2 || flipped.includes(idx) || matched.includes(cards[idx].sym)) return;
    const next = [...flipped, idx];
    setFlipped(next);
    if (next.length === 2) {
      const [a, b] = next;
      if (cards[a].sym === cards[b].sym) {
        const nextMatched = [...matched, cards[a].sym];
        setMatched(nextMatched);
        setFlipped([]);
        if (nextMatched.length === symbols.length) {
          const acc = Math.max(50, 100 - mistakes * 8 - hints * 5);
          setTimeout(() => onFinish(acc, acc, mistakes, hints, { steps: symbols.length + mistakes }), 350);
        }
      } else {
        setMistakes((m) => m + 1);
        setTimeout(() => setFlipped([]), 700);
      }
    }
  }

  function giveHint() {
    const remaining = symbols.find((s) => !matched.includes(s));
    if (remaining) {
      setHints((h) => h + 1);
      setHintSym(remaining);
      setTimeout(() => setHintSym(null), 1400);
    }
  }

  return (
    <div>
      <p style={{ fontSize: 16, color: '#4e4d49', marginBottom: 14 }}>
        Tap two cards to find matching pairs. Matched: <strong>{matched.length} / {symbols.length}</strong>
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, maxWidth: 480, margin: '0 auto 18px' }}>
        {cards.map((c, idx) => {
          const isOpen = flipped.includes(idx) || matched.includes(c.sym) || hintSym === c.sym;
          return (
            <button
              key={c.id}
              onClick={() => handleFlip(idx)}
              style={{
                height: 92,
                fontSize: 36,
                borderRadius: 12,
                border: '2px solid #dcd6ca',
                background: matched.includes(c.sym) ? '#e3f1ea' : isOpen ? '#fff' : '#1a1b1f',
                color: isOpen ? '#111' : '#fff',
                cursor: 'pointer'
              }}
            >
              {isOpen ? c.sym : '?'}
            </button>
          );
        })}
      </div>
      <button className="btn btn-light btn-sm" onClick={giveHint}><HelpCircle size={14} /> Show Gentle Hint</button>
    </div>
  );
}

/* 2. FOCUS FINDER */
function FocusFinderGame({ onFinish }) {
  const target = '🌿';
  const items = ['🌿', '☀️', '🪨', '🌿', '🌸', '☕', '🌿', '🐦', '🌿', '📖', '🌸', '🌿'];
  const totalTargets = items.filter((x) => x === target).length;
  const [found, setFound] = useState([]);
  const [mistakes, setMistakes] = useState(0);

  function tapItem(idx) {
    if (found.includes(idx)) return;
    if (items[idx] === target) {
      const next = [...found, idx];
      setFound(next);
      if (next.length === totalTargets) {
        const acc = Math.max(55, 100 - mistakes * 10);
        setTimeout(() => onFinish(acc, acc, mistakes, 0, { steps: totalTargets }), 300);
      }
    } else {
      setMistakes((m) => m + 1);
    }
  }

  return (
    <div>
      <p style={{ fontSize: 17, marginBottom: 16 }}>
        Tap all the <strong>Green Leaves ({target})</strong> below. Found: <strong>{found.length} / {totalTargets}</strong>
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, maxWidth: 480, margin: '0 auto' }}>
        {items.map((sym, idx) => (
          <button
            key={idx}
            onClick={() => tapItem(idx)}
            style={{
              height: 82,
              fontSize: 34,
              borderRadius: 12,
              border: '2px solid',
              borderColor: found.includes(idx) ? '#2d6a4f' : '#dcd6ca',
              background: found.includes(idx) ? '#e3f1ea' : '#fff',
              cursor: 'pointer'
            }}
          >
            {sym}
          </button>
        ))}
      </div>
    </div>
  );
}

/* 3. PATTERN RECOGNITION */
function PatternRecognitionGame({ onFinish }) {
  const puzzles = [
    { seq: ['🔵', '🟡', '🔵', '🟡'], answer: '🔵', options: ['🔵', '🟢', '🔺'] },
    { seq: ['🌸', '🌿', '🌸', '🌿'], answer: '🌸', options: ['☀️', '🌸', '🍂'] },
    { seq: ['⭐', '⭐', '🌙', '⭐', '⭐'], answer: '🌙', options: ['⭐', '🌙', '☀️'] }
  ];
  const [step, setStep] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [feedback, setFeedback] = useState('');

  const curr = puzzles[step];
  function pick(opt) {
    if (opt === curr.answer) {
      setFeedback('Lovely!');
      setTimeout(() => {
        setFeedback('');
        if (step + 1 >= puzzles.length) {
          const acc = Math.max(60, 100 - mistakes * 12);
          onFinish(acc, acc, mistakes, 0, { steps: puzzles.length });
        } else {
          setStep(step + 1);
        }
      }, 450);
    } else {
      setMistakes((m) => m + 1);
      setFeedback('Try another gentle choice.');
    }
  }

  return (
    <div style={{ textAlign: 'center' }}>
      <p style={{ fontSize: 16, color: '#4e4d49' }}>Puzzle {step + 1} of {puzzles.length}: What comes next?</p>
      <div style={{ fontSize: 40, letterSpacing: 10, margin: '22px 0' }}>
        {curr.seq.join(' ')} <span style={{ borderBottom: '3px solid #111', padding: '0 10px' }}>?</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 14 }}>
        {curr.options.map((o) => (
          <button key={o} onClick={() => pick(o)} className="btn btn-light" style={{ fontSize: 32, padding: '14px 26px' }}>
            {o}
          </button>
        ))}
      </div>
      {feedback && <p style={{ marginTop: 14, fontWeight: 600, color: '#2d6a4f' }}>{feedback}</p>}
    </div>
  );
}

/* 4. PICTURE RECOGNITION */
function PictureRecognitionGame({ onFinish }) {
  const rounds = [
    { emoji: '☕', prompt: 'What warm morning drink is this?', answer: 'Coffee / Tea Cup', options: ['Coffee / Tea Cup', 'Wall Clock', 'Umbrella'] },
    { emoji: '🌺', prompt: 'What nature item is this?', answer: 'Hibiscus Flower', options: ['Bicycle', 'Hibiscus Flower', 'Newspaper'] },
    { emoji: '🕰️', prompt: 'What helps us tell the time?', answer: 'Clock', options: ['Clock', 'Teapot', 'Garden Gate'] }
  ];
  const [step, setStep] = useState(0);
  const [mistakes, setMistakes] = useState(0);

  const curr = rounds[step];
  function choose(opt) {
    if (opt === curr.answer) {
      if (step + 1 >= rounds.length) {
        const acc = Math.max(60, 100 - mistakes * 12);
        onFinish(acc, acc, mistakes, 0, { steps: rounds.length });
      } else {
        setStep(step + 1);
      }
    } else {
      setMistakes((m) => m + 1);
    }
  }

  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 74, margin: '10px 0' }}>{curr.emoji}</div>
      <p style={{ fontSize: 18, fontWeight: 600, marginBottom: 18 }}>{curr.prompt}</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 360, margin: '0 auto' }}>
        {curr.options.map((opt) => (
          <button key={opt} className="btn btn-light" style={{ padding: '14px 18px', fontSize: 16 }} onClick={() => choose(opt)}>
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}

/* 5. WORD MATCH */
function WordMatchGame({ onFinish }) {
  const pairs = [
    { word: 'Jasmine', clue: 'Fragrant white garden flower' },
    { word: 'Morning', clue: 'When the sun rises' },
    { word: 'Melody', clue: 'A gentle song you enjoy' }
  ];
  const [step, setStep] = useState(0);
  const [mistakes, setMistakes] = useState(0);

  const curr = pairs[step];
  const options = pairs.map((p) => p.word);

  function choose(w) {
    if (w === curr.word) {
      if (step + 1 >= pairs.length) {
        const acc = Math.max(60, 100 - mistakes * 12);
        onFinish(acc, acc, mistakes, 0, { steps: pairs.length });
      } else {
        setStep(step + 1);
      }
    } else {
      setMistakes((m) => m + 1);
    }
  }

  return (
    <div style={{ textAlign: 'center' }}>
      <p style={{ fontSize: 15, color: '#4e4d49' }}>Word {step + 1} of {pairs.length}</p>
      <div style={{ background: '#f7f5f0', padding: 20, borderRadius: 12, fontSize: 20, fontWeight: 600, marginBottom: 18 }}>
        "{curr.clue}"
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
        {options.map((w) => (
          <button key={w} className="btn btn-dark" style={{ padding: '14px 24px', fontSize: 16 }} onClick={() => choose(w)}>
            {w}
          </button>
        ))}
      </div>
    </div>
  );
}

/* 6. RECALL CHALLENGE */
function RecallChallengeGame({ onFinish }) {
  const targets = ['🌻 Sunflower', '🫖 Teapot', '📖 Book'];
  const allChoices = ['🌻 Sunflower', '🫖 Teapot', '📖 Book', '🚲 Bicycle', '🕰️ Clock', '🕯️ Lamp'];
  const [phase, setPhase] = useState('memorize'); // memorize | recall
  const [picked, setPicked] = useState([]);
  const [mistakes, setMistakes] = useState(0);

  useEffect(() => {
    if (phase === 'memorize') {
      const t = setTimeout(() => setPhase('recall'), 4500);
      return () => clearTimeout(t);
    }
  }, [phase]);

  function togglePick(item) {
    if (picked.includes(item)) return;
    if (targets.includes(item)) {
      const next = [...picked, item];
      setPicked(next);
      if (next.length === targets.length) {
        const acc = Math.max(55, 100 - mistakes * 12);
        setTimeout(() => onFinish(acc, acc, mistakes, 0, { steps: targets.length }), 350);
      }
    } else {
      setMistakes((m) => m + 1);
    }
  }

  return (
    <div style={{ textAlign: 'center' }}>
      {phase === 'memorize' ? (
        <>
          <p style={{ fontSize: 17, marginBottom: 16 }}>Remember these 3 calm items:</p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 18 }}>
            {targets.map((t) => (
              <div key={t} className="card" style={{ fontSize: 22, fontWeight: 700 }}>{t}</div>
            ))}
          </div>
          <button className="btn btn-dark" onClick={() => setPhase('recall')}>I'm Ready</button>
        </>
      ) : (
        <>
          <p style={{ fontSize: 17, marginBottom: 16 }}>
            Tap the 3 items you saw earlier ({picked.length} / {targets.length}):
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
            {allChoices.map((c) => (
              <button
                key={c}
                className={`btn ${picked.includes(c) ? 'btn-sage' : 'btn-light'}`}
                style={{ padding: '16px', fontSize: 17 }}
                onClick={() => togglePick(c)}
              >
                {c}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
