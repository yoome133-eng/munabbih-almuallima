const { runCloudPushDispatch } = require("./_shared");

// تعمل تلقائياً كل دقيقة في سحابة نتفلاي دون الحاجة لبقاء أي خادم مفتوح
exports.default = async () => {
  try {
    const result = await runCloudPushDispatch();
    console.log("Netlify push scheduler tick:", JSON.stringify(result));
  } catch (err) {
    console.error("Netlify push scheduler error:", err);
  }
};

exports.config = {
  schedule: "* * * * *",
};
