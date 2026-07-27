import { useEffect, useRef, useState } from 'react';
import { CATEGORY_ORDER, DIFFICULTIES, LEADERBOARD, QUOTES } from './data/quotes';

const ROUND_SIZE = 10;
const ROUND_SECONDS = 12;
const FEEDBACK_DELAY_MS = 1200;
const BEST_SCORE_KEY = 'quote-it-best-score';

function shuffle(items) {
  const next = [...items];

  for (let index = next.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [next[index], next[swapIndex]] = [next[swapIndex], next[index]];
  }

  return next;
}

function categoryMatches(quote, category) {
  if (category === 'All Movies') {
    return true;
  }

  if (quote.category === category) {
    return true;
  }

  return quote.yearGroup === category;
}

function buildRound(category, difficulty) {
  const scopedQuotes = QUOTES.filter((quote) => {
    if (!categoryMatches(quote, category)) {
      return false;
    }

    return difficulty === 'All' ? true : quote.difficulty === difficulty;
  });

  const fallbackQuotes = QUOTES.filter((quote) => categoryMatches(quote, category));
  const source = scopedQuotes.length >= ROUND_SIZE ? scopedQuotes : fallbackQuotes.length >= ROUND_SIZE ? fallbackQuotes : QUOTES;
  const selection = shuffle(source).slice(0, Math.min(ROUND_SIZE, source.length));

  return selection.map((quote) => {
    const distractorPool = shuffle(
      QUOTES.filter((candidate) => candidate.movie !== quote.movie).map((candidate) => candidate.movie)
    );

    const choices = shuffle([quote.movie, ...distractorPool.slice(0, 3)]);

    return {
      ...quote,
      choices
    };
  });
}

function scoreAnswer(streak, secondsLeft, difficulty, isCorrect) {
  if (!isCorrect) {
    return 0;
  }

  const difficultyBonus = {
    Easy: 110,
    Medium: 160,
    Hard: 220
  };

  return difficultyBonus[difficulty] + secondsLeft * 12 + Math.min(streak, 5) * 35;
}

function formatTimer(seconds) {
  return `${seconds}s`;
}

function readBestScore() {
  const rawValue = window.localStorage.getItem(BEST_SCORE_KEY);
  const parsedValue = Number(rawValue);

  return Number.isFinite(parsedValue) ? parsedValue : 0;
}

