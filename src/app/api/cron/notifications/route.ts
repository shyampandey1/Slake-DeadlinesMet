import { NextResponse } from 'next/server';
import { admin, verifyFirebaseAdminAccess } from '@/lib/firebase-admin';
import { UserProfile } from '@/types';
import { decryptText } from '@/lib/crypto';
import { defaultRoutines, profileToRoutineMap, categoryConfig, getCategoryTimeBlock } from '@/lib/routines';

export const dynamic = 'force-dynamic';

interface ScheduledRoutineTask {
  id?: string;
  name: string;
  category: string;
  duration: number;
  startTime: string;
  startMinutes: number;
}

interface PushPayload {
  title: string;
  body: string;
  url: string;
  type: string;
  tag: string;
  extraData?: Record<string, string>;
}

function parseTimeStringToMinutes(timeStr: string | undefined): { minutes: number; formatted: string } | null {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?:\s*([AaPp][Mm]))?$/);
  if (!match) return null;
  let hour = parseInt(match[1], 10);
  const minute = parseInt(match[2], 10);
  const meridiem = match[3]?.toUpperCase();
  if (isNaN(hour) || isNaN(minute) || minute < 0 || minute > 59) return null;
  if (meridiem === 'PM' && hour < 12) hour += 12;
  else if (meridiem === 'AM' && hour === 12) hour = 0;
  if (hour < 0 || hour > 23) return null;
  return { minutes: hour * 60 + minute, formatted: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` };
}

function resolveStartSlot(startTime: string | undefined, fallbackMins: number) {
  const parsed = parseTimeStringToMinutes(startTime);
  if (parsed) return parsed;
  const h = Math.floor(fallbackMins / 60) % 24;
  const m = fallbackMins % 60;
  return { minutes: fallbackMins, formatted: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` };
}

function getUserTokens(userData: Partial<UserProfile> & { fcmToken?: string }): string[] {
  return Array.from(
    new Set([...(Array.isArray(userData.fcmTokens) ? userData.fcmTokens : []), ...(typeof userData.fcmToken === 'string' && userData.fcmToken ? [userData.fcmToken] : [])])
  ).filter((t): t is string => typeof t === 'string' && t.trim().length > 0);
}

function resolveUserLocalTime(now: Date, userData: { timeZone?: string; region?: string }) {
  const candidates = [userData.timeZone, typeof userData.region === 'string' && userData.region.includes('/') ? userData.region : undefined, 'UTC'];
  let validTz = 'UTC';
  for (const tz of candidates) {
    if (!tz) continue;
    try { Intl.DateTimeFormat('en-US', { timeZone: tz }); validTz = tz; break; } catch {}
  }
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: validTz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: validTz, hour12: false, hour: '2-digit', minute: '2-digit' }).formatToParts(now);
  const hourRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const hour = hourRaw === 24 ? 0 : hourRaw;
  return { timeZone: validTz, todayStr, hour, minute, minutesOfDay: hour * 60 + minute };
}

