const scrollTo = (page, selector) => page.evaluate(s => document.querySelector(s).scrollIntoView({ behavior: "smooth", block: "start" }), selector);
const hoverPoints = async (page, indices, pause = 900) => {
  for (const i of indices) {
    await page.locator('#timeline circle[r="12"]').nth(i).hover();
    await page.waitForTimeout(pause);
  }
};
const firstAbstained = page => page.evaluate(() => [...document.querySelectorAll('#timeline circle[r="5"]')].findIndex(c => c.getAttribute("fill") === "#fff"));

export default {
  title: "Breath in the Pulse (AI for Medicine)",
  root: "../docs",
  settle: 2000,
  scenes: [
    {
      seconds: 15,
      say: "Breathing rate is one of the earliest warnings that a ward patient is getting worse. Today a nurse counts it by eye a few times a day, and between checks nobody is counting. Breath in the Pulse reads it every 16 seconds from the finger clip the patient already wears.",
      action: async page => { await page.selectOption("#patient", "12"); },
    },
    {
      seconds: 14,
      say: "This is the raw oximeter waveform. Each breath leaves three traces in it: the baseline drifts, the pulse gets bigger and smaller, and the heartbeat speeds up and slows down.",
      action: async page => { await scrollTo(page, "#ppg"); await page.evaluate(() => window.scrollBy({ top: -120, behavior: "smooth" })); },
    },
    {
      seconds: 17,
      say: "It measures the rhythm of each one in 32 second windows, and a gradient boosted model combines them into one rate. Black is the human annotated truth, blue is mine, and orange is the hospital's own chest monitor.",
      action: async page => { await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" })); await page.waitForTimeout(900); await scrollTo(page, ".card"); await page.waitForTimeout(800); await hoverPoints(page, [3, 8, 14, 20]); },
    },
    {
      seconds: 14,
      say: "A second model predicts how wrong each estimate is likely to be. When that predicted error is too high, it stays quiet instead of guessing. Those are the hatched windows.",
      action: async page => {
        await page.selectOption("#patient", "35");
        await page.waitForTimeout(1200);
        const i = await firstAbstained(page);
        if (i >= 0) await hoverPoints(page, [i], 3000);
      },
    },
    {
      seconds: 9,
      say: "Here's how it does on 13 patients it never saw. Breath in the Pulse is off by 1.4.",
      action: async page => { await page.mouse.move(5, 5); await scrollTo(page, "#split"); },
    },
    {
      seconds: 12,
      say: "Its weak spot is fast breathing. It caught 1 of the 9 fast windows it answered, so it is not an alarm yet. Mostly it stays quiet there instead of guessing.",
      action: async page => { await scrollTo(page, "#risk"); await page.evaluate(() => window.scrollBy({ top: -90, behavior: "smooth" })); },
    },
    {
      seconds: 10,
      say: "No new hardware, and a breathing rate for every patient on a pulse oximeter. The whole evaluation reruns from the repo in under a minute.",
      action: async page => { await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" })); },
    },
  ],
};
