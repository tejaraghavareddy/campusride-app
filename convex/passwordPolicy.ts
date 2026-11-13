/**
 * Password rules shared by sign-up and in-app password changes.
 *
 * Keep the message user-facing: both the auth provider and the change-password
 * action surface it directly.
 */
export function passwordProblem(password: string): string | null {
  if (password.length < 10) return "Use at least 10 characters for your password";
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return "Include both letters and numbers in your password";
  }
  return null;
}
