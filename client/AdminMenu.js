/**
 * Entry points for the Admin menu. All the logic lives in the ProsprAdmin
 * library, so a fix there does not require editing this file.
 */
function adminUnlock() {
  ProsprAdmin.unlock();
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
