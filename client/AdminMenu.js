/**
 * Entry points for the Admin menu. All the logic lives in the ProsprAdmin
 * library, so a fix there does not require editing this file.
 */
function adminShowUnlockDialog() {
  ProsprAdmin.showUnlockDialog();
}

function adminUnlock(code) {
  return ProsprAdmin.unlock(code);
}

function adminLock() {
  ProsprAdmin.lock();
}

function adminCreateReportSheet() {
  ProsprAdmin.createReportSheet();
}

function adminCreateEmailDraft() {
  ProsprAdmin.createEmailDraft();
}