function formatDateInTimeZone(dateInput: any, timeZone: string): string | null {
  try {
    const d = dateInput?.toDate ? dateInput.toDate() : new Date(dateInput);
    if (!d || isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  } catch {
    return null;
  }
}

async function sendWebPush(
  userDocRef: admin.firestore.DocumentReference,
  tokens: string[],
  payload: PushPayload,
  currentSingleToken?: string
): Promise<{ successCount: number; failureCount: number; errors: string[] }> {
  if (tokens.length === 0) return { successCount: 0, failureCount: 0, errors: [] };

  const message: admin.messaging.MulticastMessage = {
    tokens,
    notification: { title: payload.title, body: payload.body },
    data: {
      title: payload.title, body: payload.body, url: payload.url, type: payload.type, tag: payload.tag,
      icon: '/icon-192.png', badge: '/badge-72.png', requireInteraction: 'true', ...(payload.extraData || {}),
    },
    android: { priority: 'high', notification: { title: payload.title, body: payload.body, icon: 'icon_192', tag: payload.tag } },
    apns: { headers: { 'apns-priority': '10' }, payload: { aps: { alert: { title: payload.title, body: payload.body }, sound: 'default' } } },
    webpush: {
      headers: { Urgency: 'high', TTL: '900' },
      notification: {
        title: payload.title, body: payload.body, icon: '/icon-192.png', badge: '/badge-72.png', tag: payload.tag,
        requireInteraction: true, vibrate: [200, 100, 200],
        data: { url: payload.url, type: payload.type, tag: payload.tag, ...(payload.extraData || {}) },
      },
      fcmOptions: { link: payload.url },
    },
  };

  const sendResult = await admin.messaging().sendEachForMulticast(message);
  const errors: string[] = [];

  if (sendResult.failureCount > 0) {
    const badTokens: string[] = [];
    sendResult.responses.forEach((resp, idx) => {
      if (!resp.success) {
        const errCode = resp.error?.code || 'unknown_error';
        errors.push(`${errCode}: ${resp.error?.message || 'Send failed'}`);
        if (errCode === 'messaging/registration-token-not-registered' || errCode === 'messaging/invalid-registration-token') {
          badTokens.push(tokens[idx]);
        }
      }
    });
    if (badTokens.length > 0) {
      const cleanup: Record<string, any> = { fcmTokens: admin.firestore.FieldValue.arrayRemove(...badTokens) };
      if (currentSingleToken && badTokens.includes(currentSingleToken)) cleanup.fcmToken = admin.firestore.FieldValue.delete();
      await userDocRef.update(cleanup).catch(() => {});
    }
  }
  return { successCount: sendResult.successCount, failureCount: sendResult.failureCount, errors };
}

function buildCategorizedSchedule(
  flatTasks: Array<{ id?: string; name: string; category: string; duration: number; startTime?: string; order?: number }>
): ScheduledRoutineTask[] {
  const result: ScheduledRoutineTask[] = [];
  const grouped: Record<string, typeof flatTasks> = {};
  flatTasks.forEach((t) => { (grouped[t.category] ||= []).push(t); });

  const categories = Object.keys(grouped).sort((a, b) => (categoryConfig[a]?.order ?? 99) - (categoryConfig[b]?.order ?? 99));
  for (const cat of categories) {
    let currentMins = Math.round(getCategoryTimeBlock(cat).start * 60);
    for (const t of grouped[cat].sort((a, b) => (a.order || 0) - (b.order || 0))) {
      const slot = resolveStartSlot(t.startTime, currentMins);
      currentMins = slot.minutes + t.duration;
      result.push({ id: t.id, name: t.name, category: cat, duration: t.duration, startTime: slot.formatted, startMinutes: slot.minutes });
    }
  }
  return result;
}

async function resolveUserRoutineTasks(
  uid: string,
  userData: UserProfile & { activeRoutineProfileId?: string },
  db: admin.firestore.Firestore
): Promise<ScheduledRoutineTask[]> {
  if (userData.activeRoutineProfileId !== 'default') {
    try {
      const customCol = db.collection('users').doc(uid).collection('customRoutines');
      const customDoc = userData.activeRoutineProfileId
        ? await customCol.doc(userData.activeRoutineProfileId).get()
        : (await customCol.orderBy('updatedAt', 'desc').limit(1).get()).docs[0] || null;
      if (customDoc?.exists) {
        const rawTasks = (customDoc.data()?.tasks || []) as Array<any>;
        if (rawTasks.length > 0) {
          const result: ScheduledRoutineTask[] = [];
          let ptrMins = 360;
          for (const t of rawTasks) {
            const rawTitle = t.title || t.name || 'Routine Task';
            const taskName = (await decryptText(rawTitle, uid)) || rawTitle;
            const duration = Math.max(1, Number(t.durationMinutes || t.duration) || 15);
            const slot = resolveStartSlot(t.startTime, ptrMins);
            ptrMins = slot.minutes + duration;
            result.push({ id: t.id, name: taskName, category: t.category || 'General', duration, startTime: slot.formatted, startMinutes: slot.minutes });
          }
          return result;
        }
      }
    } catch (err) {
      console.warn(`Failed to read customRoutines for user ${uid}:`, err);
    }
  }

  try {
    const col = db.collection('users').doc(uid).collection('userPresetTasks');
    let snap = await col.where('profession', '==', userData.profile || 'General').get();
    if (snap.empty) snap = await col.get();
    if (!snap.empty) {
      const rawTasks = await Promise.all(
        snap.docs.map(async (d) => {
          const data = d.data();
          return {
            id: d.id,
            name: (await decryptText(data.name, uid)) || data.name || 'Routine Task',
            category: data.category || 'General',
            duration: Math.max(1, Number(data.duration) || 15),
            startTime: data.startTime,
            order: data.order || 0,
          };
        })
      );
      return buildCategorizedSchedule(rawTasks);
    }
  } catch (err) {
    console.warn(`Failed to read userPresetTasks for user ${uid}:`, err);
  }

  const profileKey = (profileToRoutineMap as any)[userData.profile || 'General'] || 'General';
  const template = defaultRoutines.routines[profileKey as keyof typeof defaultRoutines.routines] || defaultRoutines.routines.General || [];
  return buildCategorizedSchedule(
    template.map((t, idx) => ({ name: t.name, category: t.category || 'General', duration: Math.max(1, Number(t.duration) || 15), startTime: t.startTime, order: idx }))
  );
}

function isAuthorizedCronRequest(req: Request): { ok: boolean; status?: number; reason?: string } {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret) {
    return process.env.NODE_ENV === 'production' ? { ok: false, status: 500, reason: 'CRON_SECRET is not configured on the server.' } : { ok: true };
  }
  const url = new URL(req.url);
  if (
    req.headers.get('authorization')?.trim() === `Bearer ${configuredSecret}` ||
    req.headers.get('x-cron-secret')?.trim() === configuredSecret ||
    url.searchParams.get('secret')?.trim() === configuredSecret
  ) return { ok: true };
  return { ok: false, status: 401, reason: 'Unauthorized' };
}

