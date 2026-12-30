// Keep the engine synchronous and offline. The vendored ts-fsrs bundle contains
// FSRS-7 and the interval policies from DefaultScheduler, without its async
// model loader. Kakitori already records review counts and doesn't need fuzz.
const scheduleReview = (function (fsrs) {
  const {Rating, State} = fsrs;
  const ratings = [Rating.Again, Rating.Good, Rating.Easy, Rating.Hard];
  const scheduler = fsrs.defineScheduler({model:fsrs.FSRS7Model, chrono:fsrs.dateChrono})
    .use(fsrs.schedulerDesiredRetentionMiddleware, fsrs.schedulerLearningStepsMiddleware,
         fsrs.schedulerMaximumIntervalMiddleware, fsrs.schedulerMonotonicIntervalMiddleware)
    .create({config:{
      weights:fsrs.FSRS7_DEFAULT_WEIGHTS, fractionalDays:true, desiredRetention:0.95,
      enableShortTerm:true, learningSteps:['1m','10m'], relearningSteps:['10m'],
      allowModelOverride:false
    }});

  const MINUTE = 60000;
  const oldMinutes = [1, 10, 1440, 4320, 10080, 23040, 50400, 129600];
  const validTime = ms => Number.isSafeInteger(ms) && Math.abs(ms) <= 8.64e15;
  const validStability = n => Number.isFinite(n) && n >= 0.0001 && n <= 36500;

  // f stores only the versioned model, step and review time. The outer
  // entry still owns the due date (d), counters (n, c) and mastery box (b).
  function pack(card) {
    return {v:7, s:card.stability, q:card.stabilityFast, d:card.difficulty,
            a:card.state, i:card.learningStep, t:card.lastReviewAt.getTime()};
  }
  function valid(f) {
    return f?.v === 7 && validStability(f.s) && validStability(f.q) &&
      Number.isFinite(f.d) && f.d >= 1 && f.d <= 10 && validTime(f.t) &&
      [State.Learning, State.Review, State.Relearning].includes(f.a) &&
      (f.i === 0 || (f.i === 1 && f.a === State.Learning));
  }
  function restore(previous, now, cap) {
    const f = previous?.f;
    if (valid(f)) {
      return {
        stability:f.s, stabilityFast:f.q, difficulty:f.d, state:f.a, learningStep:f.i,
        scheduleStatus:f.a === State.Review ? 'review' : 'learning',
        lastReviewAt:new Date(Math.min(f.t, now)), dueAt:new Date(previous.d)
      };
    }
    // Version 1 stored no timestamps or review history beyond the next due
    // date. Estimate the last interval once, when that card is first used.
    // The first two boxes correspond to Again and Good in the learning steps.
    const box = previous?.b;
    if (!Number.isInteger(box) || !oldMinutes[box] || !(previous.n > 0)) {
      return scheduler.newCard({now:new Date(now)});
    }
    const interval = Math.min(oldMinutes[box] * MINUTE, cap);
    const lastReviewAt = new Date(Math.min(now, previous.d - interval));
    if (box < 2) {
      const card = scheduler.newCard({now:lastReviewAt});
      return scheduler.review({card, grade:ratings[box], now:lastReviewAt}).card;
    }
    // For graduated cards seed both traces conservatively from the old
    // interval in days. Use neutral difficulty and FSRS-7's initial 0.8 ratio.
    const stability = Math.max(1, interval / 86400000);
    return {
      stability, stabilityFast:stability * 0.8, difficulty:5, state:State.Review,
      learningStep:0, scheduleStatus:'review', lastReviewAt, dueAt:new Date(previous.d)
    };
  }
  return function scheduleReview(previous, grade, now, maxGap = 0) {
    const cap = Number.isFinite(maxGap) && maxGap > 0 ? maxGap * MINUTE : Infinity;
    const prior = validTime(previous?.d) && previous.d > 0 ? previous : null;
    const card = restore(prior, now, cap);
    const early = prior && prior.d > now && card.state !== State.New;
    // Bonus practice should never postpone the next review. A real miss
    // can bring it forward, without penalizing every repeat during a retry.
    const retry = card.state === State.Relearning ? 10 * MINUTE : MINUTE;
    if (early && (grade !== 0 || prior.d - card.lastReviewAt <= retry)) {
      return {d:Math.min(prior.d, now + cap), f:pack(card)};
    }
    const result = scheduler.review({card, grade:ratings[grade], now:new Date(now)}).card;
    const d = Math.min(result.dueAt.getTime(), now + cap, early ? prior.d : Infinity);
    return {d, f:pack(result)};
  };
})(KakitoriFSRS);
