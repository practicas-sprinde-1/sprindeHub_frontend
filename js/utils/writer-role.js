export function hasWriterRole(user) {
  return user.role === "ADMIN" || user.role === "USER";
}
