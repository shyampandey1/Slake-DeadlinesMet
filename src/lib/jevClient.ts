import { z } from 'zod';

export const JEV_API_KEY = process.env.JEV_API_KEY || '';

export const JEV_API_BASE_URL =
  process.env.JEV_API_BASE_URL || 'https://api.typesafe.ai/v1/systemone';

export const JEV_MODEL = 'jev-latest';

const TIMEOUT_MS = 20_000; // Strict 20-second threshold to prevent hanging requests inside Vercel serverless functions

/**
 * Universal safe string extractor for JEV TypeSafe SystemOne responses.
 * Guarantees that no object (e.g. { answer: '...' }, { choice: '...' }, { reasoning: '...' })
 * is ever rendered or coerced into the string "[object Object]".
 */
export function extractJevText(val: unknown, fallback: string = ''): string {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj.choice === 'string') return obj.choice;
    if (typeof obj.answer === 'string') return obj.answer;
    if (typeof obj.text === 'string') return obj.text;
    if (typeof obj.content === 'string') return obj.content;
    if (typeof obj.reasoning === 'string') return obj.reasoning;
    if (typeof obj.response === 'string') return obj.response;
    if (typeof obj.value === 'string') return obj.value;
    if (typeof obj.label === 'string') return obj.label;
    if (typeof obj.summary === 'string') return obj.summary;
    if (obj.answer !== undefined && obj.answer !== null) return String(obj.answer);
    if (obj.choice !== undefined && obj.choice !== null) return String(obj.choice);
  }
  return fallback;
}

export type TypeSafeChoiceQuestion = {
  type: 'choice';
  instructions?: string;
  criteria: Record<string, string>;
};

export type TypeSafeScoreQuestion = {
  type: 'score';
  instructions?: string;
  criteria: string[];
};

export type TypeSafeNoulQuestion = {
  type: 'noul';
  instructions?: string;
  criteria?: { true?: string; false?: string };
};

export type TypeSafeQuestion =
  | TypeSafeChoiceQuestion
  | TypeSafeScoreQuestion
  | TypeSafeNoulQuestion;

/**
 * Typed wrapper for JEV TypeSafe 'choice' primitive
 */
export function createChoiceQuestion(
  criteria: Record<string, string>,
  instructions?: string
): TypeSafeChoiceQuestion {
  return {
    type: 'choice',
    instructions,
    criteria,
  };
}

/**
 * Typed wrapper for JEV TypeSafe 'score' primitive
 */
export function createScoreQuestion(
  criteria: string[],
  instructions?: string
): TypeSafeScoreQuestion {
  return {
    type: 'score',
    instructions,
    criteria,
  };
}

/**
 * Typed wrapper for JEV TypeSafe 'noul' primitive
 */
export function createNoulQuestion(
  instructions?: string,
  criteria?: { true?: string; false?: string }
): TypeSafeNoulQuestion {
  return {
    type: 'noul',
    instructions,
    criteria,
  };
}

export interface TypeSafeSystemOneRequest {
  model?: string;
  state: any;
  questions: Record<string, TypeSafeQuestion>;
}

export interface TypeSafeTokenUsage {
  input_tokens: number;
  output_tokens: number;
}

export interface TypeSafeSystemOneResponse {
  model: string;
  answers: Record<string, any>;
  usage: TypeSafeTokenUsage;
}

/**
 * Core client communicating directly with TypeSafe AI System One (/v1/systemone).
 * Executes strongly-typed decision inference and tracks billable token usage.
 */
