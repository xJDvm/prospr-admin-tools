/**
 * Instala o actualiza el menú Admin en muchas hojas de clientes.
 *
 * Google no permite averiguar qué scripts tiene ya una hoja. Por eso cada cliente
 * recibe un proyecto aparte, "Prospr Admin Tools", cuyo ID se guarda en la lista.
 * El código que el cliente ya tuviera no se modifica nunca.
 */
function previewDeployment() {
  runDeployment_(true);
}

function deployToClients() {
  const ui = SpreadsheetApp.getUi();
  const { version } = DEPLOY_CONFIG.library;
  const answer = ui.alert('Deploy to clients', `Install library version ${version} in every client of the list?`, ui.ButtonSet.YES_NO);
  if (answer === ui.Button.YES) runDeployment_(false);
}

function runDeployment_(isPreview) {
  const summary = withRegistry_((sheet, clients) => {
    const files = buildClientFiles_();
    return processClients_(clients, (client, hasTime) => {
      const result = hasTime
        ? tryDeployClient_(sheet, client, files, isPreview)
        : { status: 'Pending', details: 'Time limit reached. Run it again to continue.' };
      // Las filas pendientes conservan su fecha, así la próxima ejecución empieza por ellas.
      const lastRun = hasTime ? new Date() : client.lastRun;
      sheet.getRange(client.rowNumber, REGISTRY_COLUMNS.status, 1, 3).setValues([[result.status, lastRun, result.details]]);
      return result.status;
    });
  });
  showSummary_(isPreview ? 'Preview finished (no changes made)' : 'Deployment finished', summary);
}

/** El fallo de un cliente no debe detener a los demás. */
function tryDeployClient_(sheet, client, files, isPreview) {
  try {
    assertNotRepeated_(client);
    return deployClient_({
      spreadsheetId: parseSpreadsheetId_(client.url),
      scriptId: client.scriptId,
      files,
      isPreview,
      saveScriptId: (id) => {
        sheet.getRange(client.rowNumber, REGISTRY_COLUMNS.scriptId).setValue(id);
        SpreadsheetApp.flush();
      },
    });
  } catch (error) {
    console.error(`Row ${client.rowNumber}: ${error.stack}`);
    return { status: 'Error', details: error.message };
  }
}

/** @returns {{status: string, details: string}} */
function deployClient_({ spreadsheetId, scriptId, files, isPreview, saveScriptId }) {
  const spreadsheetName = SpreadsheetApp.openById(spreadsheetId).getName();
  if (scriptId && haveSameContent_(getProjectFiles_(scriptId), files)) {
    return { status: 'Up to date', details: spreadsheetName };
  }
  if (isPreview) return { status: scriptId ? 'Will update' : 'Will install', details: spreadsheetName };

  let targetId = scriptId;
  if (!targetId) {
    targetId = createBoundProject_(DEPLOY_CONFIG.projectTitle, spreadsheetId);
    // Se guarda antes de subir el código: si la subida falla, se reutiliza este proyecto.
    saveScriptId(targetId);
  }
  updateProjectFiles_(targetId, files);
  return { status: scriptId ? 'Updated' : 'Installed', details: spreadsheetName };
}
