const crypto = require("crypto");
const webpush = require("web-push");
const { getStore } = require("@netlify/blobs");

const STORE_NAME = "munabbih-almuallima-store";
const VAPID_KEY = "config/vapid";
const SUB_PREFIX = "subs/";

const WEEKDAY_MAP = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function getAppStore() {
  return getStore({ name: STORE_NAME, consistency: "strong" });
}

function endpointToBlobKey(endpoint) {
  const hash = crypto.createHash("sha256").update(String(endpoint)).digest("hex");
  return `${SUB_PREFIX}${hash}`;
}

async function getOrCreateVapidKeys() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return {
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKey: process.env.VAPID_PRIVATE_KEY,
    };
  }

  const store = getAppStore();
  const existing = await store.get(VAPID_KEY, { type: "json" });
  if (existing && existing.publicKey && existing.privateKey) {
    return existing;
  }

  const generated = webpush.generateVAPIDKeys();
  await store.setJSON(VAPID_KEY, generated);
  return generated;
}

async function configureWebPush() {
  const keys = await getOrCreateVapidKeys();
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:teacher-alarm@example.com",
    keys.publicKey,
    keys.privateKey
  );
  return keys;
}

function sanitizePeriodDays(days) {
  const result = {};
  for (let i = 0; i <= 4; i += 1) {
    result[i] = typeof days?.[i] === "boolean" ? days[i] : true;
  }
  return result;
}

function sanitizePeriods(periods) {
  if (!Array.isArray(periods)) return [];
  return periods
    .filter(
      (p) =>
        p &&
        typeof p.id === "number" &&
        typeof p.ordinal === "string" &&
        typeof p.time === "string" &&
        /^\d{2}:\d{2}$/.test(p.time)
    )
    .map((p) => ({
      id: p.id,
      ordinal: p.ordinal,
      time: p.time,
      enabled: Boolean(p.enabled),
      days: sanitizePeriodDays(p.days),
    }));
}

function sanitizeEnabledDays(days) {
  const result = {};
  for (let i = 0; i <= 4; i += 1) {
    result[i] = typeof days?.[i] === "boolean" ? days[i] : true;
  }
  return result;
}

function sanitizeFollowUp(followUp) {
  if (!followUp || typeof followUp !== "object") {
    return { enabled: false, delayMinutes: 10 };
  }
  const delay = Number(followUp.delayMinutes);
  const cleanDelay = [5, 10, 15].includes(delay) ? delay : 10;
  return {
    enabled: Boolean(followUp.enabled),
    delayMinutes: cleanDelay,
  };
}

function sanitizeAttendedToday(attended) {
  if (!attended || typeof attended !== "object") {
    return { date: "", periods: {} };
  }
  const date = typeof attended.date === "string" ? attended.date.slice(0, 16) : "";
  const periods = {};
  if (attended.periods && typeof attended.periods === "object") {
    for (const [k, v] of Object.entries(attended.periods)) {
      if (v) periods[String(k)] = true;
    }
  }
  return { date, periods };
}

function sanitizeTimeZone(tz) {
  if (typeof tz !== "string" || !tz) return "Asia/Riyadh";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(new Date());
    return tz;
  } catch {
    return "Asia/Riyadh";
  }
}

function sanitizeCustomTask(task, previousTask = null) {
  if (!task || typeof task !== "object") {
    return { title: "", time: "", enabled: false, firedDate: "" };
  }
  const cleanTitle = typeof task.title === "string" ? task.title.trim().slice(0, 120) : "";
  const cleanTime = typeof task.time === "string" && /^\d{2}:\d{2}$/.test(task.time) ? task.time : "";
  const enabled = Boolean(task.enabled && cleanTime);
  const keepFired =
    previousTask && previousTask.time === cleanTime && previousTask.enabled === enabled
      ? previousTask.firedDate || ""
      : "";
  return {
    title: cleanTitle,
    time: cleanTime,
    enabled,
    firedDate: keepFired,
  };
}

function addMinutesToTimeString(timeStr, addMin) {
  const [hStr, mStr] = timeStr.split(":");
  const total = Number(hStr) * 60 + Number(mStr) + addMin;
  if (total < 0 || total >= 1440) return null;
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function preserveUnchangedFiredLog(prevPeriods = [], nextPeriods = [], prevFiredLog = {}) {
  if (!prevFiredLog || typeof prevFiredLog !== "object") return {};
  const prevMap = new Map();
  for (const p of prevPeriods) {
    prevMap.set(String(p.id), p);
  }
  const nextLog = {};
  for (const p of nextPeriods) {
    const key = String(p.id);
    const oldP = prevMap.get(key);
    if (oldP && oldP.time === p.time && oldP.enabled === p.enabled) {
      if (prevFiredLog[key]) nextLog[key] = prevFiredLog[key];
      if (prevFiredLog[`followup-${key}`]) {
        nextLog[`followup-${key}`] = prevFiredLog[`followup-${key}`];
      }
    }
  }
  return nextLog;
}

function getZonedNowParts(timeZone) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(new Date());
  const map = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  const hour = map.hour === "24" ? "00" : map.hour;
  return {
    dayIndex: WEEKDAY_MAP[map.weekday] ?? -1,
    dateKey: `${map.year}-${map.month}-${map.day}`,
    hhmm: `${hour}:${map.minute}`,
    minutesOfDay: Number(hour) * 60 + Number(map.minute),
  };
}

