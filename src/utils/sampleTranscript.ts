export const SAMPLE_MEETING_TRANSCRIPT = `[10:00:10] Priya: Good morning everyone! Thanks for hopping on the Q3 Launch Readiness sync. Let's start with a quick check on backend stability before Arjun shares the frontend status.
[10:02:15] Rahul: Morning! Backend API latency dropped from 420ms to 145ms after we tuned the Redis cache. Load tests at 5,000 requests per second passed cleanly.
[10:05:30] Priya: That's great progress, Rahul. Let's note that Abinaya is joining around 10:25, so we'll save the final QA sign-off discussion until then or summarize it for them.
[10:08:40] Meera: Design-wise, the onboarding screens are finalized in Figma at https://figma.com/file/q3-launch-ui. Only the dark-mode empty state illustration is still pending.
[10:12:05] Arjun: Wait—on the launch date, marketing wants October 18, but our mobile build still has two crash bugs on Android 14. I strongly think we should push the public launch to October 25.
[10:14:20] Priya: Arjun, October 25 is a whole week later and we already booked the webinar for October 20. Can we ship web on October 18 and Android on October 25?
[10:16:45] Arjun: Splitting web and Android works, provided Rahul can keep backward-compatible API endpoints v2.1 live until November 10.
[10:17:50] Rahul: Yes, keeping v2.1 live until November 10 is totally fine. Also, our cloud infrastructure budget for Q3 came in at $14,200, which is $800 under the $15,000 cap.
[10:20:10] Priya: Awesome. So we're agreed on splitting the launch: Web on October 18, Android on October 25. Rahul, please send the updated API deprecation schedule by Friday, October 11.
[10:22:30] Meera: Should we ask Abinaya to run the full accessibility audit on the web checkout flow before October 16?
[10:23:45] Priya: Yes! Abinaya owns the accessibility audit and cross-browser QA checklist. Let's assign Abinaya to complete the accessibility audit by October 16, and check with Abinaya whether we need external beta testers.
[10:25:15] Abinaya: Hey everyone, sorry I'm 25 minutes late! What did I miss?
[10:26:00] Priya: Welcome Abinaya! We just wrapped up the launch date split and budget check—let's jump into the QA checklist next.`;
