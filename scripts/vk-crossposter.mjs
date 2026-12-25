// Retired: a Telegram placement does not establish permission to post in VK.
// This compatibility stub cannot publish even if invoked from an old caller.
export async function postToVk() {
  return { ok: false, skipped: true, reason: "legacy-crossposting-disabled" };
}
if (process.argv[1]?.endsWith("vk-crossposter.mjs")) {
  console.error("VK crossposting disabled. Use vk-editorial-runner.mjs (dry-run by default).");
  process.exitCode = 1;
}
