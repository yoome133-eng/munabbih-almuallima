import { runCloudPushDispatch } from "./_shared.js";

export default async () => {
  try {
    const result = await runCloudPushDispatch();
    console.log("Netlify push scheduler tick:", JSON.stringify(result));
  } catch (err) {
    console.error("Netlify push scheduler error:", err);
  }
};

export const config = {
  schedule: "* * * * *",
};