export async function GET(req: Request) {
  const authCheck = isAuthorizedCronRequest(req);
  if (!authCheck.ok) return NextResponse.json({ error: authCheck.reason || 'Unauthorized' }, { status: authCheck.status || 401 });

  try {
    const verify = await verifyFirebaseAdminAccess();
    if (!verify.ok || !verify.oauthVerified) {
      return NextResponse.json(
        { error: verify.oauthError || verify.error || 'Firebase admin credential verification failed', diagnosisCode: verify.diagnosisCode, configuredProjectId: verify.configuredProjectId, configuredClientEmailMasked: verify.configuredClientEmailMasked },
        { status: 500 }
      );
    }

    const db = admin.firestore();
    const now = new Date();
    const results: any[] = [];
    const errorsSample: string[] = [];
    let usersScanned = 0, usersWithTokens = 0, activeSessionsScanned = 0, totalSent = 0, totalFailed = 0;

    const recordSend = (res: { successCount: number; failureCount: number; errors: string[] }) => {
      totalSent += res.successCount;
      totalFailed += res.failureCount;
      if (res.errors.length > 0 && errorsSample.length < 10) errorsSample.push(...res.errors.slice(0, 2));
      return res.successCount > 0;
    };

    try {
      const activeSessionsSnap = await db.collection('active_sessions').get();
      activeSessionsScanned = activeSessionsSnap.size;
      for (const sessionDoc of activeSessionsSnap.docs) {
        const s = sessionDoc.data();
        if (s.status !== 'running' || s.notified === true) continue;
        const startedMs = s.startedAt?.toMillis ? s.startedAt.toMillis() : s.startedAt ? new Date(s.startedAt).getTime() : 0;
        const expectedEnd = typeof s.expectedEndTime === 'number' ? s.expectedEndTime : startedMs + (s.durationMillis || 25 * 60 * 1000);
        if (expectedEnd <= 0 || now.getTime() < expectedEnd) continue;

        const userDoc = await db.collection('users').doc(sessionDoc.id).get();
        if (!userDoc.exists) continue;
        const uData = userDoc.data() as UserProfile & { fcmToken?: string };
        const tokens = getUserTokens(uData);
        if (tokens.length === 0) {
          await sessionDoc.ref.update({ status: 'finished', updatedAt: admin.firestore.FieldValue.serverTimestamp() });
          continue;
        }
        const taskTitle = (await decryptText(s.currentTaskId, sessionDoc.id)) || 'Focus Session';
        const sent = recordSend(
          await sendWebPush(userDoc.ref, tokens, {
            title: '🎉 Session Complete!', body: `Time's up! You've finished: ${taskTitle}. Great work!`,
            url: '/timer?from_notification=true', type: 'TIMER', tag: 'timer-done', extraData: { taskName: taskTitle },
          }, uData.fcmToken)
        );
        if (sent || now.getTime() - expectedEnd > 15 * 60 * 1000) {
          await sessionDoc.ref.update({ notified: sent, status: 'finished', updatedAt: admin.firestore.FieldValue.serverTimestamp() });
          if (sent) results.push({ uid: sessionDoc.id, type: 'timer_complete', taskName: taskTitle });
        }
      }
    } catch (sessionErr: any) {
      errorsSample.push(`active_sessions: ${sessionErr?.message || String(sessionErr)}`);
    }

    const usersSnap = await db.collection('users').get();
    usersScanned = usersSnap.size;

    for (const userDoc of usersSnap.docs) {
      const uid = userDoc.id;
      const userData = userDoc.data() as UserProfile & { fcmToken?: string; lastRoutineNudge?: any; activeRoutineProfileId?: string };
      const { notificationSettings, reformerPreference } = userData;
      const userTokens = getUserTokens(userData);
      if (userTokens.length === 0) continue;
      usersWithTokens++;

      const { timeZone, todayStr, hour: userLocalHour, minutesOfDay: currentMinutesOfDay } = resolveUserLocalTime(now, userData);
      const notifiedTodayMap = { ...((userData as any).notifiedRoutineTasks?.[todayStr] || {}) };
      const notifiedSystemMap = { ...((userData as any).notifiedSystemNudges?.[todayStr] || {}) };

      let completedTasksCache: admin.firestore.QuerySnapshot | null = null;
      const getCompletedTasks = async () => (completedTasksCache ??= await db.collection('users').doc(uid).collection('tasks').where('completed', '==', true).get());

      const sendSystemNudge = async (slotKey: string, payload: PushPayload, meta: Record<string, any>) => {
        if (notifiedSystemMap[slotKey]) return;
        const sendRes = await sendWebPush(userDoc.ref, userTokens, payload, userData.fcmToken);
        if (recordSend(sendRes)) {
          await userDoc.ref.update({ [`notifiedSystemNudges.${todayStr}.${slotKey}`]: true });
          notifiedSystemMap[slotKey] = true;
          results.push({ uid, ...meta });
        }
      };

      if (notificationSettings?.routineNudges !== false && notificationSettings?.taskReminders !== false) {
        try {
          const activeSnap = await db.collection('active_sessions').doc(uid).get();
          const aData = activeSnap.data();
          const isFocusing = activeSnap.exists && aData?.status === 'running' && ((typeof aData?.expectedEndTime === 'number' ? aData.expectedEndTime : 0) === 0 || aData!.expectedEndTime > now.getTime());
          if (!isFocusing) {
            const routineTasks = await resolveUserRoutineTasks(uid, userData, db);
            const completedSnap = await getCompletedTasks();
            const completedNames = new Set<string>();
            for (const tDoc of completedSnap.docs) {
              const tData = tDoc.data();
              if (formatDateInTimeZone(tData.createdAt, timeZone) === todayStr) {
                completedNames.add((await decryptText(tData.name, uid)).toLowerCase().trim());
              }
            }
            for (const task of routineTasks) {
              const diff = task.startMinutes - currentMinutesOfDay;
              const slug = task.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
              if (diff < -15 || diff > 15 || notifiedTodayMap[slug] === true || completedNames.has(task.name.toLowerCase().trim())) continue;
              const sent = recordSend(
                await sendWebPush(userDoc.ref, userTokens, {
                  title: `⏰ Scheduled Task: ${task.name}`,
                  body: `Ready for "${task.name}" (${task.duration}m)? Scheduled for ${task.startTime}. Tap to start focusing!`,
                  url: `/timer?task=${encodeURIComponent(task.name)}&duration=${task.duration}&category=${encodeURIComponent(task.category)}&autoStart=true`,
                  type: 'ROUTINE_TASK', tag: `routine-${slug}`,
                  extraData: { category: task.category, taskName: task.name, startTime: task.startTime, duration: task.duration.toString() },
                }, userData.fcmToken)
              );
              if (sent) {
                await userDoc.ref.update({
                  [`notifiedRoutineTasks.${todayStr}.${slug}`]: true,
                  lastRoutineNudge: { block: task.category, taskName: task.name, date: todayStr, timestamp: admin.firestore.FieldValue.serverTimestamp() },
                });
                results.push({ uid, type: 'routine_task_nudge', taskName: task.name, startTime: task.startTime, category: task.category });
                notifiedTodayMap[slug] = true;
              }
            }
          }
        } catch (err: any) {
          if (errorsSample.length < 10) errorsSample.push(`routine(${uid}): ${err?.message || String(err)}`);
        }
      }

      if (notificationSettings?.taskReminders !== false) {
        try {
          const eventsSnap = await db.collection('users').doc(uid).collection('userEvents').get();
          for (const eventDoc of eventsSnap.docs) {
            const ev = eventDoc.data();
            if (!ev.date) continue;
            const evDate = ev.date?.toDate ? ev.date.toDate() : new Date(ev.date);
            if (isNaN(evDate.getTime())) continue;
            const diffMins = (evDate.getTime() - now.getTime()) / 60000;
            const lastMs = ev.lastNotifiedAt?.toDate ? ev.lastNotifiedAt.toDate().getTime() : ev.lastNotifiedAt ? new Date(ev.lastNotifiedAt).getTime() : 0;
            if (diffMins < -15 || diffMins > 30 || now.getTime() - lastMs < 3600000) continue;

            const plainName = await decryptText(ev.name, uid);
            const dur = ev.duration || 25;
            if (recordSend(await sendWebPush(userDoc.ref, userTokens, {
              title: `📅 Upcoming Task: ${plainName}`,
              body: `Your scheduled task "${plainName}" (${dur} min) starts now! Tap to launch timer.`,
              url: `/timer?task=${encodeURIComponent(plainName)}&duration=${dur}&category=Calendar&autoStart=true`,
              type: 'CALENDAR', tag: `event-${eventDoc.id}`, extraData: { eventId: eventDoc.id },
            }, userData.fcmToken))) {
              await eventDoc.ref.update({ lastNotifiedAt: admin.firestore.FieldValue.serverTimestamp() });
              results.push({ uid, type: 'task_reminder', taskName: plainName });
            }
          }
        } catch (err: any) {
          if (errorsSample.length < 10) errorsSample.push(`calendar(${uid}): ${err?.message || String(err)}`);
        }
      }

      if (notificationSettings?.hydrationReminders && userLocalHour >= 9 && userLocalHour <= 21) {
        const glassNumber = Math.min(5, Math.floor((userLocalHour - 9) / 3) + 1);
        await sendSystemNudge(`hydration_${glassNumber}`, {
          title: '💧 Hydration Goal: 8 Glasses',
          body: `Time for glass #${glassNumber}! Staying hydrated is key to your 8-glass daily discipline.`,
          url: '/', type: 'HYDRATION', tag: 'hydration-reminder',
        }, { type: 'hydration', glassNumber });
      }

      if (userLocalHour >= 7 && userLocalHour <= 9) {
        await sendSystemNudge('movers_morning', {
          title: '🌅 MOVERS: Morning Primer',
          body: 'Start your M-O-V-E sequence: Meditation, Oxygenation, Visualization, and Exercise.',
          url: '/routine', type: 'MOVERS_MORNING', tag: 'movers-morning',
        }, { type: 'movers_morning' });
      }

      if (userLocalHour >= 21 && userLocalHour <= 23) {
        await sendSystemNudge('movers_evening', {
          title: '🌙 MOVERS: Evening Protocol',
          body: reformerPreference === 'evening_restorer'
            ? 'Time for your Evening Restorer: Meditation, Oxygenation, Visualization, Reading, and Scribing.'
            : 'Wind down with your Reading (R) and Scribing (S) protocol.',
          url: '/routine', type: 'MOVERS_EVENING', tag: 'movers-evening',
        }, { type: 'movers_evening' });
      }

      if (notificationSettings?.streakExpiryWarning && userLocalHour >= 20 && userLocalHour <= 22 && !notifiedSystemMap.streak_warning) {
        const hasToday = (await getCompletedTasks()).docs.some((d) => formatDateInTimeZone(d.data().createdAt, timeZone) === todayStr);
        if (!hasToday) {
          await sendSystemNudge('streak_warning', {
            title: '🔥 Streak at Risk!',
            body: "You haven't completed any tasks today. Complete one now to save your streak!",
            url: '/', type: 'STREAK_WARNING', tag: 'streak-warning',
          }, { type: 'streak_warning' });
        }
      }

      if (notificationSettings?.dailySummary && userLocalHour >= 8 && userLocalHour <= 10) {
        await sendSystemNudge('daily_summary', {
          title: '📊 Your Morning Briefing',
          body: 'Ready for a productive day? Your routine is waiting for you in DeadlinesMet.',
          url: '/', type: 'DAILY_SUMMARY', tag: 'daily-summary',
        }, { type: 'daily_summary' });
      }
    }

    return NextResponse.json({
      success: true, usersScanned, usersWithTokens, activeSessionsScanned, processed: results.length, totalSent, totalFailed, details: results,
      ...(errorsSample.length > 0 ? { errorsSample } : {}),
    });
  } catch (error: any) {
    console.error('Cron Error:', error);
    return NextResponse.json({ error: error?.message || 'Internal error' }, { status: 500 });
  }
}
