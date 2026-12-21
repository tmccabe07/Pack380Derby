// Catch variables are untyped, so read `message` and `stack` safely. For Error
// objects these return the same values as `error.message` and `error.stack`.

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function errorStack(error: unknown): string | undefined {
  return error instanceof Error ? error.stack : undefined;
}