export default function App() {
  const advanceTimeoutRef = useRef(null);
  const answerLockRef = useRef(false);
  const [activeCategory, setActiveCategory] = useState('All Movies');
  const [activeDifficulty, setActiveDifficulty] = useState('All');
  const [roundQuestions, setRoundQuestions] = useState(() => buildRound('All Movies', 'All'));
  const [questionIndex, setQuestionIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(ROUND_SECONDS);
  const [selectedChoice, setSelectedChoice] = useState(null);
  const [status, setStatus] = useState('playing');
  const [bestScore, setBestScore] = useState(() => readBestScore());
  const [recentResults, setRecentResults] = useState([]);
  const [isSoundOn, setIsSoundOn] = useState(true);

  const currentQuestion = roundQuestions[questionIndex];

  useEffect(() => {
    if (status !== 'playing') {
      return undefined;
    }

    if (secondsLeft === 0) {
      handleLockedAnswer(null);
      return undefined;
    }

    const timerId = window.setTimeout(() => {
      setSecondsLeft((currentValue) => Math.max(currentValue - 1, 0));
    }, 1000);

    return () => window.clearTimeout(timerId);
  }, [secondsLeft, status]);

  useEffect(() => {
    if (status !== 'summary' || score <= bestScore) {
      return;
    }

    setBestScore(score);
    window.localStorage.setItem(BEST_SCORE_KEY, String(score));
  }, [bestScore, score, status]);

  useEffect(
    () => () => {
      if (advanceTimeoutRef.current != null) {
        window.clearTimeout(advanceTimeoutRef.current);
      }
    },
    []
  );

  function startRound(nextCategory = activeCategory, nextDifficulty = activeDifficulty) {
    if (advanceTimeoutRef.current != null) {
      window.clearTimeout(advanceTimeoutRef.current);
      advanceTimeoutRef.current = null;
    }

    answerLockRef.current = false;
    setActiveCategory(nextCategory);
    setActiveDifficulty(nextDifficulty);
    setRoundQuestions(buildRound(nextCategory, nextDifficulty));
    setQuestionIndex(0);
    setScore(0);
    setStreak(0);
    setSecondsLeft(ROUND_SECONDS);
    setSelectedChoice(null);
    setStatus('playing');
    setRecentResults([]);
  }

  function advanceRound() {
    answerLockRef.current = false;

    if (questionIndex === roundQuestions.length - 1) {
      setStatus('summary');
      setSelectedChoice(null);
      return;
    }

    setQuestionIndex((currentValue) => currentValue + 1);
    setSecondsLeft(ROUND_SECONDS);
    setSelectedChoice(null);
    setStatus('playing');
  }

  function handleLockedAnswer(choice) {
    if (!currentQuestion || status !== 'playing' || answerLockRef.current) {
      return;
    }

    answerLockRef.current = true;

    const isCorrect = choice === currentQuestion.movie;
    const nextStreak = isCorrect ? streak + 1 : 0;
    const pointsEarned = scoreAnswer(streak, secondsLeft, currentQuestion.difficulty, isCorrect);

    setSelectedChoice(choice);
    setStatus(isCorrect ? 'correct' : 'incorrect');
    setScore((currentValue) => currentValue + pointsEarned);
    setStreak(nextStreak);
    setRecentResults((currentValue) => {
      const result = {
        id: `${currentQuestion.id}-${questionIndex}`,
        label: currentQuestion.movie,
        earned: pointsEarned,
        correct: isCorrect
      };

      return [result, ...currentValue].slice(0, 5);
    });

    advanceTimeoutRef.current = window.setTimeout(() => {
      advanceTimeoutRef.current = null;
      advanceRound();
    }, FEEDBACK_DELAY_MS);
  }

  function answerClassName(choice) {
    if (status === 'playing') {
      return 'answer-button';
    }

    if (choice === currentQuestion.movie) {
      return 'answer-button is-correct';
    }

    if (choice === selectedChoice) {
      return 'answer-button is-wrong';
    }

    return 'answer-button is-muted';
  }

  const progressPercent = ((questionIndex + 1) / roundQuestions.length) * 100;
  const timerPercent = (secondsLeft / ROUND_SECONDS) * 100;

  return (
    <div className="app-shell">
      <div className="background-glow background-glow-left" />
      <div className="background-glow background-glow-right" />

      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-icon" aria-hidden="true">
            <span className="brand-icon-slate" />
            <span className="brand-icon-triangle" />
          </div>
          <div>
            <p className="brand-kicker">Movie Quote Arcade</p>
            <h1>Quote It!</h1>
          </div>
        </div>

        <div className="topbar-actions">
          <button className="ghost-button" type="button" onClick={() => setIsSoundOn((value) => !value)}>
            Sound: {isSoundOn ? 'On' : 'Off'}
          </button>
          <button className="danger-button" type="button" onClick={() => startRound()}>
            Start Over
          </button>
        </div>
      </header>

      <main className="stage-layout">
        <aside className="poster-column" aria-hidden="true">
          <div className="marquee-pill">Now Playing</div>
          <div className="poster-card">
            <div className="poster-popcorn" />
            <div className="poster-reel" />
          </div>
          <div className="ticket-stub">Admit One</div>
        </aside>

        <section className="game-panel">
          <div className="hud-row">
            <div className="hud-block">
              <span className="hud-label">Score</span>
              <strong>{score.toLocaleString()}</strong>
            </div>
            <div className="hud-block">
              <span className="hud-label">Streak</span>
              <strong>{streak}</strong>
            </div>
            <div className="hud-block hud-block-progress">
              <span className="hud-label">Question</span>
              <strong>
                {Math.min(questionIndex + 1, roundQuestions.length)} / {roundQuestions.length}
              </strong>
            </div>
          </div>

          <div className="progress-rail" aria-hidden="true">
            <span style={{ width: `${progressPercent}%` }} />
          </div>

          <section className="quote-card">
            <div className="timer-row">
              <span>Time Left</span>
              <div className="timer-track" aria-hidden="true">
                <span style={{ width: `${timerPercent}%` }} />
              </div>
              <span>{formatTimer(secondsLeft)}</span>
            </div>

            <p className="quote-text">“{currentQuestion.quote}”</p>

            <div className="meta-row">
              <span>{currentQuestion.category}</span>
              <span>{currentQuestion.difficulty}</span>
              <span>{currentQuestion.yearGroup}</span>
            </div>

            <div className="answers-grid">
              {currentQuestion.choices.map((choice, index) => (
                <button
                  key={choice}
                  className={answerClassName(choice)}
                  type="button"
                  onClick={() => handleLockedAnswer(choice)}
                  disabled={status !== 'playing'}
                >
                  <span className="choice-index">{index + 1}</span>
                  <span>{choice}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="controls-panel">
            <div className="control-group">
              <h2>Choose Your Category</h2>
              <div className="chip-row">
                {CATEGORY_ORDER.map((category) => (
                  <button
                    key={category}
                    type="button"
                    className={category === activeCategory ? 'filter-chip is-active' : 'filter-chip'}
                    onClick={() => startRound(category, activeDifficulty)}
                  >
                    {category}
                  </button>
                ))}
              </div>
            </div>

            <div className="control-group control-group-tight">
              <h2>Difficulty</h2>
              <div className="chip-row">
                <button
                  type="button"
                  className={activeDifficulty === 'All' ? 'filter-chip difficulty-chip is-active' : 'filter-chip difficulty-chip'}
                  onClick={() => startRound(activeCategory, 'All')}
                >
                  All
                </button>
                {DIFFICULTIES.map((difficulty) => (
                  <button
                    key={difficulty}
                    type="button"
                    className={difficulty === activeDifficulty ? 'filter-chip difficulty-chip is-active' : 'filter-chip difficulty-chip'}
                    onClick={() => startRound(activeCategory, difficulty)}
                  >
                    {difficulty}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </section>

        <aside className="sidebar-panel">
          <section className="sidebar-card">
            <h2>Recent Results</h2>
            <ul className="results-list">
              {recentResults.length === 0 ? (
                <li className="results-empty">Your latest picks land here.</li>
              ) : (
                recentResults.map((result) => (
                  <li key={result.id} className="result-row">
                    <span className={result.correct ? 'result-mark is-good' : 'result-mark is-bad'}>
                      {result.correct ? '✓' : '×'}
                    </span>
                    <span className="result-title">{result.label}</span>
                    <span className={result.correct ? 'result-score is-good' : 'result-score is-bad'}>
                      {result.correct ? `+${result.earned}` : '0'}
                    </span>
                  </li>
                ))
              )}
            </ul>
          </section>

          <section className="sidebar-card">
            <h2>Top Players</h2>
            <ul className="leaderboard-list">
              {LEADERBOARD.map((entry, index) => (
                <li key={entry.name}>
                  <span>{index + 1}</span>
                  <span>{entry.name}</span>
                  <strong>{entry.score.toLocaleString()}</strong>
                </li>
              ))}
            </ul>
            <div className="best-score-banner">
              <span>Your Best Today</span>
              <strong>{bestScore.toLocaleString()}</strong>
            </div>
          </section>

          <section className="sidebar-card mobile-card">
            <h2>Play On The Go</h2>
            <div className="phone-frame">
              <div className="phone-notch" />
              <div className="phone-screen">
                <div className="phone-progress">
                  <span>{questionIndex + 1}/10</span>
                  <span>{formatTimer(secondsLeft)}</span>
                </div>
                <p>“{currentQuestion.quote}”</p>
                <div className="phone-options">
                  {currentQuestion.choices.slice(0, 4).map((choice) => (
                    <span key={choice}>{choice}</span>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </aside>
      </main>

      {status === 'summary' ? (
        <div className="summary-overlay" role="dialog" aria-modal="true">
          <div className="summary-card">
            <p className="summary-kicker">Final Cut</p>
            <h2>Run Complete</h2>
            <div className="summary-stats">
              <div>
                <span>Final Score</span>
                <strong>{score.toLocaleString()}</strong>
              </div>
              <div>
                <span>Best Score</span>
                <strong>{Math.max(bestScore, score).toLocaleString()}</strong>
              </div>
              <div>
                <span>Last Filter</span>
                <strong>{activeCategory}</strong>
              </div>
            </div>
            <p className="summary-copy">
              Tight round. Run it back for a sharper streak or switch categories for a new cut of quotes.
            </p>
            <button className="primary-button" type="button" onClick={() => startRound()}>
              Play Again
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
