import * as N from 'expo-notifications';
import { Platform } from 'react-native';
N.setNotificationHandler({handleNotification:async()=>({shouldShowBanner:true,shouldShowList:true,shouldPlaySound:true,shouldSetBadge:false})});
export async function register(){if(Platform.OS==='android')await N.setNotificationChannelAsync('inquiries',{name:'Customer inquiries',importance:N.AndroidImportance.HIGH});let p=await N.getPermissionsAsync();if(!p.granted)p=await N.requestPermissionsAsync();if(!p.granted)throw Error('Notification permission denied');}
export async function notify(){if((await N.getPermissionsAsync()).granted)await N.scheduleNotificationAsync({content:{title:'New customer inquiry',body:'Open Inquiries to view new messages.'},trigger:null});}
export function onResponse(fn){return N.addNotificationResponseReceivedListener(fn);}
export function onReceived(fn){return N.addNotificationReceivedListener(fn);}
export function lastResponse(){return N.getLastNotificationResponseAsync();}
