const http = require("http");
const fs = require("fs");
const path = require("path");
const webpush = require("web-push");

const PORT = Number(process.env.PORT) || 4173;
const HOST = process.env.HOST || "0.0.0.0";
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const VAPID_FILE = path.join(DATA_DIR, "vapid.json");
const SUBS_FILE = path.join(DATA_DIR, "subscriptions.json");

const PUBLIC_FILES = new Set([
  "index.html",
  "styles.css",
  "app.js",
  "sw.js",
  "manifest.webmanifest",
  "icon-180.png",
  "icon-192.png",
  "icon-512.png",
  "school-logo.jpg",
]);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

const WEEKDAY_MAP = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function writeJsonAtomic(filePath, data) {
  ensureDataDir();
  const tmpFile = `${filePath}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpFile, filePath);
}

function loadOrCreateVapidKeys() {
  ensureDataDir();
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return {
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKey: process.env.VAPID_PRIVATE_KEY,
    };
  }
  if (fs.existsSync(VAPID_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE, "utf8"));
      if (parsed.publicKey && parsed.privateKey) return parsed;
    } catch {
      // Regenerate below if corrupted
    }
  }
  const keys = webpush.generateVAPIDKeys();
  writeJsonAtomic(VAPID_FILE, keys);
  return keys;
}

function loadSubscriptions() {
  ensureDataDir();
  if (!fs.existsSync(SUBS_FILE)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(SUBS_FILE, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveSubscriptions(subs) {
  writeJsonAtomic(SUBS_FILE, subs);
}

const vapidKeys = loadOrCreateVapidKeys();
webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || "mailto:teacher-alarm@example.com",
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

let subscriptions = loadSubscriptions();

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 64) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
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
  };
}

let schedulerRunning = false;

async function runPushScheduler() {
  if (schedulerRunning) return;
  schedulerRunning = true;

  try {
    let changed = false;
    const entries = Object.entries(subscriptions);

    for (const [endpoint, entry] of entries) {
      if (!entry || !entry.active || !entry.subscription) continue;

      const zoned = getZonedNowParts(entry.timeZone || "Asia/Riyadh");

      // التحقق من المهمة الخاصة أولاً (تعمل في أي يوم طالما مفعّلة)
      if (
        entry.customTask &&
        entry.customTask.enabled &&
        entry.customTask.time === zoned.hhmm &&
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
        } catch (err) {
          if (err && (err.statusCode === 404 || err.statusCode === 410)) {
            delete subscriptions[endpoint];
            changed = true;
            continue;
          }
        }
      }

      // استبعاد الجمعة (5) والسبت (6) تلقائياً للحصص الدراسية
      if (zoned.dayIndex < 0 || zoned.dayIndex > 4) continue;
      if (!entry.enabledDays?.[zoned.dayIndex]) continue;

      if (!entry.firedLog || typeof entry.firedLog !== "object") {
        entry.firedLog = {};
      }

      // تنظيف سجلات الأيام السابقة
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
        // فحص تخصيص اليوم لهذه الحصة إن وُجد
        if (period.days && period.days[zoned.dayIndex] === false) continue;

        const pidStr = String(period.id);

        // 1) التنبيه الأساسي عند موعد الحصة
        if (period.time === zoned.hhmm && entry.firedLog[pidStr] !== zoned.dateKey) {
          entry.firedLog[pidStr] = zoned.dateKey;
          changed = true;

          const payload = JSON.stringify({
            title: "منبّه المعلمة",
            body: `حان وقت تحضير الطالبات للحصة ${period.ordinal}`,
            tag: `period-${period.id}`,
            periodId: period.id,
          });

          try {
            await webpush.sendNotification(entry.subscription, payload);
          } catch (err) {
            if (err && (err.statusCode === 404 || err.statusCode === 410)) {
              delete subscriptions[endpoint];
              changed = true;
              break;
            }
          }
        }

        // 2) التذكير التأكيدي اللطيف إذا لم يُؤشَّر «تم التحضير»
        if (followUp.enabled && !attendedToday[pidStr]) {
          const followUpTime = addMinutesToTimeString(period.time, followUp.delayMinutes);
          const followKey = `followup-${pidStr}`;
          if (
            followUpTime &&
            followUpTime === zoned.hhmm &&
            entry.firedLog[followKey] !== zoned.dateKey
          ) {
            entry.firedLog[followKey] = zoned.dateKey;
            changed = true;

            const followPayload = JSON.stringify({
              title: "تذكير تأكيدي — منبّه المعلمة",
              body: `تذكير لطيف: هل تم رصد تحضير الطالبات للحصة ${period.ordinal}؟`,
              tag: `period-followup-${period.id}`,
              periodId: period.id,
            });

            try {
              await webpush.sendNotification(entry.subscription, followPayload);
            } catch (err) {
              if (err && (err.statusCode === 404 || err.statusCode === 410)) {
                delete subscriptions[endpoint];
                changed = true;
                break;
              }
            }
          }
        }
      }
    }

    if (changed) {
      saveSubscriptions(subscriptions);
    }
  } finally {
    schedulerRunning = false;
  }
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "/").split("?")[0];

  // نقطة فحص صحية لإبقاء الخادم مستيقظاً عبر Cron خارجي وقت الدوام
  if (req.method === "GET" && urlPath === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      uptimeSeconds: Math.floor(process.uptime()),
      activeSubscriptions: Object.keys(subscriptions).length,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  if (req.method === "GET" && urlPath === "/api/vapid-public-key") {
    sendJson(res, 200, { publicKey: vapidKeys.publicKey });
    return;
  }

  if (req.method === "POST" && urlPath === "/api/subscribe") {
    try {
      const body = await readJsonBody(req);
      const sub = body.subscription;
      if (!sub || typeof sub.endpoint !== "string") {
        sendJson(res, 400, { error: "Invalid subscription" });
        return;
      }

      const existing = subscriptions[sub.endpoint];
      const nextPeriods = sanitizePeriods(body.periods);
      subscriptions[sub.endpoint] = {
        subscription: sub,
        periods: nextPeriods,
        enabledDays: sanitizeEnabledDays(body.enabledDays),
        customTask: sanitizeCustomTask(body.customTask, existing?.customTask),
        followUp: sanitizeFollowUp(body.followUp),
        attendedToday: sanitizeAttendedToday(body.attendedToday),
        timeZone: sanitizeTimeZone(body.timeZone),
        active: true,
        updatedAt: new Date().toISOString(),
        firedLog: preserveUnchangedFiredLog(existing?.periods, nextPeriods, existing?.firedLog),
      };
      saveSubscriptions(subscriptions);
      sendJson(res, 200, { ok: true });
    } catch {
      sendJson(res, 400, { error: "Invalid request" });
    }
    return;
  }

  if (req.method === "POST" && urlPath === "/api/schedule") {
    try {
      const body = await readJsonBody(req);
      const endpoint = body.endpoint;
      if (typeof endpoint !== "string" || !subscriptions[endpoint]) {
        sendJson(res, 404, { error: "Subscription not found" });
        return;
      }

      const existing = subscriptions[endpoint];
      const nextPeriods = sanitizePeriods(body.periods);
      existing.firedLog = preserveUnchangedFiredLog(
        existing.periods,
        nextPeriods,
        existing.firedLog
      );
      existing.periods = nextPeriods;
      existing.enabledDays = sanitizeEnabledDays(body.enabledDays);
      existing.customTask = sanitizeCustomTask(body.customTask, existing.customTask);
      existing.followUp = sanitizeFollowUp(body.followUp);
      existing.attendedToday = sanitizeAttendedToday(body.attendedToday);
      existing.timeZone = sanitizeTimeZone(body.timeZone);
      existing.updatedAt = new Date().toISOString();

      saveSubscriptions(subscriptions);
      sendJson(res, 200, { ok: true });
    } catch {
      sendJson(res, 400, { error: "Invalid request" });
    }
    return;
  }

  if (req.method === "POST" && urlPath === "/api/unsubscribe") {
    try {
      const body = await readJsonBody(req);
      const endpoint = body.endpoint;
      if (typeof endpoint === "string" && subscriptions[endpoint]) {
        delete subscriptions[endpoint];
        saveSubscriptions(subscriptions);
      }
      sendJson(res, 200, { ok: true });
    } catch {
      sendJson(res, 400, { error: "Invalid request" });
    }
    return;
  }

  // Static public files
  const relPath = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  if (!PUBLIC_FILES.has(relPath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const filePath = path.join(ROOT_DIR, relPath);
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    };
    if (relPath === "sw.js") {
      headers["Service-Worker-Allowed"] = "/";
      headers["Cache-Control"] = "no-cache";
    }
    res.writeHead(200, headers);
    res.end(data);
  });
});

setInterval(runPushScheduler, 10000);

server.listen(PORT, HOST, () => {
  console.log(`Server listening at http://127.0.0.1:${PORT}`);
});
