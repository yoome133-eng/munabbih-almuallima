const {
  getAppStore,
  SUB_PREFIX,
  endpointToBlobKey,
  getOrCreateVapidKeys,
  sanitizePeriods,
  sanitizeEnabledDays,
  sanitizeFollowUp,
  sanitizeAttendedToday,
  sanitizeTimeZone,
  sanitizeCustomTask,
  preserveUnchangedFiredLog,
} = require("./_shared");

function jsonResponse(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function extractRoute(reqUrl) {
  const pathname = new URL(reqUrl).pathname;
  const cleaned = pathname
    .replace(/^\/\.netlify\/functions\/api\/?/, "")
    .replace(/^\/api\/?/, "")
    .replace(/\/+$/, "");
  return cleaned;
}

exports.default = async (req) => {
  const route = extractRoute(req.url);
  const method = req.method.toUpperCase();

  try {
    if (method === "GET" && route === "health") {
      const store = getAppStore();
      const { blobs } = await store.list({ prefix: SUB_PREFIX });
      return jsonResponse(200, {
        ok: true,
        platform: "netlify-functions",
        activeSubscriptions: (blobs || []).length,
        timestamp: new Date().toISOString(),
      });
    }

    if (method === "GET" && route === "vapid-public-key") {
      const keys = await getOrCreateVapidKeys();
      return jsonResponse(200, { publicKey: keys.publicKey });
    }

    if (method === "POST" && route === "subscribe") {
      const body = await req.json();
      const sub = body?.subscription;
      if (!sub || typeof sub.endpoint !== "string") {
        return jsonResponse(400, { error: "Invalid subscription" });
      }

      const store = getAppStore();
      const blobKey = endpointToBlobKey(sub.endpoint);
      const existing = await store.get(blobKey, { type: "json" });
      const nextPeriods = sanitizePeriods(body.periods);

      const record = {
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

      await store.setJSON(blobKey, record);
      return jsonResponse(200, { ok: true });
    }

    if (method === "POST" && route === "schedule") {
      const body = await req.json();
      const endpoint = body?.endpoint;
      if (typeof endpoint !== "string") {
        return jsonResponse(400, { error: "Missing endpoint" });
      }

      const store = getAppStore();
      const blobKey = endpointToBlobKey(endpoint);
      const existing = await store.get(blobKey, { type: "json" });
      if (!existing) {
        return jsonResponse(404, { error: "Subscription not found" });
      }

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

      await store.setJSON(blobKey, existing);
      return jsonResponse(200, { ok: true });
    }

    if (method === "POST" && route === "unsubscribe") {
      const body = await req.json();
      const endpoint = body?.endpoint;
      if (typeof endpoint === "string") {
        const store = getAppStore();
        await store.delete(endpointToBlobKey(endpoint));
      }
      return jsonResponse(200, { ok: true });
    }

    return jsonResponse(404, { error: "Not found", route });
  } catch (err) {
    return jsonResponse(500, { error: "Server error", message: err?.message || "Unknown" });
  }
};

exports.config = {
  path: ["/api/*"],
};