export async function callTypeSafeSystemOne(
  request: TypeSafeSystemOneRequest
): Promise<TypeSafeSystemOneResponse> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const cleanBase = JEV_API_BASE_URL.replace(/\/+$/, '');
    const endpoint = cleanBase.endsWith('/systemone') ? cleanBase : `${cleanBase}/systemone`;

    const bodyPayload = {
      model: request.model || JEV_MODEL,
      state: request.state,
      questions: request.questions,
    };

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${JEV_API_KEY}`,
      },
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(
        `TypeSafe JEV API request failed (HTTP ${response.status}): ${errorText || response.statusText}`
      );
    }

    const data: TypeSafeSystemOneResponse = await response.json();
    return data;
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      throw new Error(`JEV TypeSafe request timed out after ${TIMEOUT_MS / 1000} seconds`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export type MoversRating = 'Optimal' | 'Strong' | 'Developing' | 'Foundational';

export function getMoversRating(adherenceScore: number): MoversRating {
  if (adherenceScore >= 80) return 'Optimal';
  if (adherenceScore >= 60) return 'Strong';
  if (adherenceScore >= 40) return 'Developing';
  return 'Foundational';
}

const INSIGHTS_CATEGORY_RULES: Array<{
  category: 'Productivity' | 'Hydration' | 'Fitness' | 'Meditation' | 'Hygiene' | 'Creativity';
  opt: number;
  bal: number;
  msgs: [string, string, string];
}> = [
  {
    category: 'Productivity', opt: 5, bal: 2,
    msgs: ['Deep work momentum is thriving with high task volume and strong task follow-through.', 'Moderate focus block frequency maintained. Keep single-tasking during peak hours.', 'Deep work blocks underrepresented. Schedule 1-2 uninterrupted priority sessions.'],
  },
  {
    category: 'Hydration', opt: 7, bal: 3,
    msgs: ['Superb cellular hydration rhythm sustaining steady cognitive energy.', 'Consistent water intervals logged. Aim for an additional glass during afternoon lull.', 'Hydration checkpoints missing. Set automatic hydration breaks between focus sessions.'],
  },
  {
    category: 'Fitness', opt: 3, bal: 1,
    msgs: ['Physical movement and endurance routines are active and well-balanced.', 'Physical activity present. Interleave light stretching before deep work blocks.', 'Physical fitness absent. Integrate a 10-minute morning primer walk or mobility circuit.'],
  },
  {
    category: 'Meditation', opt: 3, bal: 1,
    msgs: ['Mindfulness and box breathing anchors are actively preventing cognitive fatigue.', 'Mindfulness blocks present. Use 3-minute breathwork pauses during task switches.', 'Mental reset habits unscheduled. Add 5 minutes of box breathing to prime deep work.'],
  },
  {
    category: 'Hygiene', opt: 3, bal: 1,
    msgs: ['Personal recovery, dining rhythm, and domestic setup habits are on track.', 'Baseline domestic hygiene habits observed. Ensure dedicated table/bed prep.', 'Domestic discipline checkpoints unscheduled. Log routine wind-down recovery habits.'],
  },
  {
    category: 'Creativity', opt: 2, bal: 1,
    msgs: ['Creative synthesis and scribing active, balancing analytical problem solving.', 'Creative inspiration blocks present. Dedicate 15 minutes to free writing.', 'Creative reflection missing. Schedule a 10-minute evening scribing session.'],
  },
];

export function buildCategoryBreakdownAnalysis(dist: Record<string, number>) {
  return INSIGHTS_CATEGORY_RULES.map(({ category, opt, bal, msgs }) => {
    const n = dist[category] || 0;
    const idx = n >= opt ? 0 : n >= bal ? 1 : 2;
    const status: 'optimal' | 'balanced' | 'needs_attention' = idx === 0 ? 'optimal' : idx === 1 ? 'balanced' : 'needs_attention';
    return { category, status, insight: msgs[idx] };
  });
}

export function buildMoversAlignment(
  adherenceScore: number,
  dist: Record<string, number>,
  overallRating?: MoversRating,
  feedbackOverride?: string
) {
  const rating = overallRating || getMoversRating(adherenceScore);
  const pillars = [dist.Meditation > 0, dist.Hydration > 0, dist.Productivity > 0, dist.Fitness > 0, dist.Creativity > 0];
  const activeCount = pillars.filter(Boolean).length;
  return {
    overallRating: rating,
    adherenceScore,
    feedback:
      feedbackOverride ||
      (rating === 'Optimal'
        ? 'Superb balance across all key areas of your daily routine and focus habits.'
        : `Active in ${activeCount} of 5 daily wellness pillars. Consider balancing your schedule with more hydration, breathwork, and light movement.`),
    pillarBreakdown: {
      meditation: dist.Meditation > 0 ? 'Active' : 'Unscheduled',
      oxygenationHydration: dist.Hydration > 0 ? 'Active' : 'Unscheduled',
      visualizationPlanning: dist.Productivity > 0 ? 'Active' : 'Unscheduled',
      exerciseFitness: dist.Fitness > 0 ? 'Active' : 'Unscheduled',
      readingScribing: dist.Creativity > 0 ? 'Active' : 'Unscheduled',
    },
  };
}

/**
 * Evaluates behavioral analytics, habit momentum, and MOVERS protocol adherence using JEV System One.
 */
export async function evaluateProductivityInsightsWithJev(payload: {
  userId: string;
  periodDays: number;
  completedTasksCount: number;
  categoryDistribution: {
    Productivity: number;
    Hydration: number;
    Fitness: number;
    Meditation: number;
    Hygiene: number;
    Creativity: number;
  };
  streakCount: number;
  mostProductiveHour: string;
  totalCoinsEarned: number;
}) {
  const state = {
    userId: payload.userId,
    periodDays: payload.periodDays,
    completedTasksCount: payload.completedTasksCount,
    categoryDistribution: payload.categoryDistribution,
    streakCount: payload.streakCount,
    mostProductiveHour: payload.mostProductiveHour,
    totalCoinsEarned: payload.totalCoinsEarned,
  };

  const questions: Record<string, TypeSafeQuestion> = {
    focusScore: {
      type: 'score',
      instructions:
        'Score overall focus and habit discipline on a 10-point scale where 10 is peak flow state and consistent daily execution.',
      criteria: [
        '0-10 (Minimal)',
        '11-20 (Very Low)',
        '21-30 (Low)',
        '31-40 (Below Average)',
        '41-50 (Moderate)',
        '51-60 (Steady)',
        '61-70 (High Focus)',
        '71-80 (Very High Focus)',
        '81-90 (Exceptional)',
        '91-100 (Peak Flow State)',
      ],
    },
    moversRating: {
      type: 'choice',
      instructions:
        'Classify overall MOVERS protocol adherence tier (Meditation, Oxygenation/Hydration, Visualization/Planning, Exercise/Fitness, Reading/Scribing).',
      criteria: {
        Optimal: 'Flawless balance across all 5 MOVERS pillars with unbroken streak resilience.',
        Strong: 'Active across 4 pillars with consistent execution and habit momentum.',
        Developing: 'Active in 2-3 pillars, showing momentum but needs broader balance.',
        Foundational: 'Active in 0-1 pillar, initiating basic daily routine habits.',
      },
    },
    moversAdherenceScore: {
      type: 'score',
      instructions:
        'Score MOVERS protocol pillar adherence percentage from 0 to 10 based on pillar distribution and consistency.',
      criteria: [
        '0-10%',
        '11-20%',
        '21-30%',
        '31-40%',
        '41-50%',
        '51-60%',
        '61-70%',
        '71-80%',
        '81-90%',
        '91-100%',
      ],
    },
    topStrength: {
      type: 'choice',
      instructions: 'Select the single most prominent behavioral strength from this performance log.',
      criteria: {
        'Deep Work Dominance': 'Significant volume of high-focus deep work tasks completed.',
        'Hydration Rhythm': 'Consistent hydration and recovery checkpoints maintained.',
        'Mindfulness Anchor': 'Dedicates time to meditation, breathing, or mental decompression.',
        'Streak Momentum': 'Maintains daily consistency with an active streak.',
      },
    },
    tacticalSuggestion: {
      type: 'choice',
      instructions: 'Identify the highest-leverage tactical optimization for the upcoming period.',
      criteria: {
        'Hydration Oxygenation Boost': 'Increase water and breathwork pauses between focus blocks.',
        'Morning Primer Protocol': 'Incorporate morning visualization and priority mapping before checking feeds.',
        'Physical Fitness Integration': 'Add dedicated daily movement or recovery stretching.',
        'Evening Scribing & Reading': 'Schedule 15 minutes of reflective writing or reading to wind down.',
        'Peak Hour Sequencing': 'Shift complex problem-solving into peak velocity hours.',
      },
    },
    secondarySuggestion: {
      type: 'choice',
      instructions: 'Select a complementary tactical suggestion.',
      criteria: {
        'Pillar Diversification': 'Broaden daily routine to touch underrepresented MOVERS pillars.',
        'Peak Window Alignment': 'Align high-intensity tasks with peak focus hours.',
        'Micro Break Rhythm': 'Use Pomodoro resets with deep breathwork to maintain stamina.',
      },
    },
    hydrationAdequacy: {
      type: 'noul',
      instructions: 'Does the user exhibit adequate hydration rhythm based on their logged activities?',
    },
  };

  const response = await callTypeSafeSystemOne({ state, questions });
  const answers = response.answers || {};

  // Extract raw focus score and normalize to 0-100
  const rawFocusScore =
    typeof answers.focusScore?.score === 'number'
      ? Math.round(answers.focusScore.score * 10)
      : Math.min(100, Math.round((payload.completedTasksCount / Math.max(1, payload.periodDays)) * 12 + payload.streakCount * 5));
  const focusScore = Math.max(10, Math.min(100, rawFocusScore));

  // Extract MOVERS adherence
  const rawAdherenceScore =
    typeof answers.moversAdherenceScore?.score === 'number'
      ? Math.round(answers.moversAdherenceScore.score * 10)
      : 50;
  const adherenceScore = Math.max(0, Math.min(100, rawAdherenceScore));

  const overallRating = (answers.moversRating?.choice as MoversRating) || getMoversRating(adherenceScore);

  // Build strengths list
  const strengths: string[] = [];
  const primaryStrengthChoice = answers.topStrength?.choice;
  if (primaryStrengthChoice === 'Deep Work Dominance') {
    strengths.push(`Deep Work Dominance: Completed ${payload.categoryDistribution.Productivity} high-impact focus sessions.`);
  } else if (primaryStrengthChoice === 'Hydration Rhythm') {
    strengths.push(`Hydration Rhythm: Logged ${payload.categoryDistribution.Hydration} active hydration checkpoints.`);
  } else if (primaryStrengthChoice === 'Mindfulness Anchor') {
    strengths.push(`Mindfulness Anchor: Prioritized mental clarity with ${payload.categoryDistribution.Meditation} meditation blocks.`);
  } else {
    strengths.push(`Streak Momentum: Sustained an active ${payload.streakCount}-day habit streak.`);
  }

  if (payload.mostProductiveHour !== 'None') {
    strengths.push(`Peak cognitive velocity recorded at ${payload.mostProductiveHour}.`);
  }
  if (payload.streakCount >= 3 && !strengths.some((s) => s.includes('streak'))) {
    strengths.push(`Resilient momentum with a ${payload.streakCount}-day daily logging streak.`);
  }

  // Build suggestions list
  const suggestions: string[] = [];
  const primarySugChoice = answers.tacticalSuggestion?.choice;
  if (primarySugChoice === 'Hydration Oxygenation Boost') {
    suggestions.push('Integrate prompt Hydration & Oxygenation breaks between intense focus blocks.');
  } else if (primarySugChoice === 'Morning Primer Protocol') {
    suggestions.push('Incorporate an intentional morning visualization & planning routine before opening communications.');
  } else if (primarySugChoice === 'Physical Fitness Integration') {
    suggestions.push('Add light physical movement or recovery stretching to maintain stamina throughout the day.');
  } else if (primarySugChoice === 'Evening Scribing & Reading') {
    suggestions.push('Schedule 15 minutes of reflective evening scribing or reading to decompress cognitive load.');
  } else {
    suggestions.push(`Sequence demanding cognitive work to align directly with your peak window (${payload.mostProductiveHour}).`);
  }

  const secondarySugChoice = answers.secondarySuggestion?.choice;
  if (secondarySugChoice === 'Pillar Diversification') {
    suggestions.push('Broaden daily schedule to touch all 5 MOVERS pillars for holistic sustainability.');
  } else if (secondarySugChoice === 'Peak Window Alignment') {
    suggestions.push(`Align high-intensity tasks with peak focus hours (${payload.mostProductiveHour}).`);
  } else {
    suggestions.push('Use 5-minute Pomodoro resets with deep breathwork to maintain stamina.');
  }

  const summary =
    payload.completedTasksCount > 0
      ? `You completed ${payload.completedTasksCount} focus sessions across ${payload.periodDays} days with an active ${payload.streakCount}-day streak! Your routine balance is rated as ${overallRating} with a focus score of ${focusScore}/100.`
      : `Ready to start tracking. Complete your first focus session to unlock your personalized productivity insights and daily habit breakdown.`;

  const categoryBreakdownAnalysis = buildCategoryBreakdownAnalysis(payload.categoryDistribution);

  const allRecs = [
    ...suggestions,
    'Sequence demanding cognitive work to align directly with your peak window.',
    'Maintain balanced pacing by interleaving breathwork pauses with execution.',
  ];
  const tacticalRecommendations: [string, string, string] = [
    allRecs[0] || 'Focus on single-tasking without multitasking during core hours.',
    allRecs[1] || 'Maintain an unbroken daily hydration and movement cadence.',
    allRecs[2] || 'Schedule an evening reflection block to consolidate cognitive gains.',
  ];

  const headline = `${overallRating} Velocity (${focusScore}/100) • ${adherenceScore}% MOVERS Balance`;
  const alignmentWithMovers = buildMoversAlignment(adherenceScore, payload.categoryDistribution, overallRating);

  return {
    headline,
    productivityScore: focusScore,
    categoryBreakdownAnalysis,
    tacticalRecommendations,
    alignmentWithMovers,
    // Backward compatibility adapters
    summary,
    strengths: strengths.slice(0, 3),
    suggestions: tacticalRecommendations,
    focusScore,
    moversEvaluation: alignmentWithMovers,
    usage: response.usage,
  };
}