function parseTimeToMinutes(hhmm) {
  if (typeof hhmm !== "string" || !/^\d{2}:\d{2}$/.test(hhmm)) return -1;
  const [h, m] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
}

// نافذة مرنة دقيقتين (0 أو 1 دقيقة) تحسباً لأي إزاحة ثوانٍ في Cron السحابي
function isTimeDueNow(targetHhmm, currentMinutesOfDay) {
  const targetMin = parseTimeToMinutes(targetHhmm);
  if (targetMin < 0) return false;
  const diff = currentMinutesOfDay - targetMin;
  return diff >= 0 && diff <= 1;
}

async function runCloudPushDispatch() {
  await configureWebPush();
  const store = getAppStore();
  const { blobs } = await store.list({ prefix: SUB_PREFIX });

  let sentCount = 0;
  let removedCount = 0;

  for (const blobItem of blobs || []) {
    const entry = await store.get(blobItem.key, { type: "json" });
    if (!entry || !entry.active || !entry.subscription) continue;

    let changed = false;
    let deleted = false;
    const zoned = getZonedNowParts(entry.timeZone || "Asia/Riyadh");

    // 1) المهمة الخاصة
    if (
      entry.customTask &&
      entry.customTask.enabled &&
      isTimeDueNow(entry.customTask.time, zoned.minutesOfDay) &&
      entry.customTask.firedDate !== zoned.dateKey
    ) {
      entry.customTask.firedDate = zoned.dateKey;
      changed = true;

      const taskBody = entry.customTask.title
        ? `تذكير بالمهمة الخاصة: ${entry.customTask.title}`
        : "حان وقت المهمة الخاصة";

      try {
        await webpush.sendNotification(
          entry.subscription,
          JSON.stringify({
            title: "منبّه المعلمة — مهمة خاصة",
            body: taskBody,
            tag: "custom-task",
          })
        );
        sentCount += 1;
      } catch (err) {
        if (err && (err.statusCode === 404 || err.statusCode === 410)) {
          await store.delete(blobItem.key);
          removedCount += 1;
          continue;
        }
      }
    }

    // 2) الحصص الدراسية (الأحد 0 إلى الخميس 4 فقط)
    if (zoned.dayIndex >= 0 && zoned.dayIndex <= 4 && entry.enabledDays?.[zoned.dayIndex]) {
      if (!entry.firedLog || typeof entry.firedLog !== "object") {
        entry.firedLog = {};
      }

      for (const [pid, dKey] of Object.entries(entry.firedLog)) {
        if (dKey !== zoned.dateKey) {
          delete entry.firedLog[pid];
          changed = true;
        }
      }

      const followUp = sanitizeFollowUp(entry.followUp);
      const attendedToday =
        entry.attendedToday?.date === zoned.dateKey ? entry.attendedToday.periods || {} : {};

      for (const period of entry.periods || []) {
        if (!period.enabled) continue;
        if (period.days && period.days[zoned.dayIndex] === false) continue;

        const pidStr = String(period.id);

        // التنبيه الأساسي
        if (
          isTimeDueNow(period.time, zoned.minutesOfDay) &&
          entry.firedLog[pidStr] !== zoned.dateKey
        ) {
          entry.firedLog[pidStr] = zoned.dateKey;
          changed = true;

          try {
            await webpush.sendNotification(
              entry.subscription,
              JSON.stringify({
                title: "منبّه المعلمة",
                body: `حان وقت تحضير الطالبات للحصة ${period.ordinal}`,
                tag: `period-${period.id}`,
                periodId: period.id,
              })
            );
            sentCount += 1;
          } catch (err) {
            if (err && (err.statusCode === 404 || err.statusCode === 410)) {
              await store.delete(blobItem.key);
              removedCount += 1;
              deleted = true;
              break;
            }
          }
        }

        // التذكير التأكيدي
        if (!deleted && followUp.enabled && !attendedToday[pidStr]) {
          const followUpTime = addMinutesToTimeString(period.time, followUp.delayMinutes);
          const followKey = `followup-${pidStr}`;
          if (
            followUpTime &&
            isTimeDueNow(followUpTime, zoned.minutesOfDay) &&
            entry.firedLog[followKey] !== zoned.dateKey
          ) {
            entry.firedLog[followKey] = zoned.dateKey;
            changed = true;

            try {
              await webpush.sendNotification(
                entry.subscription,
                JSON.stringify({
                  title: "تذكير تأكيدي — منبّه المعلمة",
                  body: `تذكير لطيف: هل تم رصد تحضير الطالبات للحصة ${period.ordinal}؟`,
                  tag: `period-followup-${period.id}`,
                  periodId: period.id,
                })
              );
              sentCount += 1;
            } catch (err) {
              if (err && (err.statusCode === 404 || err.statusCode === 410)) {
                await store.delete(blobItem.key);
                removedCount += 1;
                deleted = true;
                break;
              }
            }
          }
        }
      }
    }

    if (changed && !deleted) {
      await store.setJSON(blobItem.key, entry);
    }
  }

  return { checkedCount: (blobs || []).length, sentCount, removedCount };
}

module.exports = {
  getAppStore,
  SUB_PREFIX,
  endpointToBlobKey,
  getOrCreateVapidKeys,
  configureWebPush,
  sanitizePeriods,
  sanitizeEnabledDays,
  sanitizeFollowUp,
  sanitizeAttendedToday,
  sanitizeTimeZone,
  sanitizeCustomTask,
  preserveUnchangedFiredLog,
  runCloudPushDispatch,
};
