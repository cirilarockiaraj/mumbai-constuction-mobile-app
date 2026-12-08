// The HttpOnly cookie is owned by the browser, never copied to JS storage.
export async function readSession(){return 'browser-cookie';}
export async function clearSession(){}
export async function saveSession(){}
export function sessionFromResponse(){return 'browser-cookie';}
export function authHeaders(){return {};}
