/**
 * Access control.
 *
 * The admin code is stored as a salted hash in the script properties of this
 * library, so it never appears in the source code or in a client spreadsheet.
 * A successful unlock opens a short session for one user in one spreadsheet.
 */
const ACCESS_KEYS = Object.freeze({ plainCode: 'ADMIN_CODE', hash: 'ADMIN_CODE_HASH', salt: 'ADMIN_CODE_SALT' });

/**
 * Run once from the library editor after adding the ADMIN_CODE script property.
 * Replaces the plain code with its salted hash. It is public only because the
 * editor cannot run private functions; it does nothing without that property.
 */
function saveAdminCode() {
  const properties = PropertiesService.getScriptProperties();
  const code = properties.getProperty(ACCESS_KEYS.plainCode);
  if (!code || code.length < 8) {
    throw new Error('Add an ADMIN_CODE script property with at least 8 characters first.');
  }
  const salt = Utilities.getUuid();
  properties.setProperties({ [ACCESS_KEYS.salt]: salt, [ACCESS_KEYS.hash]: hashCode_(code, salt) });
  properties.deleteProperty(ACCESS_KEYS.plainCode);
}

/**
 * @param {string} code
 * @returns {{ok: boolean, message: string}}
 */
function tryUnlock_(code) {
  const properties = PropertiesService.getScriptProperties();
  const hash = properties.getProperty(ACCESS_KEYS.hash);
  const salt = properties.getProperty(ACCESS_KEYS.salt);
  if (!hash || !salt) return { ok: false, message: 'The admin code has not been set up yet.' };

  const cache = CacheService.getUserCache();
  const attemptsKey = accessCacheKey_('attempts');
  const failedAttempts = Number(cache.get(attemptsKey) || 0);
  if (failedAttempts >= CONFIG.access.maxFailedAttempts) {
    return { ok: false, message: 'Too many failed attempts. Try again in a few minutes.' };
  }
  if (hashCode_(String(code || ''), salt) !== hash) {
    cache.put(attemptsKey, String(failedAttempts + 1), CONFIG.access.lockoutSeconds);
    return { ok: false, message: 'Incorrect code.' };
  }
  cache.remove(attemptsKey);
  cache.put(accessCacheKey_('session'), 'open', CONFIG.access.sessionSeconds);
  return { ok: true, message: 'Admin options unlocked.' };
}

function isUnlocked_() {
  return CacheService.getUserCache().get(accessCacheKey_('session')) === 'open';
}

function closeSession_() {
  CacheService.getUserCache().remove(accessCacheKey_('session'));
}

/** Sessions are tied to one spreadsheet: unlocking a client never unlocks another. */
function accessCacheKey_(name) {
  return `${name}:${SpreadsheetApp.getActive().getId()}`;
}

function hashCode_(code, salt) {
  return Utilities.base64Encode(Utilities.computeHmacSha256Signature(code, salt, Utilities.Charset.UTF_8));
}
