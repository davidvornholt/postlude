export const rejectAuthError = <T extends { readonly error: unknown }>(
  response: T,
): T | Promise<never> =>
  // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- Callers read the status of Better Auth’s error object.
  response.error === null ? response : Promise.reject(response.error);
