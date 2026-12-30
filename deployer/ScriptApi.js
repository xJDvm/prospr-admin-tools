/** Cliente mínimo para la API de Apps Script. */
const SCRIPT_API_URL = 'https://script.googleapis.com/v1/projects';

function createBoundProject_(title, spreadsheetId) {
  return callScriptApi_('post', '', { title, parentId: spreadsheetId }).scriptId;
}

/** Devuelve la hoja a la que pertenece el proyecto, o vacío si ya no existe. */
function getProjectParentId_(scriptId) {
  try {
    return callScriptApi_('get', `/${scriptId}`).parentId || '';
  } catch (error) {
    if (error.httpStatus === 404) return '';
    throw error;
  }
}

function getProjectFiles_(scriptId) {
  return callScriptApi_('get', `/${scriptId}/content`).files || [];
}

function updateProjectFiles_(scriptId, files) {
  callScriptApi_('put', `/${scriptId}/content`, { files });
}

function callScriptApi_(method, path, payload) {
  const options = {
    method,
    contentType: 'application/json',
    headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}` },
    muteHttpExceptions: true,
  };
  if (payload) options.payload = JSON.stringify(payload);

  // Repetir la creación duplicaría el proyecto, así que solo se reintentan las demás.
  const maxAttempts = method === 'post' ? 1 : 3;
  for (let attempt = 1; ; attempt += 1) {
    const response = UrlFetchApp.fetch(SCRIPT_API_URL + path, options);
    const status = response.getResponseCode();
    if (status < 300) return JSON.parse(response.getContentText());
    const canRetry = (status === 429 || status >= 500) && attempt < maxAttempts;
    if (!canRetry) {
      const error = new Error(`Apps Script API error ${status}: ${readApiError_(response.getContentText())}`);
      throw Object.assign(error, { httpStatus: status });
    }
    Utilities.sleep(1000 * 2 ** attempt);
  }
}

function readApiError_(body) {
  try {
    return JSON.parse(body).error.message;
  } catch (error) {
    return 'unexpected response';
  }
}
