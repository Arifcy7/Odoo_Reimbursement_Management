export function getStoredAuth() {
  const token = localStorage.getItem('authToken') || '';
  const user = JSON.parse(localStorage.getItem('authUser') || 'null');
  return { token, user };
}

export function clearAuth() {
  localStorage.removeItem('authToken');
  localStorage.removeItem('authUser');
}

export function setAuth(token, user) {
  localStorage.setItem('authToken', token);
  localStorage.setItem('authUser', JSON.stringify(user));
}
