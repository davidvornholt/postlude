// Ports no dev server or other app's browser suite uses.
export const appPort = 3130;
export const appOrigin = `http://127.0.0.1:${appPort}`;
/** The suite's own server, which seeds days and sessions on the suite's database. */
export const controlPort = 3131;
export const controlOrigin = `http://127.0.0.1:${controlPort}`;
/** Public and only good on this machine, so the suite can sign its own session cookies. */
export const authSecret = 'browser-journeys-not-a-secret-0123456789';
/** The zone every journey reads its days in. */
export const journalTimeZone = 'Europe/Berlin';
