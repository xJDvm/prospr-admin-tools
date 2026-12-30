/**
 * Funciones que ejecuta el menú Admin. Toda la lógica está en la biblioteca
 * ProsprAdmin, así que una corrección allí no obliga a editar este archivo.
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
