(() => {
  "use strict";

  const STORAGE_KEY = "munabbih_almuallima_settings_v6";
  const LEGACY_STORAGE_KEYS = [
    "munabbih_almuallima_settings_v5",
    "munabbih_almuallima_settings_v4",
  ];
  const GUIDE_DISMISSED_KEY = "munabbih_mobile_guide_dismissed_v1";
  const MADRASATI_URL = "https://schools.madrasati.sa/";

  const SCHEDULE_PRESETS = {
    summer: {
      label: "الدوام الصيفي",
      times: ["07:05", "07:50", "08:35", "09:45", "10:30", "11:15", "12:15"],
    },
    winter: {
      label: "الدوام الشتوي",
      times: ["07:35", "08:20", "09:05", "10:15", "11:00", "11:45", "12:35"],
    },
    ramadan: {
      label: "دوام رمضان",
      times: ["09:05", "09:40", "10:15", "10:50", "11:35", "12:10", "12:45"],
    },
  };

  function createAllWorkDaysMap(defaultVal = true) {
    return { 0: defaultVal, 1: defaultVal, 2: defaultVal, 3: defaultVal, 4: defaultVal };
  }

  const DEFAULT_PERIODS = [
    { id: 1, ordinal: "الأولى", time: "07:05", enabled: true, days: createAllWorkDaysMap(true) },
    { id: 2, ordinal: "الثانية", time: "07:50", enabled: true, days: createAllWorkDaysMap(true) },
    { id: 3, ordinal: "الثالثة", time: "08:35", enabled: true, days: createAllWorkDaysMap(true) },
    { id: 4, ordinal: "الرابعة", time: "09:45", enabled: true, days: createAllWorkDaysMap(true) },
    { id: 5, ordinal: "الخامسة", time: "10:30", enabled: true, days: createAllWorkDaysMap(true) },
    { id: 6, ordinal: "السادسة", time: "11:15", enabled: true, days: createAllWorkDaysMap(true) },
    { id: 7, ordinal: "السابعة", time: "12:15", enabled: true, days: createAllWorkDaysMap(true) },
  ];

  // أيام العمل: الأحد (0) إلى الخميس (4) فقط — الجمعة (5) والسبت (6) مستبعدتان تلقائياً
  const WORK_DAYS = [
    { dayIndex: 0, name: "الأحد", shortName: "أحد", icsCode: "SU" },
    { dayIndex: 1, name: "الإثنين", shortName: "إثنين", icsCode: "MO" },
    { dayIndex: 2, name: "الثلاثاء", shortName: "ثلاثاء", icsCode: "TU" },
    { dayIndex: 3, name: "الأربعاء", shortName: "أربعاء", icsCode: "WE" },
    { dayIndex: 4, name: "الخميس", shortName: "خميس", icsCode: "TH" },
  ];

  const ALL_DAY_NAMES = [
    "الأحد",
    "الإثنين",
    "الثلاثاء",
    "الأربعاء",
    "الخميس",
    "الجمعة",
    "السبت",
  ];

  const DEFAULT_STATE = {
    alertsActive: false,
    activePreset: "summer",
    periods: DEFAULT_PERIODS.map((p) => ({ ...p, days: { ...p.days } })),
    enabledDays: createAllWorkDaysMap(true),
    followUp: {
      enabled: true,
      delayMinutes: 10,
    },
    wakeLockWanted: false,
    firedLog: {},
    attendedToday: {
      date: "",
      periods: {},
    },
    customTask: {
      title: "",
      time: "",
      enabled: false,
      firedDate: "",
    },
  };

  // DOM References
  const el = {
    alarmStateBadge: document.getElementById("alarmStateBadge"),
    alarmStateText: document.getElementById("alarmStateText"),
    notifPermBadge: document.getElementById("notifPermBadge"),
    notifPermText: document.getElementById("notifPermText"),
    mobileGuideBanner: document.getElementById("mobileGuideBanner"),
    mobileGuideBadge: document.getElementById("mobileGuideBadge"),
    mobileGuideTitle: document.getElementById("mobileGuideTitle"),
    mobileGuideSteps: document.getElementById("mobileGuideSteps"),
    guideExportCalendarBtn: document.getElementById("guideExportCalendarBtn"),
    dismissGuideBtn: document.getElementById("dismissGuideBtn"),
    activeAlertBanner: document.getElementById("activeAlertBanner"),
    activeAlertMessage: document.getElementById("activeAlertMessage"),
    activeAlertSubtext: document.getElementById("activeAlertSubtext"),
    dismissAlertBtn: document.getElementById("dismissAlertBtn"),
    alertModalOverlay: document.getElementById("alertModalOverlay"),
    modalAlertTag: document.getElementById("modalAlertTag"),
    modalAlertMessage: document.getElementById("modalAlertMessage"),
    modalAlertSubtext: document.getElementById("modalAlertSubtext"),
    closeModalBtn: document.getElementById("closeModalBtn"),
    currentTimeDisplay: document.getElementById("currentTimeDisplay"),
    currentPeriodAmPm: document.getElementById("currentPeriodAmPm"),
    currentDateDisplay: document.getElementById("currentDateDisplay"),
    nextPeriodTitle: document.getElementById("nextPeriodTitle"),
    countdownDisplay: document.getElementById("countdownDisplay"),
    nextPeriodSubtitle: document.getElementById("nextPeriodSubtitle"),
    activateBtn: document.getElementById("activateBtn"),
    exportCalendarBtn: document.getElementById("exportCalendarBtn"),
    installPwaBtn: document.getElementById("installPwaBtn"),
    testSoundBtn: document.getElementById("testSoundBtn"),
    stopAlertsBtn: document.getElementById("stopAlertsBtn"),
    controlFeedback: document.getElementById("controlFeedback"),
    periodsList: document.getElementById("periodsList"),
    presetChips: document.querySelectorAll(".preset-chip"),
    followUpEnabled: document.getElementById("followUpEnabled"),
    delayChips: document.querySelectorAll(".delay-chip"),
    wakeLockToggle: document.getElementById("wakeLockToggle"),
    wakeLockDesc: document.getElementById("wakeLockDesc"),
    daysGrid: document.getElementById("daysGrid"),
    resetDefaultsBtn: document.getElementById("resetDefaultsBtn"),
    customTaskEnabled: document.getElementById("customTaskEnabled"),
    customTaskTitle: document.getElementById("customTaskTitle"),
    customTaskTime: document.getElementById("customTaskTime"),
    customTaskReadableTime: document.getElementById("customTaskReadableTime"),
    customTaskStatus: document.getElementById("customTaskStatus"),
    quickChips: document.querySelectorAll(".quick-chip"),
  };

  let state = loadState();
  let swRegistration = null;
  let deferredInstallPrompt = null;
  let wakeLockSentinel = null;
  let audioCtx = null;
  let activeChimeTimer = null;
  let activeOscillators = [];
  let activeAlertPeriodId = null;
  let bellAudioElement = null;
  let bellAudioUrl = null;
  let silentAudioUrl = null;
  let audioUnlocked = false;

  // ---------- Storage ----------
  function sanitizePeriodDaysObj(daysObj) {
    const clean = {};
    for (const day of WORK_DAYS) {
      clean[day.dayIndex] =
        typeof daysObj?.[day.dayIndex] === "boolean" ? daysObj[day.dayIndex] : true;
    }
    return clean;
  }

  function loadState() {
    try {
      let raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        for (const legacyKey of LEGACY_STORAGE_KEYS) {
          const candidate = localStorage.getItem(legacyKey);
          if (candidate) {
            raw = candidate;
            break;
          }
        }
      }
      if (!raw) {
        return structuredCloneCompat(DEFAULT_STATE);
      }

      const parsed = JSON.parse(raw);

      const periods = DEFAULT_PERIODS.map((def) => {
        const saved = Array.isArray(parsed.periods)
          ? parsed.periods.find((item) => item.id === def.id)
          : null;
        return {
          id: def.id,
          ordinal: def.ordinal,
          time: isValidTimeString(saved?.time) ? saved.time : def.time,
          enabled: typeof saved?.enabled === "boolean" ? saved.enabled : def.enabled,
          days: sanitizePeriodDaysObj(saved?.days),
        };
      });

      const enabledDays = {};
      for (const day of WORK_DAYS) {
        enabledDays[day.dayIndex] =
          typeof parsed.enabledDays?.[day.dayIndex] === "boolean"
            ? parsed.enabledDays[day.dayIndex]
            : true;
      }

      const todayKey = getDateKey(new Date());
      const attendedPeriods =
        parsed.attendedToday?.date === todayKey &&
        parsed.attendedToday?.periods &&
        typeof parsed.attendedToday.periods === "object"
          ? parsed.attendedToday.periods
          : {};

      const delayMin = Number(parsed.followUp?.delayMinutes);

      return {
        alertsActive: Boolean(parsed.alertsActive),
        activePreset: typeof parsed.activePreset === "string" ? parsed.activePreset : "custom",
        periods,
        enabledDays,
        followUp: {
          enabled:
            typeof parsed.followUp?.enabled === "boolean" ? parsed.followUp.enabled : true,
          delayMinutes: [5, 10, 15].includes(delayMin) ? delayMin : 10,
        },
        wakeLockWanted: Boolean(parsed.wakeLockWanted),
        firedLog: parsed.firedLog && typeof parsed.firedLog === "object" ? parsed.firedLog : {},
        attendedToday: {
          date: todayKey,
          periods: attendedPeriods,
        },
        customTask: {
          title: typeof parsed.customTask?.title === "string" ? parsed.customTask.title : "",
          time: isValidTimeString(parsed.customTask?.time) ? parsed.customTask.time : "",
          enabled: Boolean(parsed.customTask?.enabled),
          firedDate:
            typeof parsed.customTask?.firedDate === "string" ? parsed.customTask.firedDate : "",
        },
      };
    } catch {
      return structuredCloneCompat(DEFAULT_STATE);
    }
  }

  function saveState() {
    try {
      pruneOldFiredLog();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // تجاهل أخطاء مساحة التخزين في التصفح الخاص
    }
  }

  function pruneOldFiredLog() {
    const todayKey = getDateKey(new Date());
    const cleaned = {};
    for (const [k, dateVal] of Object.entries(state.firedLog)) {
      if (dateVal === todayKey) {
        cleaned[k] = dateVal;
      }
    }
    state.firedLog = cleaned;

    if (state.attendedToday?.date !== todayKey) {
      state.attendedToday = { date: todayKey, periods: {} };
    }
  }

  function isPeriodAttendedToday(periodId) {
    const todayKey = getDateKey(new Date());
    if (state.attendedToday?.date !== todayKey) return false;
    return Boolean(state.attendedToday.periods?.[String(periodId)]);
  }

  function setPeriodAttendedToday(periodId, checked) {
    const todayKey = getDateKey(new Date());
    if (state.attendedToday?.date !== todayKey) {
      state.attendedToday = { date: todayKey, periods: {} };
    }
    state.attendedToday.periods[String(periodId)] = Boolean(checked);
    saveState();
    syncScheduleWithServer();
  }

  function structuredCloneCompat(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function isValidTimeString(val) {
    return typeof val === "string" && /^\d{2}:\d{2}$/.test(val);
  }

  function addMinutesToTime(timeStr, minutesToAdd) {
    const { hours, minutes } = parseTimeParts(timeStr);
    const total = hours * 60 + minutes + minutesToAdd;
    if (total < 0 || total >= 1440) return null;
    return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
  }

  // ---------- Mobile Environment Detection (iOS / WhatsApp / Standalone) ----------
  function getMobileEnvironment() {
    const ua = navigator.userAgent || "";
    const isIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    const isInAppBrowser = /WhatsApp|FBAN|FBAV|Instagram|Snapchat|Line|Twitter/i.test(ua);
    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)")?.matches ||
      window.navigator.standalone === true;

    return { isIOS, isAndroid, isInAppBrowser, isStandalone };
  }

  function setupMobileOnboardingBanner() {
    if (!el.mobileGuideBanner) return;
    try {
      if (sessionStorage.getItem(GUIDE_DISMISSED_KEY) === "1") return;
    } catch {
      // ignore
    }

    const env = getMobileEnvironment();

    if (env.isInAppBrowser) {
      el.mobileGuideBadge.textContent = "أنتِ تفتحين الرابط من متصفح داخلي (مثل واتساب)";
      el.mobileGuideTitle.textContent = "افتحي الرابط في متصفح الجوال الأساسي لتعمل الإشعارات";
      el.mobileGuideSteps.textContent = env.isIOS
        ? "1. اضغطي أيقونة فتح في Safari بالأسفل.  2. اضغطي زر المشاركة ثم اختاري «إضافة إلى الشاشة الرئيسية» وافتحي المنبّه من الأيقونة — أو استخدمي زر «إضافة الحصص لتقويم الجوال» بالأسفل مباشرة."
        : "1. اضغطي النقاط الثلاث بالأعلى واختاري «الفتح في Chrome».  2. فعّلي الإشعارات أو ثبّتي التطبيق — أو أضيفي الحصص لتقويم الجوال مباشرة.";
      el.mobileGuideBanner.classList.remove("hidden");
      return;
    }

    if (env.isIOS && !env.isStandalone) {
      el.mobileGuideBadge.textContent = "إرشاد مهم لمستخدمات الآيفون";
      el.mobileGuideTitle.textContent = "لتصلكِ إشعارات الحصص حتى والشاشة مقفلة على الآيفون";
      el.mobileGuideSteps.textContent =
        "1. اضغطي زر المشاركة في أسفل متصفح Safari.  2. اختاري «إضافة إلى الشاشة الرئيسية» (Add to Home Screen) ثم افتحي المنبّه من الأيقونة الجديدة واضغطي تفعيل — أو استخدمي زر تقويم الجوال ليعمل فوراً بدون إنترنت.";
      el.mobileGuideBanner.classList.remove("hidden");
    }
  }

  // ---------- Calendar (.ics) Generator for 100% Offline Native Phone Alarms ----------
  function formatIcsLocalDateTime(date) {
    return (
      `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
      `T${pad2(date.getHours())}${pad2(date.getMinutes())}00`
    );
  }

  function findFirstUpcomingOccurrence(period) {
    const now = new Date();
    const { hours, minutes } = parseTimeParts(period.time);

    for (let offset = 0; offset <= 7; offset += 1) {
      const candidate = new Date(now);
      candidate.setDate(now.getDate() + offset);
      const dayIdx = candidate.getDay();
      if (!isPeriodActiveOnDay(period, dayIdx)) continue;
      candidate.setHours(hours, minutes, 0, 0);
      if (candidate.getTime() > now.getTime() - 3600000) {
        return candidate;
      }
    }
    return null;
  }

  function exportScheduleToPhoneCalendar() {
    const activePeriods = state.periods.filter((p) => p.enabled && isValidTimeString(p.time));
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Munabbih Almuallima//Teacher Attendance Reminder//AR",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:منبّه المعلمة - تحضير الطالبات",
      "X-WR-TIMEZONE:Asia/Riyadh",
    ];

    let addedCount = 0;
    const now = new Date();
    const stamp = formatIcsLocalDateTime(now) + "Z";

    // تضمين المهمة الخاصة أيضاً في تقويم الجوال إذا كانت مفعّلة
    if (state.customTask?.enabled && isValidTimeString(state.customTask.time)) {
      const { hours, minutes } = parseTimeParts(state.customTask.time);
      const taskStart = new Date(now);
      taskStart.setHours(hours, minutes, 0, 0);
      if (taskStart.getTime() <= now.getTime()) {
        taskStart.setDate(taskStart.getDate() + 1);
      }
      const taskEnd = new Date(taskStart.getTime() + 10 * 60000);
      const taskTitle = (state.customTask.title || "").trim() || "مهمة خاصة";
      const taskUid = `munabbih-custom-${formatIcsLocalDateTime(taskStart)}@zainab-school`;

      lines.push(
        "BEGIN:VEVENT",
        `UID:${taskUid}`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${formatIcsLocalDateTime(taskStart)}`,
        `DTEND:${formatIcsLocalDateTime(taskEnd)}`,
        `SUMMARY:تذكير مهمة — ${taskTitle}`,
        `DESCRIPTION:تذكير من منبّه المعلمة: ${taskTitle}`,
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:تذكير بالمهمة الخاصة: ${taskTitle}`,
        "TRIGGER:PT0M",
        "END:VALARM",
        "END:VEVENT"
      );
      addedCount += 1;
    }

    for (const period of activePeriods) {
      const activeDayCodes = WORK_DAYS.filter((d) => isPeriodActiveOnDay(period, d.dayIndex)).map(
        (d) => d.icsCode
      );
      if (activeDayCodes.length === 0) continue;

      const startDate = findFirstUpcomingOccurrence(period);
      if (!startDate) continue;

      const endDate = new Date(startDate.getTime() + 10 * 60000);
      const uid = `munabbih-period-${period.id}-${period.time.replace(":", "")}@zainab-school`;

      lines.push(
        "BEGIN:VEVENT",
        `UID:${uid}`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${formatIcsLocalDateTime(startDate)}`,
        `DTEND:${formatIcsLocalDateTime(endDate)}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${activeDayCodes.join(",")}`,
        `SUMMARY:تحضير الطالبات — الحصة ${period.ordinal}`,
        `DESCRIPTION:تذكير برصد تحضير الطالبات للحصة ${period.ordinal} على منصة مدرستي (${MADRASATI_URL})`,
        `URL:${MADRASATI_URL}`,
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:حان وقت تحضير الطالبات للحصة ${period.ordinal}`,
        "TRIGGER:PT0M",
        "END:VALARM"
      );

      if (state.followUp?.enabled) {
        lines.push(
          "BEGIN:VALARM",
          "ACTION:DISPLAY",
          `DESCRIPTION:تذكير تأكيدي: تحضير الطالبات للحصة ${period.ordinal}`,
          `TRIGGER:PT${state.followUp.delayMinutes || 10}M`,
          "END:VALARM"
        );
      }

      lines.push("END:VEVENT");
      addedCount += 1;
    }

    if (addedCount === 0) {
      el.controlFeedback.textContent =
        "فعّلي حصة واحدة ويوماً واحداً على الأقل قبل تصدير الجدول إلى تقويم الجوال.";
      return;
    }

    lines.push("END:VCALENDAR");
    const icsContent = lines.join("\r\n");
    const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = "munabbih-almuallima.ics";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 5000);

    el.controlFeedback.textContent = `تم تجهيز ملف تقويم الجوال لعدد (${addedCount}) حصص! افتحي الملف الموافق عليه لإضافته لتقويم الآيفون أو الأندرويد ليرن حتى بدون إنترنت.`;
  }

  // ---------- Screen Wake Lock (Keep Screen Awake on Desk) ----------
  async function applyWakeLockState() {
    if (!("wakeLock" in navigator)) {
      if (el.wakeLockToggle) {
        el.wakeLockToggle.checked = false;
        el.wakeLockToggle.disabled = true;
      }
      if (el.wakeLockDesc) {
        el.wakeLockDesc.textContent = "هذا المتصفح لا يدعم خاصية إبقاء الشاشة مضاءة تلقائياً.";
      }
      return;
    }

    if (state.wakeLockWanted && !document.hidden) {
      try {
        if (!wakeLockSentinel) {
          wakeLockSentinel = await navigator.wakeLock.request("screen");
          wakeLockSentinel.addEventListener("release", () => {
            wakeLockSentinel = null;
          });
        }
      } catch {
        // قد يرفض المتصفح إذا كانت البطارية منخفضة جداً
      }
    } else if (!state.wakeLockWanted && wakeLockSentinel) {
      try {
        await wakeLockSentinel.release();
      } catch {
        // ignore
      }
      wakeLockSentinel = null;
    }
  }

  // ---------- Time Formatting ----------
  function pad2(num) {
    return String(num).padStart(2, "0");
  }

  function getDateKey(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function parseTimeParts(timeStr) {
    const [hStr, mStr] = timeStr.split(":");
    return { hours: Number(hStr), minutes: Number(mStr) };
  }

  function format12HourArabic(timeStr) {
    const { hours, minutes } = parseTimeParts(timeStr);
    const suffix = hours < 12 ? "صباحاً" : hours === 12 ? "ظهراً" : "مساءً";
    const hour12 = hours % 12 === 0 ? 12 : hours % 12;
    return `${hour12}:${pad2(minutes)} ${suffix}`;
  }

  function formatCurrentClock(date) {
    const h = date.getHours();
    const m = date.getMinutes();
    const s = date.getSeconds();
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    const suffix = h < 12 ? "صباحاً" : h === 12 ? "ظهراً" : "مساءً";
    return {
      time: `${pad2(hour12)}:${pad2(m)}:${pad2(s)}`,
      suffix,
    };
  }

  function formatArabicDate(date) {
    try {
      return new Intl.DateTimeFormat("ar-SA", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(date);
    } catch {
      const dayName = ALL_DAY_NAMES[date.getDay()];
      return `${dayName} ${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
    }
  }

  function formatDaysArabic(days) {
    if (days === 1) return "يوم واحد";
    if (days === 2) return "يومان";
    if (days >= 3 && days <= 10) return `${days} أيام`;
    return `${days} يوماً`;
  }

  function renderCountdown(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const clockText = `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
    el.countdownDisplay.innerHTML = "";

    if (days > 0) {
      const daysSpan = document.createElement("span");
      daysSpan.className = "countdown-days";
      daysSpan.textContent = `${formatDaysArabic(days)} و`;
      el.countdownDisplay.appendChild(daysSpan);
    }

    const clockSpan = document.createElement("span");
    clockSpan.className = "countdown-clock";
    clockSpan.setAttribute("dir", "ltr");
    clockSpan.textContent = clockText;
    el.countdownDisplay.appendChild(clockSpan);
  }

  // ---------- iOS-Compatible Gentle Bell (HTMLAudio WAV + Web Audio Fallback) ----------
  function encodeWavFromSamples(samples, sampleRate) {
    const dataLength = samples.length * 2;
    const buffer = new ArrayBuffer(44 + dataLength);
    const view = new DataView(buffer);

    function writeAscii(offset, str) {
      for (let i = 0; i < str.length; i += 1) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    }

    writeAscii(0, "RIFF");
    view.setUint32(4, 36 + dataLength, true);
    writeAscii(8, "WAVE");
    writeAscii(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeAscii(36, "data");
    view.setUint32(40, dataLength, true);

    for (let i = 0; i < samples.length; i += 1) {
      const clamped = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    }

    return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
  }

  function getBellWavUrl() {
    if (bellAudioUrl) return bellAudioUrl;
    const sampleRate = 22050;
    const totalDuration = 2.15;
    const totalSamples = Math.floor(sampleRate * totalDuration);
    const samples = new Float32Array(totalSamples);

    // نغمة جرس لطيفة ودافئة (E5 -> G#5 -> B5)
    const notes = [
      { freq: 659.25, start: 0.0, duration: 1.15, amp: 0.34 },
      { freq: 830.61, start: 0.22, duration: 1.25, amp: 0.3 },
      { freq: 987.77, start: 0.44, duration: 1.65, amp: 0.28 },
    ];

    for (const note of notes) {
      const startSample = Math.floor(note.start * sampleRate);
      const lengthSamples = Math.floor(note.duration * sampleRate);
      const attackSamples = Math.floor(0.02 * sampleRate);

      for (let i = 0; i < lengthSamples; i += 1) {
        const idx = startSample + i;
        if (idx >= totalSamples) break;
        const t = i / sampleRate;
        const attack = i < attackSamples ? i / attackSamples : 1;
        const decay = Math.exp((-4.2 * i) / lengthSamples);
        const wave =
          Math.sin(2 * Math.PI * note.freq * t) +
          0.16 * Math.sin(2 * Math.PI * note.freq * 2 * t);
        samples[idx] += wave * note.amp * attack * decay;
      }
    }

    bellAudioUrl = encodeWavFromSamples(samples, sampleRate);
    return bellAudioUrl;
  }

  function getSilentWavUrl() {
    if (silentAudioUrl) return silentAudioUrl;
    const sampleRate = 8000;
    const silentSamples = new Float32Array(Math.floor(sampleRate * 0.05));
    silentAudioUrl = encodeWavFromSamples(silentSamples, sampleRate);
    return silentAudioUrl;
  }

  function getBellAudioElement() {
    if (!bellAudioElement) {
      bellAudioElement = new Audio();
      bellAudioElement.setAttribute("playsinline", "");
      bellAudioElement.preload = "auto";
      bellAudioElement.volume = 1;
      bellAudioElement.src = getBellWavUrl();
    }
    return bellAudioElement;
  }

  function ensureAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state !== "running") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function unlockAudioOnGesture() {
    const ctx = ensureAudioContext();
    if (ctx && !audioUnlocked) {
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
      } catch {
        // تجاهل
      }
    }

    if (!audioUnlocked) {
      try {
        const audio = getBellAudioElement();
        const bellSrc = getBellWavUrl();
        audio.src = getSilentWavUrl();
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === "function") {
          playPromise
            .then(() => {
              audio.pause();
              audio.currentTime = 0;
              audio.src = bellSrc;
              audio.load();
              audioUnlocked = true;
            })
            .catch(() => {
              audio.src = bellSrc;
            });
        } else {
          audio.src = bellSrc;
          audioUnlocked = true;
        }
      } catch {
        // تجاهل
      }
    }
  }

  function stopBellSound() {
    if (activeChimeTimer) {
      clearTimeout(activeChimeTimer);
      activeChimeTimer = null;
    }
    if (bellAudioElement) {
      try {
        bellAudioElement.pause();
        bellAudioElement.currentTime = 0;
      } catch {
        // تجاهل
      }
    }
    activeOscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // تم إيقافه بالفعل
      }
    });
    activeOscillators = [];
  }

  function playWebAudioChime() {
    const ctx = ensureAudioContext();
    if (!ctx) return false;

    const scheduleNotes = () => {
      const now = ctx.currentTime;
      const notes = [
        { freq: 659.25, start: 0, duration: 1.15, gain: 0.22 },
        { freq: 830.61, start: 0.22, duration: 1.25, gain: 0.19 },
        { freq: 987.77, start: 0.44, duration: 1.65, gain: 0.18 },
      ];

      notes.forEach((note) => {
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gainNode = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(note.freq, now + note.start);

        overtone.type = "triangle";
        overtone.frequency.setValueAtTime(note.freq * 2, now + note.start);

        const overtoneGain = ctx.createGain();
        overtoneGain.gain.setValueAtTime(0.08, now + note.start);

        gainNode.gain.setValueAtTime(0.0001, now + note.start);
        gainNode.gain.linearRampToValueAtTime(note.gain, now + note.start + 0.03);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

        osc.connect(gainNode);
        overtone.connect(overtoneGain);
        overtoneGain.connect(gainNode);
        gainNode.connect(ctx.destination);

        osc.start(now + note.start);
        overtone.start(now + note.start);
        osc.stop(now + note.start + note.duration + 0.05);
        overtone.stop(now + note.start + note.duration + 0.05);

        activeOscillators.push(osc, overtone);
      });
    };

    if (ctx.state !== "running") {
      ctx.resume().then(scheduleNotes).catch(() => {});
    } else {
      scheduleNotes();
    }
    return true;
  }

  function playSingleGentleChime() {
    if ("vibrate" in navigator) {
      try {
        navigator.vibrate([260, 120, 260]);
      } catch {
        // ignore
      }
    }
    try {
      const audio = getBellAudioElement();
      const bellSrc = getBellWavUrl();
      if (audio.src !== bellSrc) {
        audio.pause();
        audio.src = bellSrc;
        audio.load();
      }
      audio.volume = 1;
      audio.currentTime = 0;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            audioUnlocked = true;
          })
          .catch(() => {
            playWebAudioChime();
          });
      }
      return true;
    } catch {
      return playWebAudioChime();
    }
  }

  function playAlarmSequence(repeats = 3) {
    stopBellSound();
    let count = 0;

    function triggerNext() {
      if (count >= repeats) {
        activeChimeTimer = null;
        return;
      }
      playSingleGentleChime();
      count += 1;
      if (count < repeats) {
        activeChimeTimer = setTimeout(triggerNext, 2400);
      }
    }

    triggerNext();
  }

  // ---------- Notifications, Service Worker & Web Push ----------
  async function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return null;
    if (window.location.protocol !== "http:" && window.location.protocol !== "https:") return null;

    try {
      swRegistration = await navigator.serviceWorker.register("./sw.js");
      await navigator.serviceWorker.ready;
      return swRegistration;
    } catch {
      swRegistration = null;
      return null;
    }
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i += 1) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  function getDeviceTimeZone() {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Riyadh";
    } catch {
      return "Asia/Riyadh";
    }
  }

  async function subscribePushOnDevice() {
    try {
      const reg = swRegistration || (await registerServiceWorker());
      if (!reg || !("PushManager" in window)) return { ok: false, reason: "unsupported" };

      const keyResp = await fetch("./api/vapid-public-key", { cache: "no-store" });
      if (!keyResp.ok) return { ok: false, reason: "no_backend" };
      const { publicKey } = await keyResp.json();
      if (!publicKey) return { ok: false, reason: "no_backend" };

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const saveResp = await fetch("./api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: sub.toJSON(),
          periods: state.periods,
          enabledDays: state.enabledDays,
          customTask: state.customTask,
          followUp: state.followUp,
          attendedToday: state.attendedToday,
          timeZone: getDeviceTimeZone(),
        }),
      });

      return { ok: saveResp.ok };
    } catch {
      return { ok: false, reason: "error" };
    }
  }

  async function syncScheduleWithServer() {
    if (!state.alertsActive) return;
    try {
      const reg = swRegistration || (await navigator.serviceWorker?.getRegistration?.());
      const sub = await reg?.pushManager?.getSubscription?.();
      if (!sub) return;

      const resp = await fetch("./api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: sub.endpoint,
          periods: state.periods,
          enabledDays: state.enabledDays,
          customTask: state.customTask,
          followUp: state.followUp,
          attendedToday: state.attendedToday,
          timeZone: getDeviceTimeZone(),
        }),
      });

      if (resp.status === 404) {
        await subscribePushOnDevice();
      }
    } catch {
      // تجاهل أخطاء المزامنة المؤقتة دون تعطيل المنبّه المحلي
    }
  }

  async function unsubscribePushOnDevice() {
    try {
      const reg = swRegistration || (await navigator.serviceWorker?.getRegistration?.());
      const sub = await reg?.pushManager?.getSubscription?.();
      if (!sub) return;

      await fetch("./api/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => {});

      await sub.unsubscribe().catch(() => {});
    } catch {
      // تجاهل عند عدم دعم PushManager
    }
  }

  async function requestNotificationPermission() {
    if (!("Notification" in window)) {
      return "unsupported";
    }
    if (Notification.permission === "granted") {
      return "granted";
    }
    if (Notification.permission === "denied") {
      return "denied";
    }
    try {
      return await Notification.requestPermission();
    } catch {
      return Notification.permission;
    }
  }

  async function sendBrowserNotification(title, body, tag = "munabbih-period", periodId = null) {
    if (!("Notification" in window) || Notification.permission !== "granted") {
      return false;
    }

    const options = {
      body,
      tag,
      icon: "./icon-192.png",
      badge: "./icon-192.png",
      renotify: true,
      requireInteraction: true,
      vibrate: [320, 140, 320, 140, 520],
      dir: "rtl",
      lang: "ar",
      data: {
        periodId,
        url: "./index.html",
        madrasatiUrl: MADRASATI_URL,
      },
    };

    try {
      if (swRegistration && typeof swRegistration.showNotification === "function") {
        await swRegistration.showNotification(title, {
          ...options,
          actions: [
            { action: "open_madrasati", title: "فتح منصة مدرستي" },
            { action: "mark_attended", title: "تم التحضير" },
          ],
        });
        return true;
      }
      const notif = new Notification(title, options);
      notif.onclick = () => {
        window.focus();
        notif.close();
      };
      return true;
    } catch {
      return false;
    }
  }

  // ---------- Schedule Calculation ----------
  function isWorkDayEnabled(dayIndex) {
    if (dayIndex === 5 || dayIndex === 6) return false;
    return Boolean(state.enabledDays[dayIndex]);
  }

  function isPeriodActiveOnDay(period, dayIndex) {
    if (!period.enabled || !isWorkDayEnabled(dayIndex)) return false;
    if (!period.days || typeof period.days[dayIndex] !== "boolean") return true;
    return period.days[dayIndex];
  }

  function getEnabledPeriodsSorted() {
    return state.periods
      .filter((p) => p.enabled && isValidTimeString(p.time))
      .slice()
      .sort((a, b) => a.time.localeCompare(b.time));
  }

  function findNextScheduledPeriod(now) {
    const enabledPeriods = getEnabledPeriodsSorted();
    if (enabledPeriods.length === 0) {
      return { reason: "no_periods" };
    }

    const anyDayEnabled = WORK_DAYS.some((d) => isWorkDayEnabled(d.dayIndex));
    if (!anyDayEnabled) {
      return { reason: "no_days" };
    }

    for (let offset = 0; offset <= 7; offset += 1) {
      const candidateDay = new Date(now);
      candidateDay.setDate(now.getDate() + offset);
      candidateDay.setHours(0, 0, 0, 0);

      const dayIndex = candidateDay.getDay();
      if (!isWorkDayEnabled(dayIndex)) continue;

      for (const period of enabledPeriods) {
        if (!isPeriodActiveOnDay(period, dayIndex)) continue;
        const { hours, minutes } = parseTimeParts(period.time);
        const target = new Date(candidateDay);
        target.setHours(hours, minutes, 0, 0);

        if (target.getTime() > now.getTime()) {
          return {
            period,
            targetDate: target,
            isToday: offset === 0,
            dayName: ALL_DAY_NAMES[dayIndex],
          };
        }
      }
    }

    return { reason: "no_periods" };
  }

  // ---------- UI Rendering ----------
  function renderStatusBadges() {
    if (state.alertsActive) {
      el.alarmStateBadge.className = "status-pill is-active";
      el.alarmStateText.textContent = "التنبيهات مفعّلة";
    } else {
      el.alarmStateBadge.className = "status-pill is-paused";
      el.alarmStateText.textContent = "التنبيهات متوقفة";
    }

    if (!("Notification" in window)) {
      const env = getMobileEnvironment();
      el.notifPermBadge.className = "status-pill is-paused";
      el.notifPermText.textContent =
        env.isIOS && !env.isStandalone
          ? "للآيفون: أضيفيه للشاشة الرئيسية لتعمل الإشعارات"
          : "الإشعارات غير مدعومة — استخدمي زر تقويم الجوال";
      return;
    }

    const perm = Notification.permission;
    if (perm === "granted") {
      el.notifPermBadge.className = "status-pill is-active";
      el.notifPermText.textContent = "إذن الإشعارات: مسموح";
    } else if (perm === "denied") {
      el.notifPermBadge.className = "status-pill is-denied";
      el.notifPermText.textContent = "إذن الإشعارات: محظور من المتصفح";
    } else {
      el.notifPermBadge.className = "status-pill is-paused";
      el.notifPermText.textContent = "إذن الإشعارات: بانتظار التفعيل";
    }
  }

  function renderPresetChips() {
    el.presetChips.forEach((chip) => {
      const key = chip.dataset.preset;
      const preset = SCHEDULE_PRESETS[key];
      const matchesTimes =
        preset &&
        state.periods.every((p, idx) => p.time === preset.times[idx]);
      chip.classList.toggle("is-active", Boolean(matchesTimes));
    });
  }

  function renderSmartOptionsUI() {
    if (el.followUpEnabled) {
      el.followUpEnabled.checked = Boolean(state.followUp?.enabled);
    }
    el.delayChips.forEach((chip) => {
      const d = Number(chip.dataset.delay);
      chip.classList.toggle("is-active", d === (state.followUp?.delayMinutes || 10));
    });
    if (el.wakeLockToggle && !el.wakeLockToggle.disabled) {
      el.wakeLockToggle.checked = Boolean(state.wakeLockWanted);
    }
  }

  function renderPeriods(nextPeriodId = null, nextBadgeLabel = "الحصة القادمة") {
    el.periodsList.innerHTML = "";

    state.periods.forEach((period) => {
      if (!period.days) {
        period.days = createAllWorkDaysMap(true);
      }

      const row = document.createElement("div");
      const isNext = nextPeriodId === period.id && period.enabled;
      const isAttended = isPeriodAttendedToday(period.id);
      row.className = `period-row${period.enabled ? "" : " is-disabled"}${isNext ? " is-next" : ""}${isAttended ? " is-attended" : ""}`;
      row.setAttribute("role", "listitem");

      const indexBadge = document.createElement("div");
      indexBadge.className = "period-index";
      indexBadge.textContent = String(period.id);

      const info = document.createElement("div");
      info.className = "period-info";

      const titleLine = document.createElement("div");
      titleLine.className = "period-title-line";

      const title = document.createElement("span");
      title.className = "period-name";
      title.textContent = `الحصة ${period.ordinal}`;
      titleLine.appendChild(title);

      if (isNext) {
        const badge = document.createElement("span");
        badge.className = "next-badge";
        badge.textContent = nextBadgeLabel;
        titleLine.appendChild(badge);
      }

      const activeDayCount = WORK_DAYS.filter((d) => period.days[d.dayIndex] !== false).length;
      const readable = document.createElement("span");
      readable.className = "period-readable-time";
      readable.textContent = !period.enabled
        ? "الحصة معطّلة"
        : activeDayCount === 0
          ? "لم يُحدَّد لها أي يوم (حصة فراغ)"
          : `موعد التنبيه: ${format12HourArabic(period.time)}`;

      info.append(titleLine, readable);

      const controlsGroup = document.createElement("div");
      controlsGroup.className = "period-controls";

      const timeWrap = document.createElement("div");
      timeWrap.className = "period-time-wrap";

      const timeInput = document.createElement("input");
      timeInput.type = "time";
      timeInput.className = "time-input";
      timeInput.value = period.time;
      timeInput.disabled = !period.enabled;
      timeInput.setAttribute("aria-label", `وقت الحصة ${period.ordinal}`);
      timeInput.addEventListener("change", (event) => {
        const newTime = event.target.value;
        if (!isValidTimeString(newTime)) return;
        period.time = newTime;
        state.activePreset = "custom";
        delete state.firedLog[String(period.id)];
        delete state.firedLog[`followup-${period.id}`];
        saveState();
        renderPresetChips();
        updateLiveClockAndSchedule(true);
        syncScheduleWithServer();
      });
      timeWrap.appendChild(timeInput);

      const doneLabel = document.createElement("label");
      doneLabel.className = `done-check${isAttended ? " is-checked" : ""}`;

      const doneCheckbox = document.createElement("input");
      doneCheckbox.type = "checkbox";
      doneCheckbox.checked = isAttended;
      doneCheckbox.setAttribute("aria-label", `تم تحضير الحصة ${period.ordinal}`);
      doneCheckbox.addEventListener("change", (event) => {
        setPeriodAttendedToday(period.id, event.target.checked);
        renderPeriods(nextPeriodId, nextBadgeLabel);
      });

      const doneText = document.createElement("span");
      doneText.textContent = "تم التحضير";

      doneLabel.append(doneCheckbox, doneText);
      controlsGroup.append(timeWrap, doneLabel);

      const toggleLabel = document.createElement("label");
      toggleLabel.className = "switch";
      toggleLabel.setAttribute("title", period.enabled ? "تعطيل الحصة" : "تفعيل الحصة");

      const toggleInput = document.createElement("input");
      toggleInput.type = "checkbox";
      toggleInput.checked = period.enabled;
      toggleInput.setAttribute("aria-label", `تفعيل الحصة ${period.ordinal}`);
      toggleInput.addEventListener("change", (event) => {
        period.enabled = event.target.checked;
        saveState();
        updateLiveClockAndSchedule(true);
        syncScheduleWithServer();
      });

      const track = document.createElement("span");
      track.className = "switch-track";

      toggleLabel.append(toggleInput, track);

      // شريط أيام الحصة المخصص لمنع الرنين في حصص الفراغ والانتظار
      const daysBar = document.createElement("div");
      daysBar.className = "period-days-bar";

      const daysLabel = document.createElement("span");
      daysLabel.className = "period-days-label";
      daysLabel.textContent = "أيام هذه الحصة:";
      daysBar.appendChild(daysLabel);

      WORK_DAYS.forEach((day) => {
        const isDayOn = period.days[day.dayIndex] !== false;
        const dayChip = document.createElement("button");
        dayChip.type = "button";
        dayChip.className = `period-day-chip${isDayOn ? " is-on" : ""}`;
        dayChip.textContent = day.shortName;
        dayChip.disabled = !period.enabled || !state.enabledDays[day.dayIndex];
        dayChip.setAttribute("aria-pressed", String(isDayOn));
        dayChip.title = `تشغيل أو إيقاف الحصة ${period.ordinal} يوم ${day.name}`;
        dayChip.addEventListener("click", () => {
          period.days[day.dayIndex] = !isDayOn;
          saveState();
          updateLiveClockAndSchedule(true);
          syncScheduleWithServer();
        });
        daysBar.appendChild(dayChip);
      });

      row.append(indexBadge, info, controlsGroup, toggleLabel, daysBar);
      el.periodsList.appendChild(row);
    });
  }

  function renderDays() {
    const todayIndex = new Date().getDay();
    el.daysGrid.innerHTML = "";

    WORK_DAYS.forEach((day) => {
      const enabled = Boolean(state.enabledDays[day.dayIndex]);
      const isToday = day.dayIndex === todayIndex;

      const row = document.createElement("div");
      row.className = `day-row${enabled ? "" : " is-disabled"}${isToday ? " is-today" : ""}`;
      row.setAttribute("role", "listitem");

      const labelGroup = document.createElement("div");
      labelGroup.className = "day-label-group";

      const nameSpan = document.createElement("span");
      nameSpan.className = "day-name";
      nameSpan.textContent = day.name;
      labelGroup.appendChild(nameSpan);

      if (isToday) {
        const todayChip = document.createElement("span");
        todayChip.className = "today-chip";
        todayChip.textContent = "اليوم";
        labelGroup.appendChild(todayChip);
      }

      const toggleLabel = document.createElement("label");
      toggleLabel.className = "switch";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = enabled;
      checkbox.setAttribute("aria-label", `تفعيل يوم ${day.name}`);
      checkbox.addEventListener("change", (event) => {
        state.enabledDays[day.dayIndex] = event.target.checked;
        saveState();
        renderDays();
        updateLiveClockAndSchedule(true);
        syncScheduleWithServer();
      });

      const track = document.createElement("span");
      track.className = "switch-track";
      toggleLabel.append(checkbox, track);

      row.append(labelGroup, toggleLabel);
      el.daysGrid.appendChild(row);
    });
  }

  function getDefaultCustomTimePlusMinutes(minutesAhead = 15) {
    const target = new Date(Date.now() + minutesAhead * 60000);
    return `${pad2(target.getHours())}:${pad2(target.getMinutes())}`;
  }

  function renderCustomTaskUI(now = new Date()) {
    const task = state.customTask || DEFAULT_STATE.customTask;
    el.customTaskEnabled.checked = Boolean(task.enabled);
    if (document.activeElement !== el.customTaskTitle) {
      el.customTaskTitle.value = task.title || "";
    }
    if (document.activeElement !== el.customTaskTime) {
      el.customTaskTime.value = task.time || "";
    }

    el.customTaskReadableTime.textContent = isValidTimeString(task.time)
      ? format12HourArabic(task.time)
      : "لم يُحدَّد وقت";

    const todayKey = getDateKey(now);
    if (!task.enabled) {
      el.customTaskStatus.className = "custom-task-status";
      el.customTaskStatus.textContent = isValidTimeString(task.time)
        ? "تذكير المهمة الخاصة متوقف حالياً — فعّليه من المفتاح أعلاه."
        : "أدخلي نص المهمة واختاري الوقت ثم فعّلي التذكير.";
      return;
    }

    if (!isValidTimeString(task.time)) {
      el.customTaskStatus.className = "custom-task-status";
      el.customTaskStatus.textContent =
        "اختاري وقت التذكير (الساعة والدقيقة) ليتم تفعيل التنبيه.";
      return;
    }

    if (task.firedDate === todayKey) {
      el.customTaskStatus.className = "custom-task-status";
      el.customTaskStatus.textContent = `تم إطلاق هذا التذكير اليوم الساعة ${format12HourArabic(task.time)} — عدّلي الوقت لتذكير جديد.`;
      return;
    }

    const { hours, minutes } = parseTimeParts(task.time);
    const target = new Date(now);
    target.setHours(hours, minutes, 0, 0);
    if (target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }

    const diffMinutes = Math.max(1, Math.ceil((target.getTime() - now.getTime()) / 60000));
    const isTomorrow = target.getDate() !== now.getDate();
    const whenLabel = isTomorrow ? "غداً" : "اليوم";
    const timeLeftText =
      diffMinutes >= 60
        ? `${Math.floor(diffMinutes / 60)} س و ${diffMinutes % 60} د`
        : `${diffMinutes} دقيقة`;

    el.customTaskStatus.className = "custom-task-status is-armed";
    if (!state.alertsActive) {
      el.customTaskStatus.textContent = `مجدول ${whenLabel} الساعة ${format12HourArabic(task.time)} — اضغطي «تفعيل الإشعارات والصوت» بالأعلى ليصدر التنبيه.`;
    } else {
      el.customTaskStatus.textContent = `سيتم التذكير ${whenLabel} الساعة ${format12HourArabic(task.time)} (متبقي تقريباً ${timeLeftText}).`;
    }
  }

  let lastHighlightedKey = "__init__";

  function updateLiveClockAndSchedule(forceRenderPeriods = false) {
    const now = new Date();
    const clock = formatCurrentClock(now);
    el.currentTimeDisplay.textContent = clock.time;
    el.currentPeriodAmPm.textContent = clock.suffix;
    el.currentDateDisplay.textContent = formatArabicDate(now);

    const next = findNextScheduledPeriod(now);
    let highlightedPeriodId = null;
    let nextBadgeLabel = "الحصة القادمة";

    if (next.reason === "no_periods") {
      el.nextPeriodTitle.textContent = "لا توجد حصص مفعّلة";
      el.countdownDisplay.textContent = "--:--:--";
      el.nextPeriodSubtitle.textContent = "فعّلي حصة واحدة ويوماً واحداً لها على الأقل من الجدول.";
    } else if (next.reason === "no_days") {
      el.nextPeriodTitle.textContent = "جميع أيام العمل معطّلة";
      el.countdownDisplay.textContent = "--:--:--";
      el.nextPeriodSubtitle.textContent = "فعّلي يوماً واحداً على الأقل من الأحد إلى الخميس.";
    } else if (next.period) {
      const diffMs = next.targetDate.getTime() - now.getTime();
      el.nextPeriodTitle.textContent = `الحصة ${next.period.ordinal}`;
      renderCountdown(diffMs);

      const timeFormatted = format12HourArabic(next.period.time);
      el.nextPeriodSubtitle.textContent = next.isToday
        ? `اليوم الساعة ${timeFormatted}`
        : `يوم ${next.dayName} القادم الساعة ${timeFormatted}`;

      highlightedPeriodId = next.period.id;
      nextBadgeLabel = next.isToday ? "الحصة القادمة" : `الحصة القادمة (${next.dayName})`;
    }

    const highlightKey = `${highlightedPeriodId}:${nextBadgeLabel}`;
    if (forceRenderPeriods || highlightKey !== lastHighlightedKey) {
      lastHighlightedKey = highlightKey;
      renderPeriods(highlightedPeriodId, nextBadgeLabel);
    }

    renderCustomTaskUI(now);
    checkDueAlerts(now);
  }

  // ---------- Alert Triggering ----------
  function checkDueAlerts(now) {
    if (!state.alertsActive) return;

    const todayKey = getDateKey(now);

    // 1) التحقق من تذكير المهمة الخاصة
    const task = state.customTask;
    if (task && task.enabled && isValidTimeString(task.time)) {
      const { hours, minutes } = parseTimeParts(task.time);
      const scheduledTask = new Date(now);
      scheduledTask.setHours(hours, minutes, 0, 0);
      const elapsedTaskMs = now.getTime() - scheduledTask.getTime();
      if (elapsedTaskMs >= 0 && elapsedTaskMs < 60000 && task.firedDate !== todayKey) {
        task.firedDate = todayKey;
        saveState();
        triggerCustomTaskAlert(task);
      }
    }

    const todayIndex = now.getDay();
    if (!isWorkDayEnabled(todayIndex)) return;

    for (const period of state.periods) {
      if (!isPeriodActiveOnDay(period, todayIndex) || !isValidTimeString(period.time)) continue;

      const { hours, minutes } = parseTimeParts(period.time);
      const scheduled = new Date(now);
      scheduled.setHours(hours, minutes, 0, 0);

      const elapsedMs = now.getTime() - scheduled.getTime();
      // 2) التنبيه الأساسي بداية الحصة (نافذة 60 ثانية)
      if (elapsedMs >= 0 && elapsedMs < 60000) {
        if (state.firedLog[String(period.id)] !== todayKey) {
          state.firedLog[String(period.id)] = todayKey;
          saveState();
          triggerPeriodAlert(period, false);
        }
      }

      // 3) التذكير التأكيدي اللطيف إذا لم يُؤشَّر «تم التحضير»
      if (state.followUp?.enabled && !isPeriodAttendedToday(period.id)) {
        const followTimeStr = addMinutesToTime(period.time, state.followUp.delayMinutes || 10);
        if (followTimeStr) {
          const fParts = parseTimeParts(followTimeStr);
          const followDate = new Date(now);
          followDate.setHours(fParts.hours, fParts.minutes, 0, 0);
          const elapsedFollowMs = now.getTime() - followDate.getTime();
          const followKey = `followup-${period.id}`;

          if (elapsedFollowMs >= 0 && elapsedFollowMs < 60000 && state.firedLog[followKey] !== todayKey) {
            state.firedLog[followKey] = todayKey;
            saveState();
            triggerPeriodAlert(period, true);
          }
        }
      }
    }
  }

  function showAlertWindow(message, subtext, tagText = "موعد تحضير الطالبات") {
    el.activeAlertMessage.textContent = message;
    el.activeAlertSubtext.textContent = subtext;
    el.activeAlertBanner.classList.remove("hidden");

    if (el.modalAlertTag) {
      el.modalAlertTag.textContent = tagText;
    }
    el.modalAlertMessage.textContent = message;
    el.modalAlertSubtext.textContent = subtext;
    el.alertModalOverlay.classList.remove("hidden");
  }

  function triggerPeriodAlert(period, isFollowUp = false) {
    activeAlertPeriodId = period.id;
    const message = isFollowUp
      ? `تذكير تأكيدي: هل تم تحضير الطالبات للحصة ${period.ordinal}؟`
      : `حان وقت تحضير الطالبات للحصة ${period.ordinal}`;
    const subtext = isFollowUp
      ? `مرت ${state.followUp?.delayMinutes || 10} دقائق على بداية الحصة (${format12HourArabic(period.time)})`
      : `موعد الحصة: ${format12HourArabic(period.time)} — بالتوفيق في حصتكِ`;
    const tagText = isFollowUp ? "تذكير تأكيدي لطيف" : "موعد تحضير الطالبات";

    showAlertWindow(message, subtext, tagText);
    playAlarmSequence(isFollowUp ? 2 : 3);
    sendBrowserNotification(
      isFollowUp ? "تذكير تأكيدي — منبّه المعلمة" : "منبّه المعلمة",
      message,
      isFollowUp ? `period-followup-${period.id}` : `period-${period.id}`,
      period.id
    );
  }

  function triggerCustomTaskAlert(task) {
    activeAlertPeriodId = null;
    const cleanTitle = (task.title || "").trim();
    const message = cleanTitle
      ? `تذكير بالمهمة الخاصة: ${cleanTitle}`
      : "حان وقت المهمة الخاصة";
    const subtext = `موعد التذكير: ${format12HourArabic(task.time)}`;
    showAlertWindow(message, subtext, "تذكير بمهمة خاصة");

    playAlarmSequence(3);
    sendBrowserNotification("منبّه المعلمة — مهمة خاصة", message, "custom-task");
  }

  function dismissActiveAlert(markAttended = false) {
    stopBellSound();
    el.activeAlertBanner.classList.add("hidden");
    el.alertModalOverlay.classList.add("hidden");

    if (markAttended && activeAlertPeriodId !== null) {
      setPeriodAttendedToday(activeAlertPeriodId, true);
      updateLiveClockAndSchedule(true);
    }
    activeAlertPeriodId = null;
  }

  // ---------- User Actions ----------
  async function handleActivateClick() {
    unlockAudioOnGesture();
    state.alertsActive = true;
    saveState();

    const env = getMobileEnvironment();
    const perm = await requestNotificationPermission();
    renderStatusBadges();

    if (perm === "granted") {
      const pushResult = await subscribePushOnDevice();
      if (pushResult.ok) {
        el.controlFeedback.textContent =
          "تم تفعيل الصوت وإشعارات الخلفية بنجاح! ستصلكِ التنبيهات في وقت كل حصة حتى مع إغلاق الصفحة.";
      } else {
        el.controlFeedback.textContent =
          "تم تفعيل الصوت وإشعارات المتصفح أثناء بقاء الصفحة مفتوحة. ولضمان الرنين بدون إنترنت أضيفي الحصص لتقويم الجوال.";
      }
    } else if (perm === "denied") {
      el.controlFeedback.textContent =
        "تم تفعيل الصوت داخل الصفحة، لكن إشعارات المتصفح محظورة حالياً — يمكنكِ السماح بها من إعدادات الموقع أو الضغط على «إضافة لتقويم الجوال».";
    } else if (perm === "unsupported") {
      el.controlFeedback.textContent =
        env.isIOS && !env.isStandalone
          ? "تم تفعيل الصوت داخل الصفحة! لتشغيل إشعارات الخلفية على الآيفون: أضيفي الموقع للشاشة الرئيسية من زر المشاركة في Safari، أو اضغطي «إضافة لتقويم الجوال (بدون نت)»."
          : "تم تفعيل التنبيه الصوتي داخل الصفحة بنجاح. لتنبيهات الشاشة المقفلة استخدمي زر «إضافة لتقويم الجوال (بدون نت)».";
    } else {
      el.controlFeedback.textContent =
        "تم تفعيل التنبيه الصوتي داخل الصفحة. لتلقي إشعارات الخلفية يرجى الموافقة على إذن الإشعارات.";
    }
  }

  async function handleTestSoundClick() {
    unlockAudioOnGesture();
    stopBellSound();
    playSingleGentleChime();
    activeAlertPeriodId = null;

    showAlertWindow(
      "حان وقت تحضير الطالبات للحصة الأولى",
      "معاينة تجريبية للتنبيه — هكذا سيظهر الجرس وزر الانتقال المباشر لمنصة مدرستي عند موعد الحصة",
      "معاينة تجريبية"
    );

    let notifNote = "";
    if ("Notification" in window && Notification.permission === "granted") {
      const sent = await sendBrowserNotification(
        "منبّه المعلمة (تجربة)",
        "حان وقت تحضير الطالبات للحصة الأولى",
        "munabbih-test",
        1
      );
      if (sent) {
        notifNote = " وإرسال إشعار تجريبي للمتصفح.";
      }
    }

    el.controlFeedback.textContent = `تم تشغيل صوت الجرس اللطيف وإظهار نافذة التنبيه${notifNote}`;
  }

  async function handleStopAlertsClick() {
    state.alertsActive = false;
    saveState();
    dismissActiveAlert();
    await unsubscribePushOnDevice();
    renderStatusBadges();
    el.controlFeedback.textContent =
      "تم إيقاف التنبيهات في هذا الجهاز. يمكنكِ إعادة تفعيلها في أي وقت بالضغط على «تفعيل الإشعارات والصوت».";
  }

  function applySchedulePreset(presetKey) {
    const preset = SCHEDULE_PRESETS[presetKey];
    if (!preset) return;

    state.periods.forEach((p, idx) => {
      if (preset.times[idx]) {
        p.time = preset.times[idx];
      }
    });
    state.activePreset = presetKey;
    state.firedLog = {};
    saveState();
    renderPresetChips();
    updateLiveClockAndSchedule(true);
    syncScheduleWithServer();
    el.controlFeedback.textContent = `تم تطبيق مواعيد «${preset.label}» على جميع الحصص السبع بنجاح.`;
  }

  function handleResetDefaults() {
    state.periods = DEFAULT_PERIODS.map((p) => ({ ...p, days: { ...p.days } }));
    state.activePreset = "summer";
    state.firedLog = {};
    saveState();
    renderPresetChips();
    updateLiveClockAndSchedule(true);
    syncScheduleWithServer();
    el.controlFeedback.textContent = "تمت استعادة الأوقات والأيام الافتراضية للحصص السبع.";
  }

  function handleQueryActionOnLoad() {
    try {
      const params = new URLSearchParams(window.location.search);
      const attendedId = params.get("attended");
      if (attendedId) {
        setPeriodAttendedToday(Number(attendedId), true);
        window.history.replaceState({}, "", window.location.pathname);
        el.controlFeedback.textContent = `تم تسجيل تحضير الحصة رقم (${attendedId}) لهذا اليوم بنجاح.`;
      }
    } catch {
      // ignore
    }
  }

  // ---------- Init ----------
  function init() {
    registerServiceWorker();
    setupMobileOnboardingBanner();
    handleQueryActionOnLoad();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data?.type === "MARK_ATTENDED" && event.data.periodId) {
          setPeriodAttendedToday(Number(event.data.periodId), true);
          dismissActiveAlert();
          updateLiveClockAndSchedule(true);
        }
      });
    }

    // دعم زر التثبيت المباشر على أندرويد وكروم
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      if (el.installPwaBtn) {
        el.installPwaBtn.classList.remove("hidden");
      }
    });

    if (el.installPwaBtn) {
      el.installPwaBtn.addEventListener("click", async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice.catch(() => {});
        deferredInstallPrompt = null;
        el.installPwaBtn.classList.add("hidden");
      });
    }

    el.activateBtn.addEventListener("click", handleActivateClick);
    el.exportCalendarBtn.addEventListener("click", exportScheduleToPhoneCalendar);
    if (el.guideExportCalendarBtn) {
      el.guideExportCalendarBtn.addEventListener("click", exportScheduleToPhoneCalendar);
    }
    if (el.dismissGuideBtn) {
      el.dismissGuideBtn.addEventListener("click", () => {
        el.mobileGuideBanner.classList.add("hidden");
        try {
          sessionStorage.setItem(GUIDE_DISMISSED_KEY, "1");
        } catch {
          // ignore
        }
      });
    }

    el.testSoundBtn.addEventListener("click", handleTestSoundClick);
    el.stopAlertsBtn.addEventListener("click", handleStopAlertsClick);
    el.dismissAlertBtn.addEventListener("click", () => dismissActiveAlert(true));
    el.closeModalBtn.addEventListener("click", () => dismissActiveAlert(true));
    el.alertModalOverlay.addEventListener("click", (event) => {
      if (event.target === el.alertModalOverlay) {
        dismissActiveAlert();
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !el.alertModalOverlay.classList.contains("hidden")) {
        dismissActiveAlert();
      }
    });
    el.resetDefaultsBtn.addEventListener("click", handleResetDefaults);

    // قوالب الدوام (صيفي / شتوي / رمضان)
    el.presetChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        applySchedulePreset(chip.dataset.preset);
      });
    });

    // خيارات التذكير التأكيدي وإبقاء الشاشة مضاءة
    if (el.followUpEnabled) {
      el.followUpEnabled.addEventListener("change", (event) => {
        state.followUp.enabled = event.target.checked;
        saveState();
        renderSmartOptionsUI();
        syncScheduleWithServer();
      });
    }

    el.delayChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        state.followUp.delayMinutes = Number(chip.dataset.delay) || 10;
        state.followUp.enabled = true;
        saveState();
        renderSmartOptionsUI();
        syncScheduleWithServer();
      });
    });

    if (el.wakeLockToggle) {
      el.wakeLockToggle.addEventListener("change", (event) => {
        state.wakeLockWanted = event.target.checked;
        saveState();
        applyWakeLockState();
      });
    }

    // تذكير المهمة الخاصة
    let titleSyncTimer = null;
    el.customTaskTitle.addEventListener("input", (event) => {
      state.customTask.title = event.target.value;
      saveState();
      clearTimeout(titleSyncTimer);
      titleSyncTimer = setTimeout(() => syncScheduleWithServer(), 500);
    });

    el.customTaskTime.addEventListener("change", (event) => {
      const val = event.target.value;
      state.customTask.time = isValidTimeString(val) ? val : "";
      state.customTask.firedDate = "";
      if (state.customTask.time) {
        state.customTask.enabled = true;
      }
      saveState();
      renderCustomTaskUI();
      syncScheduleWithServer();
    });

    el.customTaskEnabled.addEventListener("change", (event) => {
      const wantEnable = event.target.checked;
      if (wantEnable && !isValidTimeString(state.customTask.time)) {
        state.customTask.time = getDefaultCustomTimePlusMinutes(15);
      }
      state.customTask.enabled = wantEnable;
      if (wantEnable) {
        state.customTask.firedDate = "";
      }
      saveState();
      renderCustomTaskUI();
      syncScheduleWithServer();
    });

    el.quickChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        const offsetMin = Number(chip.dataset.offsetMin) || 10;
        state.customTask.time = getDefaultCustomTimePlusMinutes(offsetMin);
        state.customTask.enabled = true;
        state.customTask.firedDate = "";
        saveState();
        renderCustomTaskUI();
        syncScheduleWithServer();
      });
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        if (state.alertsActive && audioCtx && audioCtx.state !== "running") {
          audioCtx.resume().catch(() => {});
        }
        applyWakeLockState();
        renderStatusBadges();
        updateLiveClockAndSchedule(true);
      }
    });

    document.addEventListener(
      "pointerdown",
      () => {
        if (state.alertsActive) {
          unlockAudioOnGesture();
        }
      },
      { once: true }
    );

    getBellWavUrl();
    getSilentWavUrl();

    renderStatusBadges();
    renderPresetChips();
    renderSmartOptionsUI();
    applyWakeLockState();

    if (state.alertsActive) {
      el.controlFeedback.textContent =
        "التنبيهات مفعّلة ومحفوظة تلقائياً. انقري في أي مكان بالصفحة لتجهيز الصوت أو اضغطي «تجربة صوت التنبيه».";
    }
    renderDays();
    updateLiveClockAndSchedule(true);

    setInterval(() => updateLiveClockAndSchedule(false), 1000);
  }

  init();
})();
