export function errorMessage(error: unknown): string {
  const raw =
    error instanceof Error ? error.message : typeof error === 'string' && error.trim() ? error : 'Ocurrió un error.'
  if (!raw.startsWith('Error invoking remote method')) return raw
  const split = raw.indexOf(': ')
  return split === -1 ? raw : raw.slice(split + 2)
}
