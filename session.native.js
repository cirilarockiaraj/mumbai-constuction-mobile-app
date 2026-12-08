import * as SecureStore from 'expo-secure-store';
export const readSession=()=>SecureStore.getItemAsync('session');
export const clearSession=()=>SecureStore.deleteItemAsync('session');
export const saveSession=value=>SecureStore.setItemAsync('session',value);
export function sessionFromResponse(res){const raw=res.headers.get('set-cookie')||'';const match=raw.match(/(?:^|[,;]\s*)admin_token=([^;,]+)/i);return match?'admin_token='+match[1]:'native-cookie';}
export const authHeaders=value=>value?.startsWith('admin_token=')?{Cookie:value}:{};
